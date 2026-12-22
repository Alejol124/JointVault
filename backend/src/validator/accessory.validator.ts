import { z } from 'zod';

import {
    STATUS,
    TYPE
} from '../types/statusAccessories.js';
import { INT_MAX, bodyId, queryId } from './common.validator.js';

// Nullable URL: trims whitespace, converts "" to null, and validates http/https to match chk_store_url_format
const nullableHttpUrl = z
    .string()
    .trim()
    .transform((val) => (val === '' ? null : val))
    .pipe(
        z
            .url({
                protocol: /^https?$/,
                hostname: z.regexes.domain,
                error: 'Store URL must be a valid http or https URL',
            })
            .nullable()
    )
    .nullable()
    .optional();

// 1. Base object: allow null or undefined, but do not fill null.
//    .partial() reuses this for PATCH.
const baseAccessorySchema = z.object({
    figure_id: bodyId('Figure ID'),
    name: z
        .string({ error: 'Name is required' })
        .trim()
        .min(1, 'Name cannot be empty')
        .max(200, 'Name must be at most 200 characters'),
    type: z.enum(TYPE, { error: 'Invalid accessory type' }),
    purchase_date: z.iso
        .date({ error: 'Purchase date must be a real date in YYYY-MM-DD format' })
        .nullable()
        .optional(),
    // Whole COP: the column is INTEGER (like figures.estimated_price), so 12.5 must be rejected here
    price: z
        .number({ error: 'Price must be a number' })
        .int('Price must be a whole number of pesos')
        .nonnegative('Price cannot be negative')
        .max(INT_MAX, 'Price is too large')
        .nullable()
        .optional(),
    status: z.enum(STATUS, { error: 'Invalid accessory status' }),
    store_url: nullableHttpUrl,
});

// 2. POST
export const createAccessorySchema = baseAccessorySchema.transform((data) => ({
    ...data,
    purchase_date: data.purchase_date ?? null,
    price: data.price ?? null,
    store_url: data.store_url ?? null,
}));

// 3. PATCH
// figure_id is fixed once the accessory exists (decision: an accessory can't move to another figure).
// z.object drops unknown keys, so a figure_id sent in a PATCH body is ignored, never applied.
export const updateAccessorySchema = baseAccessorySchema
    .omit({ figure_id: true })
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    });

// 4. GET / query string (?figure_id=&type=&status=). Every filter is optional:
//    the Accessories page lists all figures, the figure page passes figure_id.
export const listAccessoriesQuerySchema = z.object({
    figure_id: queryId('Figure ID'),
    type: z.enum(TYPE, { error: 'Invalid accessory type' }).optional(),
    status: z.enum(STATUS, { error: 'Invalid accessory status' }).optional(),
});

export type CreateAccessoryDTO = z.infer<typeof createAccessorySchema>;
export type UpdateAccessoryDTO = z.infer<typeof updateAccessorySchema>;
export type AccessoryFilters = z.infer<typeof listAccessoriesQuerySchema>;
