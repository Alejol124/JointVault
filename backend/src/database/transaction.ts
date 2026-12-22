import type { PoolClient } from "pg";
import pool from "./pool.js";

/**
 * Runs `work` inside one transaction on a single connection:
 *   BEGIN → work(client) → COMMIT, or ROLLBACK if anything throws.
 *
 * Every query that must be atomic has to use the `client` it receives, never `pool`
 * (pool.query could run on another connection, outside this transaction).
 *
 * To stop early without saving anything (e.g. "row not found"), the work can
 * throw, or return a value: returning still COMMITs, so only return early
 * before writing anything.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    // release(error) tells pg to destroy the connection instead of returning it to the pool
    let brokenConnection: Error | undefined;
    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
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
