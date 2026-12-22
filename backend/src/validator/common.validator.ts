import { z } from "zod";

// Largest value a PostgreSQL INTEGER column accepts. Anything above makes pg
// throw 22003 (numeric out of range), which would end up as a 500.
export const INT_MAX = 2_147_483_647;

/**
 * Id that arrives in the URL path (/:id, /:photoId…). Paths are always text, so it's coerced.
 * The label goes into the messages, so the client knows WHICH id was wrong.
 */
export const paramId = (label: string) =>
    z.coerce
        .number({ error: `${label} must be a valid number` })
        .int(`${label} must be an integer`)
        .positive(`${label} must be greater than 0`)
        .max(INT_MAX, `${label} is too large`);

/** Optional id filter in the query string (?figure_id=3). Also text, so also coerced. */
export const queryId = (label: string) => paramId(label).optional();

/** Required id in a JSON body. No coerce: JSON already sends numbers (and coerce would turn null into 0). */
export const bodyId = (label: string) =>
    z
        .number({ error: `${label} is required and must be a number` })
        .int(`${label} must be an integer`)
        .positive(`${label} must be greater than 0`)
        .max(INT_MAX, `${label} is too large`);

export const idParamSchema = z.object({
    id: paramId("ID"),
});
