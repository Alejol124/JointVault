import pool from "../../database/pool.js";
import type { QueryResultRow } from "pg";

export interface Figure extends QueryResultRow {
    id: number;
    name: string;
    franchise_id: number;
    character_id: number;
    product_line_id: number | null;
    arc_id: number | null;
    description: string | null;
    commercial_status: 'Anunciada' | 'Preventa disponible' | 'Próximo lanzamiento' | 'Disponible' | 'Agotada' | 'Descontinuada';
    acquisition_status: 'Deseada' | 'Reservada' | 'Comprada' | 'En tránsito' | 'En colección';
    announcement_date: Date | string | null; // Depende de cómo manejes las fechas en tu driver de PostgreSQL (Date o string ISO)
    release_year: number | null;
    release_month: number | null;
    estimated_price: number | null;
    purchase_priority: 'Urgente' | 'Alta' | 'Media' | 'Baja' | null;
    purchase_order: number | null;
    personal_notes: string | null;
    is_archived: boolean;
}

//'is_archived' (Default false)
export interface CreateFigureDTO {
    name: string;
    franchise_id: number;
    character_id: number;
    product_line_id: number | null;
    arc_id: number | null;
    description: string | null;
    commercial_status: 'Anunciada' | 'Preventa disponible' | 'Próximo lanzamiento' | 'Disponible' | 'Agotada' | 'Descontinuada';
    acquisition_status: 'Deseada' | 'Reservada' | 'Comprada' | 'En tránsito' | 'En colección';
    announcement_date: Date | string | null;
    release_year: number | null;
    release_month: number | null;
    estimated_price: number | null;
    purchase_priority: 'Urgente' | 'Alta' | 'Media' | 'Baja' | null;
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
    commercial_status?: 'Anunciada' | 'Preventa disponible' | 'Próximo lanzamiento' | 'Disponible' | 'Agotada' | 'Descontinuada';
    acquisition_status?: 'Deseada' | 'Reservada' | 'Comprada' | 'En tránsito' | 'En colección';
    announcement_date?: Date | string | null;
    release_year?: number | null;
    release_month?: number | null;
    estimated_price?: number | null;
    purchase_priority?: 'Urgente' | 'Alta' | 'Media' | 'Baja' | null;
    purchase_order?: number | null;
    personal_notes?: string | null;
    is_archived?: boolean; //Only for update
};

export interface IFigureRepository {
    getAll(): Promise<Figure[]>;
}

export class FigureRepository implements IFigureRepository {
    async getAll(): Promise<Figure[]> {
        const result = await pool.query<Figure>(
            `SELECT 
            f.name AS figure_name,
            fr.name AS franchise_name,
            c.name AS character_name,
            pl.name AS product_line_name,
            a.arc_name AS arc_name, -- Corregido de a.arc_name a a.name
            f.description,
            f.commercial_status,
            f.announcement_date,
            f.release_year,
            f.release_month,
            f.estimated_price, --Se le agregó el alias de tabla 'f.'
            f.purchase_priority,
            f.purchase_order,
            f.personal_notes,
            f.is_archived
        FROM figures f
        LEFT JOIN franchises fr ON fr.id = f.franchise_id
        LEFT JOIN characters c ON c.id = f.character_id
        LEFT JOIN product_lines pl ON pl.id = f.product_line_id
        LEFT JOIN arcs a ON a.id = f.arc_id;`,
        );
        return result.rows;
    }
}