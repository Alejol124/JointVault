import pool from "../../database/pool.js";
import { withTransaction } from "../../database/transaction.js";
import type { QueryResultRow } from "pg";
import { type Status, type Type } from "../../types/statusAccessories.js";
import type { AccessoryFilters, CreateAccessoryDTO, UpdateAccessoryDTO } from "../../validator/accessory.validator.js";

// Write model: exactly the columns of figure_accessories
export interface Accessory extends QueryResultRow {
    id: number;
    figure_id: number;
    name: string;
    type: Type;
    purchase_date: string | null;
    price: number | null; // INTEGER, so pg returns a number (DECIMAL would arrive as a string)
    status: Status;
    store_url: string | null;
}

// What the SQL returns: the figure's name, the primary photo's storage_key and how many photos it has
export type AccessorySummaryRow = Accessory & {
    figure_name: string;
    primary_photo_key: string | null;
    photo_count: number;
};

// Read model sent to the client: the key becomes a URL (built in the service with photoUrl)
export type AccessorySummary = Omit<AccessorySummaryRow, "primary_photo_key"> & {
    primary_photo_url: string | null;
};

// Columns of figure_accessories, for RETURNING and SELECT on the bare table (no SELECT *)
const COLUMNS = `id, figure_id, name, type, purchase_date, price, status, store_url`;

// Shared SELECT ... FROM ... JOIN for every read. Each method only appends WHERE/ORDER BY.
// Safe to concatenate: it is our own text, never user input.
const SUMMARY_SELECT = `
    SELECT
        a.id,
        a.figure_id,
        f.name AS figure_name,
        a.name,
        a.type,
        a.purchase_date,
        a.price,
        a.status,
        a.store_url,
        -- At most one row thanks to the partial unique index idx_accessory_primary_photo,
        -- so this JOIN never duplicates an accessory
        pp.storage_key AS primary_photo_key,
        -- COUNT returns bigint, which pg hands over as a string: ::int makes it a number
        (SELECT COUNT(*)::int FROM accessories_photos ap WHERE ap.figure_accessory_id = a.id) AS photo_count
    FROM figure_accessories a
    JOIN figures f ON f.id = a.figure_id
    LEFT JOIN accessories_photos pp ON pp.figure_accessory_id = a.id AND pp.is_primary
`;

// Columns a PATCH may touch. id and figure_id are not here on purpose.
const UPDATABLE_COLUMNS = [
    "name",
    "type",
    "purchase_date",
    "price",
    "status",
    "store_url",
] as const satisfies readonly (keyof UpdateAccessoryDTO)[];

/** What deleting an accessory returns: the row, plus the files of its photos to remove after COMMIT. */
export interface DeletedAccessory {
    accessory: Accessory;
    photoKeys: string[];
}

/** Small interface for the accessory photos module: it only needs to know if an accessory exists. */
export interface IAccessoryChecker {
    exists(id: number): Promise<boolean>;
}

/** Small interface for the figures module: it only needs a figure's accessories for the figure page. */
export interface IAccessoryReader {
    getByFigureId(figureId: number): Promise<AccessorySummaryRow[]>;
}

export interface IAccessoryRepository extends IAccessoryChecker, IAccessoryReader {
    getAll(filters: AccessoryFilters): Promise<AccessorySummaryRow[]>;
    getById(id: number): Promise<AccessorySummaryRow | null>;
    create(dto: CreateAccessoryDTO): Promise<Accessory | null>;
    update(id: number, dto: UpdateAccessoryDTO): Promise<Accessory | null>;
    deleteWithPhotos(id: number): Promise<DeletedAccessory | null>;
}

export class AccessoryRepository implements IAccessoryRepository {
    async exists(id: number): Promise<boolean> {
        const result = await pool.query<{ exists: boolean }>(
            `SELECT EXISTS (SELECT 1 FROM figure_accessories WHERE id = $1) AS exists;`,
            [id]
        );
        return result.rows[0]?.exists ?? false;
    }

