import pool from "../../database/pool.js";
import type { QueryResultRow } from "pg";

import { type AcquisitionStatus, type CommercialStatus, type PurchasePriority } from "../../types/statusFigures.js"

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

export type FigureSummary = Figure & {
    franchise_name: string;
    character_name: string;
    product_line_name: string | null;
    arc_name: string | null;
};

//'is_archived' (Default false)
export interface CreateFigureDTO {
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
}


// is_archived can be included here.
export type UpdateFigureDTO = {
    name?: string;
    franchise_id?: number;
    character_id?: number;
    product_line_id?: number | null;
    arc_id?: number | null;
    description?: string | null;
    commercial_status?: CommercialStatus;
    acquisition_status?: AcquisitionStatus;
    announcement_date?: string | null;
    release_year?: number | null;
    release_month?: number | null;
    estimated_price?: number | null;
    purchase_priority?: PurchasePriority | null;
    purchase_order?: number | null;
    personal_notes?: string | null;
};

export type ArchiveFigure = {
    is_archived: boolean;
}

export interface IFigureRepository {
    getAll(): Promise<FigureSummary[]>;
}

export class FigureRepository implements IFigureRepository {
    async getAll(): Promise<FigureSummary[]> {
        const result = await pool.query<FigureSummary>(
            `SELECT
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
            f.is_archived
        FROM figures f
        JOIN franchises fr ON fr.id = f.franchise_id
        JOIN characters c ON c.id = f.character_id
        LEFT JOIN product_lines pl ON pl.id = f.product_line_id
        LEFT JOIN arcs a ON a.id = f.arc_id
        WHERE NOT f.is_archived
        ORDER BY f.name ASC;`,
        );
        return result.rows;
    }
}