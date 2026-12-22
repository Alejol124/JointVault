import pool from "../../database/pool.js";
import { withTransaction } from "../../database/transaction.js";
import type { PoolClient, QueryResultRow } from "pg";

import { type AcquisitionStatus, type CommercialStatus, type ItemType, type PurchasePriority } from "../../types/statusFigures.js"
import type { CreateFigureDTO, UpdateFigureDTO, FigureFilters, FigureSort } from "../../validator/figure.validator.js";

export interface Figure extends QueryResultRow {
    id: number;
    name: string;
    item_type: ItemType;
    franchise_id: number;
    // No character_id: the characters live in figure_characters (an item can have several)
    product_line_id: number | null;
    arc_id: number | null;
    description: string | null;
    commercial_status: CommercialStatus;
    acquisition_status: AcquisitionStatus;
    announcement_date: string | null;
    acquisition_date: string | null; // DATE: day it was paid for (pg's DATE parser keeps "YYYY-MM-DD")
    release_year: number | null;
    release_month: number | null;
    estimated_price: number | null;
    purchase_priority: PurchasePriority | null;
    purchase_order: number | null;
    personal_notes: string | null;
    is_archived: boolean;
}

/** One character of a catalog item, as the summary returns it. */
export interface FigureCharacter {
    id: number;
    name: string;
}

// What the SQL returns: names + aggregates + the storage_key of the primary photo
export type FigureSummaryRow = Figure & {
    franchise_name: string;
    characters: FigureCharacter[]; // a 'Figura' has exactly one, a 'Set de accesorios' one or more
    product_line_name: string | null;
    arc_name: string | null;
    primary_photo_key: string | null;
    accessory_count: number;
    total_spent: number;
    total_saved: number;
};

// Read model sent to the client: the key becomes a URL (built in the service with photoUrl)
export type FigureSummary = Omit<FigureSummaryRow, "primary_photo_key"> & {
    primary_photo_url: string | null;
};

// Shared SELECT ... FROM ... JOIN for every read. Each method only appends WHERE/ORDER BY.
// Safe to concatenate: it is our own text, never user input.
const SUMMARY_SELECT = `
    SELECT
        f.id,
        f.name,
        f.item_type,
        fr.name AS franchise_name,
        f.franchise_id,
        -- The item's characters as a JSON array, oldest character first (Luffy before Zoro...).
        -- A subquery instead of a JOIN, so a pack with 7 characters is still ONE row.
        -- pg turns the json value into a JS array of objects by itself.
        COALESCE(
            (SELECT json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.id)
             FROM figure_characters fc
             JOIN characters c ON c.id = fc.character_id
             WHERE fc.figure_id = f.id),
            '[]'::json
        ) AS characters,
        pl.name AS product_line_name,
        f.product_line_id,
        a.arc_name,
        f.arc_id,
        f.description,
        f.commercial_status,
        f.acquisition_status,
        f.announcement_date,
        f.acquisition_date,
        f.release_year,
        f.release_month,
        f.estimated_price,
        f.purchase_priority,
        f.purchase_order,
        f.personal_notes,
        f.is_archived,
        -- At most one row thanks to the partial unique index idx_figure_primary_photo,
        -- so this JOIN never duplicates a figure
        pp.storage_key AS primary_photo_key,
        (SELECT COUNT(*)::int FROM figure_accessories fa WHERE fa.figure_id = f.id) AS accessory_count,
        -- TODO (finances module): SUM of expenses / savings of this figure
        0 AS total_spent,
        0 AS total_saved
    FROM figures f
    JOIN franchises fr ON fr.id = f.franchise_id
    LEFT JOIN product_lines pl ON pl.id = f.product_line_id
    LEFT JOIN arcs a ON a.id = f.arc_id
    LEFT JOIN figure_photos pp ON pp.figure_id = f.id AND pp.is_primary
`;

// Whitelist: the client picks a key, never raw SQL
const ORDER_BY: Record<FigureSort, string> = {
    // Most recently paid first. Not acquired yet (no date) go after, newest added first.
    // f.id breaks ties between figures paid the same day: the one added last goes first.
    acquired: `f.acquisition_date DESC NULLS LAST, f.id DESC`,
    name: `f.name ASC, f.id ASC`,
    // Year-only releases go after the ones with a month in that same year
    release: `f.release_year ASC NULLS LAST, COALESCE(f.release_month, 13) ASC, f.name ASC`,
    price: `f.estimated_price DESC NULLS LAST, f.name ASC`,
    newest: `f.id DESC`,
    priority: `
        f.purchase_order ASC NULLS LAST,
        CASE f.purchase_priority
            WHEN 'Urgente' THEN 1
            WHEN 'Alta' THEN 2
            WHEN 'Media' THEN 3
            WHEN 'Baja' THEN 4
            ELSE 5
        END,
        f.name ASC`,
};

