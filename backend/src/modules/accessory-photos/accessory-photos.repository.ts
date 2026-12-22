import pool from "../../database/pool.js";
import { withTransaction } from "../../database/transaction.js";
import type { QueryResultRow } from "pg";

// Write model: exactly the columns of accessories_photos (the table has no created_at)
export interface AccessoryPhoto extends QueryResultRow {
    id: number;
    figure_accessory_id: number;
    storage_key: string;
    is_primary: boolean;
}

export type AccessoryPhotoResponse = AccessoryPhoto & {
    url: string;
};

const COLUMNS = `id, figure_accessory_id, storage_key, is_primary`;

export interface IAccessoryPhotoRepository {
    getByAccessoryId(accessoryId: number): Promise<AccessoryPhoto[]>;
    create(accessoryId: number, storageKey: string): Promise<AccessoryPhoto | null>;
    updatePrimaryPhoto(photoId: number): Promise<AccessoryPhoto | null>;
    deletePhoto(photoId: number): Promise<AccessoryPhoto | null>;
}

// Same flow as figure_photos; only the table, the owner column and the index change.
export class AccessoryPhotoRepository implements IAccessoryPhotoRepository {

    // Primary photo first (the viewer shows the first one big), then in upload order
    async getByAccessoryId(accessoryId: number): Promise<AccessoryPhoto[]> {
        const result = await pool.query<AccessoryPhoto>(
            `SELECT ${COLUMNS}
             FROM accessories_photos
             WHERE figure_accessory_id = $1
             ORDER BY is_primary DESC, id ASC;`,
            [accessoryId]
        );
        return result.rows;
    }

    // The accessory's first photo becomes primary: is_primary = "no primary exists yet"
    async create(accessoryId: number, storageKey: string): Promise<AccessoryPhoto | null> {
        const result = await pool.query<AccessoryPhoto>(
            `INSERT INTO accessories_photos (figure_accessory_id, storage_key, is_primary)
             VALUES (
                 $1,
                 $2,
                 NOT EXISTS (
                     SELECT 1
                     FROM accessories_photos
                     WHERE figure_accessory_id = $1 AND is_primary = true
                 )
             )
             RETURNING ${COLUMNS};`,
            [accessoryId, storageKey]
        );
        return result.rows[0] ?? null;
    }

    async updatePrimaryPhoto(photoId: number): Promise<AccessoryPhoto | null> {
        return withTransaction(async (client) => {
            const current = await client.query<AccessoryPhoto>(
                `SELECT ${COLUMNS} FROM accessories_photos WHERE id = $1 FOR UPDATE;`,
                [photoId]
            );
            const photo = current.rows[0];

            // Not found → null (404 in the service). Nothing written yet.
            if (!photo) return null;

            // Already primary (idempotent): return it as is
            if (photo.is_primary) return photo;

            // Unset the old one first, or idx_accessory_primary_photo rejects a second primary.
            // The accessory comes from the photo itself: the URL only carries photoId.
            await client.query(
                `UPDATE accessories_photos
                 SET is_primary = false
                 WHERE figure_accessory_id = $1 AND is_primary = true;`,
                [photo.figure_accessory_id]
            );

            const result = await client.query<AccessoryPhoto>(
                `UPDATE accessories_photos
                 SET is_primary = true
                 WHERE id = $1
                 RETURNING ${COLUMNS};`,
                [photoId]
            );
            return result.rows[0] ?? null;
        });
    }

    async deletePhoto(photoId: number): Promise<AccessoryPhoto | null> {
        return withTransaction(async (client) => {
            const current = await client.query<AccessoryPhoto>(
                `SELECT ${COLUMNS} FROM accessories_photos WHERE id = $1 FOR UPDATE;`,
                [photoId]
            );
            const photo = current.rows[0];

            // Not found → null (404 in the service). Nothing written yet.
            if (!photo) return null;

            await client.query(`DELETE FROM accessories_photos WHERE id = $1;`, [photoId]);

            // If it was the primary, the oldest remaining photo takes its place
            if (photo.is_primary) {
                await client.query(
                    `UPDATE accessories_photos
                     SET is_primary = true
                     WHERE id = (
                         SELECT id
                         FROM accessories_photos
                         WHERE figure_accessory_id = $1
                         ORDER BY id ASC
                         LIMIT 1
                     );`,
                    [photo.figure_accessory_id]
                );
            }

            return photo;
        });
    }
}
