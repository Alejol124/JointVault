import pool from "../../database/pool.js";
import type { QueryResultRow } from "pg";

// Write model: exactly the columns of figure_photos
export interface FigurePhoto extends QueryResultRow {
    id: number;
    figure_id: number;
    storage_key: string;
    is_primary: boolean;
}

export type FigurePhotoResponse = FigurePhoto & {
    url: string;
};

/** Small interface for the figures module: it only needs to read a figure's photos. */
export interface IFigurePhotoReader {
    getByFigureId(figureId: number): Promise<FigurePhoto[]>;
}

export interface IFigurePhotoRepository extends IFigurePhotoReader {
    create(figureId: number, storageKey: string): Promise<FigurePhoto | null>;
    updatePrimaryPhoto(photoId: number): Promise<FigurePhoto | null>;
    deletePhoto(photoId: number): Promise<FigurePhoto | null>;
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

    async create(figureId: number, storageKey: string): Promise<FigurePhoto | null> {
        const result = await pool.query<FigurePhoto>(
            `INSERT INTO figure_photos (figure_id, storage_key, is_primary)
            VALUES (
            $1,
            $2,
            NOT EXISTS (
           SELECT 1
           FROM figure_photos
           WHERE figure_id = $1 AND is_primary = true
         )
       )
       RETURNING id, figure_id, storage_key, is_primary;`,
            [figureId, storageKey]
        );
        return result.rows[0] ?? null;
    }

    async updatePrimaryPhoto(photoId: number): Promise<FigurePhoto | null> {
        const client = await pool.connect();
        // release(error) tells pg to destroy the connection instead of returning it to the pool
        let brokenConnection: Error | undefined;
        try {
            await client.query("BEGIN");

            const currentResult = await client.query<FigurePhoto>(
                `SELECT id, figure_id, storage_key, is_primary
                 FROM figure_photos
                 WHERE id = $1
                 FOR UPDATE;`,
                [photoId]
            );

            const photo = currentResult.rows[0];

            // 1. Si no existe, ROLLBACK y null (el service lo convierte en 404).
            //    El return pasa igual por el finally, así que la conexión se libera.
            if (!photo) {
                await client.query("ROLLBACK");
                return null;
            }

            // 2. Si ya es la principal (idempotencia), COMMIT y devolverla
            if (photo.is_primary) {
                await client.query("COMMIT");
                return photo;
            }

            // 3. Quitar marca a la anterior. La figura sale de la propia foto:
            //    la URL solo trae photoId.
            await client.query(
                `UPDATE figure_photos
                 SET is_primary = false
                 WHERE figure_id = $1 AND is_primary = true;`,
                [photo.figure_id]
            );

            // 4. Marcar la nueva y devolver las 4 columnas
            const result = await client.query<FigurePhoto>(
                `UPDATE figure_photos
                 SET is_primary = true
                 WHERE id = $1
                 RETURNING id, figure_id, storage_key, is_primary;`,
                [photoId]
            );

            await client.query("COMMIT");
            return result.rows[0] ?? null;

        } catch (error) {
            // If ROLLBACK itself fails (connection lost), keep the original error:
            // it's the real cause. That broken connection is then destroyed, not reused.
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                brokenConnection = rollbackError as Error;
            }
            throw error;
        } finally {
            client.release(brokenConnection);
        }
    }

    async deletePhoto(photoId: number): Promise<FigurePhoto | null> {
        const client = await pool.connect();

        let brokenConnection: Error | undefined;
        try {
            await client.query("BEGIN");

            const currentResult = await client.query<FigurePhoto>(
                `SELECT id, figure_id, storage_key, is_primary
                 FROM figure_photos
                 WHERE id = $1
                 FOR UPDATE;`,
                [photoId]
            );

            const photo = currentResult.rows[0];

            // 1. Si no existe, ROLLBACK y null (el service lo convierte en 404).
            //    El return pasa igual por el finally, así que la conexión se libera.
            if (!photo) {
                await client.query("ROLLBACK");
                return null;
            }

            await client.query(
                `DELETE FROM figure_photos
                 WHERE id = $1;`,
                [photoId]
            );

            if (photo.is_primary) {
                await client.query(
                    `UPDATE figure_photos
                SET is_primary = true
                WHERE id = (
                SELECT id
                FROM figure_photos
                WHERE figure_id = $1
                ORDER BY id ASC
                LIMIT 1);`,
                    [photo.figure_id]
                );
            }

            await client.query("COMMIT");
            return photo;

        } catch (error) {
            // If ROLLBACK itself fails (connection lost), keep the original error:
            // it's the real cause. That broken connection is then destroyed, not reused.
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                brokenConnection = rollbackError as Error;
            }
            throw error;
        } finally {
            client.release(brokenConnection);
        }

    }

}

