import pool from "../../database/pool.js";
import type { QueryResultRow } from "pg";

// Write model: exactly the columns of figure_photos
export interface FigurePhoto extends QueryResultRow {
    id: number;
    figure_id: number;
    storage_key: string;
    is_primary: boolean;
}

// Read model: what the client gets (the file's URL, built from storage_key)
export type FigurePhotoResponse = FigurePhoto & {
    url: string;
};

/** Small interface for the figures module: it only needs to read a figure's photos. */
export interface IFigurePhotoReader {
    getByFigureId(figureId: number): Promise<FigurePhoto[]>;
}

export interface IFigurePhotoRepository extends IFigurePhotoReader {
    // Next deliveries: create, setPrimary (transaction), delete
}

export class FigurePhotoRepository implements IFigurePhotoRepository {

    // Primary photo first (the frontend shows the first one big), then in upload order
    async getByFigureId(figureId: number): Promise<FigurePhoto[]> {
        const result = await pool.query<FigurePhoto>(
            `SELECT id, figure_id, storage_key, is_primary
             FROM figure_photos
             WHERE figure_id = $1
             ORDER BY is_primary DESC, id ASC;`,
            [figureId]
        );
        return result.rows;
    }
}
