import { appConfig } from "../config/env.js";

/**
 * Two different things, kept apart on purpose:
 *  - UPLOADS_DIR:   where the files live ON DISK (backend/uploads by default).
 *  - UPLOADS_ROUTE: the URL path the browser uses to ask for them.
 * A storage_key like "figures/1/luffy1.webp" is relative to both.
 */
export const UPLOADS_DIR = appConfig.UPLOADS_DIR;
export const UPLOADS_ROUTE = "/uploads";

/**
 * The ONLY place that turns a storage_key into a URL.
 * Relative on purpose ("/uploads/figures/1/luffy1.webp"): it works through the
 * Vite proxy in development and on any domain later, without hardcoding localhost.
 * If one day the photos move to the cloud, only this function changes.
 */
export function photoUrl(storageKey: string): string {
    const cleanKey = storageKey.replace(/^\/+/, "");
    return `${UPLOADS_ROUTE}/${cleanKey}`;
}