// Columns a PATCH may touch. id and is_archived are not here on purpose.
// character_ids is not a column: it replaces the rows of figure_characters (see update).
const UPDATABLE_COLUMNS = [
    "name",
    "item_type",
    "franchise_id",
    "product_line_id",
    "arc_id",
    "description",
    "commercial_status",
    "acquisition_status",
    "announcement_date",
    "acquisition_date",
    "release_year",
    "release_month",
    "estimated_price",
    "purchase_priority",
    "purchase_order",
    "personal_notes",
] as const satisfies readonly (keyof UpdateFigureDTO)[];

// "%" and "_" are wildcards in ILIKE; escape them so a search for "100%" means the text "100%"
function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Small interface for other modules that only need to know if a figure exists (like IArcChecker). */
export interface IFigureChecker {
    exists(id: number): Promise<boolean>;
}

export interface IFigureRepository extends IFigureChecker {
    getAll(filters: FigureFilters): Promise<FigureSummaryRow[]>;
    getById(id: number): Promise<FigureSummaryRow | null>;
    create(dto: CreateFigureDTO): Promise<Figure | null>;
    update(id: number, dto: UpdateFigureDTO): Promise<Figure | null>;
    setArchived(id: number, isArchived: boolean): Promise<Figure | null>;
    delete(id: number): Promise<Figure | null>;
}

export class FigureRepository implements IFigureRepository {
    async exists(id: number): Promise<boolean> {
        const result = await pool.query<{ exists: boolean }>(
            `SELECT EXISTS (SELECT 1 FROM figures WHERE id = $1) AS exists;`,
            [id]
        );
        return result.rows[0]?.exists ?? false;
    }

    async getAll(filters: FigureFilters): Promise<FigureSummaryRow[]> {
        const where: string[] = [filters.archived ? `f.is_archived` : `NOT f.is_archived`];
        const values: unknown[] = [];

        // Pushes the value and returns its placeholder ($1, $2, ...)
        const param = (value: unknown): string => {
            values.push(value);
            return `$${values.length}`;
        };

        if (filters.item_type) where.push(`f.item_type = ${param(filters.item_type)}`);
        if (filters.franchise_id !== undefined) where.push(`f.franchise_id = ${param(filters.franchise_id)}`);
        // EXISTS: "the item has this character among its characters" (a pack matches each of them)
        if (filters.character_id !== undefined) {
            where.push(`EXISTS (SELECT 1 FROM figure_characters fc WHERE fc.figure_id = f.id AND fc.character_id = ${param(filters.character_id)})`);
        }
        if (filters.product_line_id !== undefined) where.push(`f.product_line_id = ${param(filters.product_line_id)}`);
        if (filters.arc_id !== undefined) where.push(`f.arc_id = ${param(filters.arc_id)}`);
        if (filters.commercial_status) where.push(`f.commercial_status = ${param(filters.commercial_status)}`);
        if (filters.acquisition_status) where.push(`f.acquisition_status = ${param(filters.acquisition_status)}`);
        if (filters.purchase_priority) where.push(`f.purchase_priority = ${param(filters.purchase_priority)}`);

        if (filters.q) {
            const p = param(`%${escapeLike(filters.q)}%`);
            where.push(`(
                f.name ILIKE ${p} OR fr.name ILIKE ${p} OR pl.name ILIKE ${p} OR a.arc_name ILIKE ${p}
                OR EXISTS (
                    SELECT 1 FROM figure_characters fc JOIN characters c ON c.id = fc.character_id
                    WHERE fc.figure_id = f.id AND c.name ILIKE ${p}
                )
            )`);
        }

        const result = await pool.query<FigureSummaryRow>(
            `${SUMMARY_SELECT} WHERE ${where.join(" AND ")} ORDER BY ${ORDER_BY[filters.sort]};`,
            values
        );
        return result.rows;
    }

    // No archived filter: an archived figure must still open by its link (to restore it)
    async getById(id: number): Promise<FigureSummaryRow | null> {
        const result = await pool.query<FigureSummaryRow>(
            `${SUMMARY_SELECT} WHERE f.id = $1;`,
            [id]
        );
        return result.rows[0] ?? null;
    }

