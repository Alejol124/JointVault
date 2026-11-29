import { z } from "zod";

export const idParamSchema = z.object({
    id: z.coerce
        .number({ error: "ID must be a valid number" })
        .int("ID must be integer")
        .positive("ID must be greater than 0")
        // PostgreSQL INTEGER limit: a bigger id makes pg throw 22003 → 500
        .max(2_147_483_647, "ID is too large"),
});
