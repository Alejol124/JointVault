import { z } from "zod";

// Same rules as idParamSchema, but with a name that says WHICH id it is.
// :figureId and :photoId never get mixed up this way.
const positiveIntParam = (label: string) =>
    z.coerce
        .number({ error: `${label} must be a valid number` })
        .int(`${label} must be an integer`)
        .positive(`${label} must be greater than 0`)
        .max(2_147_483_647, `${label} is too large`);

export const figureIdParamSchema = z.object({
    figureId: positiveIntParam("Figure ID"),
});

export const photoIdParamSchema = z.object({
    photoId: positiveIntParam("Photo ID"),
});