    /**
     * The item and its characters are saved in ONE transaction. The constraint trigger
     * check_characters_of_figure runs at COMMIT and rejects an item without characters
     * (or a 'Figura' with several), so both inserts must be in the same transaction.
     */
    async create(dto: CreateFigureDTO): Promise<Figure | null> {
        return withTransaction(async (client) => {
            const result = await client.query<Figure>(
                `INSERT INTO figures (
                    name,               -- $1
                    franchise_id,       -- $2
                    product_line_id,    -- $3
                    arc_id,             -- $4
                    description,        -- $5
                    commercial_status,  -- $6
                    acquisition_status, -- $7
                    announcement_date,  -- $8
                    release_year,       -- $9
                    release_month,      -- $10
                    estimated_price,    -- $11
                    purchase_priority,  -- $12
                    purchase_order,     -- $13
                    personal_notes,     -- $14
                    acquisition_date,   -- $15 (NULL on a paid figure → the trigger puts today)
                    item_type           -- $16
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
                RETURNING *;`,
                [
                    dto.name,
                    dto.franchise_id,
                    dto.product_line_id,
                    dto.arc_id,
                    dto.description,
                    dto.commercial_status,
                    dto.acquisition_status,
                    dto.announcement_date,
                    dto.release_year,
                    dto.release_month,
                    dto.estimated_price,
                    dto.purchase_priority,
                    dto.purchase_order,
                    dto.personal_notes,
                    dto.acquisition_date,
                    dto.item_type,
                ]
            );
            const figure = result.rows[0];
            if (!figure) return null;

            await insertCharacters(client, figure.id, figure.franchise_id, dto.character_ids);
            return figure;
        });
    }

    /**
     * Dynamic SET: only the keys present in the body. Unlike COALESCE, this CAN set a column to NULL.
     * character_ids (when sent) REPLACES the item's characters, in the same transaction.
     */
    async update(id: number, dto: UpdateFigureDTO): Promise<Figure | null> {
        return withTransaction(async (client) => {
            // Lock the item so two edits of it can't interleave; not found → null (404), nothing written
            const current = await client.query<Figure>(`SELECT * FROM figures WHERE id = $1 FOR UPDATE;`, [id]);
            if (!current.rows[0]) return null;

            // Remove the old characters BEFORE changing franchise_id: otherwise ON UPDATE CASCADE would
            // carry the new franchise to them and their composite FK would reject the change.
            if (dto.character_ids !== undefined) {
                await client.query(`DELETE FROM figure_characters WHERE figure_id = $1;`, [id]);
            }

            let figure = current.rows[0];
            const columns = UPDATABLE_COLUMNS.filter((column) => dto[column] !== undefined);
            if (columns.length > 0) {
                const sets = columns.map((column, i) => `${column} = $${i + 1}`);
                const values: unknown[] = columns.map((column) => dto[column]);
                values.push(id);

                const result = await client.query<Figure>(
                    `UPDATE figures SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *;`,
                    values
                );
                figure = result.rows[0] ?? figure;
            }

            if (dto.character_ids !== undefined) {
                // With the item's FINAL franchise: the FK checks every character belongs to it
                await insertCharacters(client, id, figure.franchise_id, dto.character_ids);
            }
            return figure;
        });
    }

    async setArchived(id: number, isArchived: boolean): Promise<Figure | null> {
        const result = await pool.query<Figure>(
            `UPDATE figures SET is_archived = $1 WHERE id = $2 RETURNING *;`,
            [isArchived, id]
        );
        return result.rows[0] ?? null;
    }

    async delete(id: number): Promise<Figure | null> {
        const result = await pool.query<Figure>(
            `DELETE FROM figures WHERE id = $1 RETURNING *;`,
            [id]
        );
        return result.rows[0] ?? null;
    }
}

/**
 * One INSERT for all the characters: unnest() turns the array into rows.
 * franchise_id goes in every row so the composite FKs check that each character
 * belongs to the item's franchise (figure_characters_character_fkey).
 */
async function insertCharacters(client: PoolClient, figureId: number, franchiseId: number, characterIds: number[]): Promise<void> {
    await client.query(
        `INSERT INTO figure_characters (figure_id, character_id, franchise_id)
         SELECT $1, unnest($2::int[]), $3;`,
        [figureId, characterIds, franchiseId]
    );
}
