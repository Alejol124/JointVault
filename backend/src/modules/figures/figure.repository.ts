import pool from "../../database/pool.js";
import type { QueryResultRow } from "pg";

import { type AcquisitionStatus, type CommercialStatus, type PurchasePriority } from "../../types/statusFigures.js"
import type { CreateFigureDTO, UpdateFigureDTO, FigureFilters, FigureSort } from "../../validator/figure.validator.js";

export interface Figure extends QueryResultRow {
    id: number;
    name: string;
    franchise_id: number;
    character_id: number;
    product_line_id: number | null;
    arc_id: number | null;
    description: string | null;
    commercial_status: CommercialStatus;
    acquisition_status: AcquisitionStatus;
    announcement_date: string | null;
    release_year: number | null;
    release_month: number | null;
    estimated_price: number | null;
    purchase_priority: PurchasePriority | null;
    purchase_order: number | null;
    personal_notes: string | null;
    is_archived: boolean;
}

// What the SQL returns: names + aggregates + the storage_key of the primary photo
export type FigureSummaryRow = Figure & {
    franchise_name: string;
    character_name: string;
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
        fr.name AS franchise_name,
        f.franchise_id,
        c.name AS character_name,
        f.character_id,
        pl.name AS product_line_name,
        f.product_line_id,
        a.arc_name,
        f.arc_id,
        f.description,
        f.commercial_status,
        f.acquisition_status,
        f.announcement_date,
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
    JOIN characters c ON c.id = f.character_id
    LEFT JOIN product_lines pl ON pl.id = f.product_line_id
    LEFT JOIN arcs a ON a.id = f.arc_id
    LEFT JOIN figure_photos pp ON pp.figure_id = f.id AND pp.is_primary
`;

// Whitelist: the client picks a key, never raw SQL
const ORDER_BY: Record<FigureSort, string> = {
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
const UPDATABLE_COLUMNS = [
    "name",
    "franchise_id",
    "character_id",
    "product_line_id",
    "arc_id",
    "description",
    "commercial_status",
    "acquisition_status",
    "announcement_date",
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

        if (filters.franchise_id !== undefined) where.push(`f.franchise_id = ${param(filters.franchise_id)}`);
        if (filters.character_id !== undefined) where.push(`f.character_id = ${param(filters.character_id)}`);
        if (filters.product_line_id !== undefined) where.push(`f.product_line_id = ${param(filters.product_line_id)}`);
        if (filters.arc_id !== undefined) where.push(`f.arc_id = ${param(filters.arc_id)}`);
        if (filters.commercial_status) where.push(`f.commercial_status = ${param(filters.commercial_status)}`);
        if (filters.acquisition_status) where.push(`f.acquisition_status = ${param(filters.acquisition_status)}`);
        if (filters.purchase_priority) where.push(`f.purchase_priority = ${param(filters.purchase_priority)}`);

        if (filters.q) {
            const p = param(`%${escapeLike(filters.q)}%`);
            where.push(`(f.name ILIKE ${p} OR fr.name ILIKE ${p} OR c.name ILIKE ${p} OR pl.name ILIKE ${p} OR a.arc_name ILIKE ${p})`);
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

    async create(dto: CreateFigureDTO): Promise<Figure | null> {
        const result = await pool.query<Figure>(
            `INSERT INTO figures (
                name,               -- $1
                franchise_id,       -- $2
                character_id,       -- $3
                product_line_id,    -- $4
                arc_id,             -- $5
                description,        -- $6
                commercial_status,  -- $7
                acquisition_status, -- $8
                announcement_date,  -- $9
                release_year,       -- $10
                release_month,      -- $11
                estimated_price,    -- $12
                purchase_priority,  -- $13
                purchase_order,     -- $14
                personal_notes      -- $15
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            RETURNING *;`,
            [
                dto.name,
                dto.franchise_id,
                dto.character_id,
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
            ]
        );
        return result.rows[0] ?? null;
    }

    // Dynamic SET: only the keys present in the body. Unlike COALESCE, this CAN set a column to NULL.
    async update(id: number, dto: UpdateFigureDTO): Promise<Figure | null> {
        const columns = UPDATABLE_COLUMNS.filter((column) => dto[column] !== undefined);

        if (columns.length === 0) {
            const current = await pool.query<Figure>(`SELECT * FROM figures WHERE id = $1;`, [id]);
            return current.rows[0] ?? null;
        }

        const sets = columns.map((column, i) => `${column} = $${i + 1}`);
        const values: unknown[] = columns.map((column) => dto[column]);
        values.push(id);

        const result = await pool.query<Figure>(
            `UPDATE figures SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *;`,
            values
        );
        return result.rows[0] ?? null;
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
