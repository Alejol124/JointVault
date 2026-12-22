import { bodyLimit } from "hono/body-limit";
import { MAX_PHOTO_SIZE } from "../utils/storage.js";

/**
 * Rejects a photo upload whose body is too big BEFORE reading it into memory (413).
 * Shared by every upload route (figure photos, accessory photos). Put it first in the chain.
 */
export const photoBodyLimit = bodyLimit({
    maxSize: MAX_PHOTO_SIZE,
    onError: (c) => {
        return c.json(
            { ok: false, error: "File size exceeds the 10 MB limit" },
            413
        );
    },
});