    async getAll(filters: AccessoryFilters): Promise<AccessorySummaryRow[]> {
        const where: string[] = [];
        const values: unknown[] = [];

        // Pushes the value and returns its placeholder ($1, $2, ...)
        const param = (value: unknown): string => {
            values.push(value);
            return `$${values.length}`;
        };

        if (filters.figure_id !== undefined) where.push(`a.figure_id = ${param(filters.figure_id)}`);
        if (filters.type) where.push(`a.type = ${param(filters.type)}`);
        if (filters.status) where.push(`a.status = ${param(filters.status)}`);

        // With no filters there is no WHERE at all (every accessory of every figure)
        const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

        const result = await pool.query<AccessorySummaryRow>(
            `${SUMMARY_SELECT} ${whereSql} ORDER BY f.name ASC, a.name ASC, a.id ASC;`,
            values
        );
        return result.rows;
    }

    // In the order they were added: the figure page shows them as a collection
    async getByFigureId(figureId: number): Promise<AccessorySummaryRow[]> {
        const result = await pool.query<AccessorySummaryRow>(
            `${SUMMARY_SELECT} WHERE a.figure_id = $1 ORDER BY a.id ASC;`,
            [figureId]
        );
        return result.rows;
    }

    async getById(id: number): Promise<AccessorySummaryRow | null> {
        const result = await pool.query<AccessorySummaryRow>(
            `${SUMMARY_SELECT} WHERE a.id = $1;`,
            [id]
        );
        return result.rows[0] ?? null;
    }

    async create(dto: CreateAccessoryDTO): Promise<Accessory | null> {
        const result = await pool.query<Accessory>(
            `INSERT INTO figure_accessories (figure_id, name, type, purchase_date, price, status, store_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING ${COLUMNS};`,
            [
                dto.figure_id,
                dto.name,
                dto.type,
                dto.purchase_date,
                dto.price,
                dto.status,
                dto.store_url,
            ]
        );
        return result.rows[0] ?? null;
    }

    // Dynamic SET: only the keys present in the body. Unlike COALESCE, this CAN set a column to NULL.
    async update(id: number, dto: UpdateAccessoryDTO): Promise<Accessory | null> {
        const columns = UPDATABLE_COLUMNS.filter((column) => dto[column] !== undefined);

        // The schema's refine ensures at least one key, but each one could be a key we don't update
        if (columns.length === 0) {
            const current = await pool.query<Accessory>(`SELECT ${COLUMNS} FROM figure_accessories WHERE id = $1;`, [id]);
            return current.rows[0] ?? null;
        }

        const sets = columns.map((column, i) => `${column} = $${i + 1}`);
        const values: unknown[] = columns.map((column) => dto[column]);
        values.push(id);

        const result = await pool.query<Accessory>(
            `UPDATE figure_accessories SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING ${COLUMNS};`,
            values
        );
        return result.rows[0] ?? null;
    }

    /**
     * Deletes the accessory AND its photo rows in one transaction (decision: deleting an
     * accessory takes its photos with it). The FK accessories_photos → figure_accessories is
     * ON DELETE RESTRICT, so the photos must go first. Files are NOT touched here: the service
     * removes them after COMMIT, so a failed transaction never leaves rows without files.
     */
    async deleteWithPhotos(id: number): Promise<DeletedAccessory | null> {
        return withTransaction(async (client) => {
            // FOR UPDATE locks the accessory: an upload running at the same time must wait
            // (its FK check needs this row) and then fails cleanly because the row is gone.
            const current = await client.query<Accessory>(
                `SELECT ${COLUMNS} FROM figure_accessories WHERE id = $1 FOR UPDATE;`,
                [id]
            );
            const accessory = current.rows[0];
            if (!accessory) return null; // nothing written yet

            const photos = await client.query<{ storage_key: string }>(
                `DELETE FROM accessories_photos WHERE figure_accessory_id = $1 RETURNING storage_key;`,
                [id]
            );

            await client.query(`DELETE FROM figure_accessories WHERE id = $1;`, [id]);

            return { accessory, photoKeys: photos.rows.map((p) => p.storage_key) };
        });
    }
}
