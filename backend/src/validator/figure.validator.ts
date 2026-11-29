import { z } from 'zod';

import {
    COMMERCIAL_STATUS,
    ACQUISITION_STATUS,
    PURCHASE_PRIORITY,
} from '../types/statusFigures.js';

// Largest value a PostgreSQL INTEGER column accepts. Anything above makes pg
// throw 22003 (numeric out of range), which would end up as a 500.
const INT_MAX = 2_147_483_647;

//NULL string: "" and "   " become null, so "no description" is stored one way only
const nullableText = z
    .string()
    .trim()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .optional();

// Required IDs (no coerce: JSON already sends numbers)
const requiredId = (label: string) =>
    z
        .number({ error: `${label} is required and must be a number` })
        .int(`${label} must be an integer`)
        .positive(`${label} must be greater than 0`)
        .max(INT_MAX, `${label} is too large`);

//Optional IDs (no coerce: it would turn null into 0)
const nullableId = (label: string) => requiredId(label).nullable().optional();

// 1. Base object: allow null or undefined, but do not fill null. No cross-field rules here,
//    so .partial() can reuse it for PATCH.
const baseFigureSchema = z.object({
    name: z.string({ error: 'Name is required' }).trim().min(1, 'Name cannot be empty'),
    franchise_id: requiredId('Franchise ID'),
    character_id: requiredId('Character ID'),
    product_line_id: nullableId('Product line ID'),
    arc_id: nullableId('Arc ID'),
    description: nullableText,
    commercial_status: z.enum(COMMERCIAL_STATUS, { error: 'Invalid commercial status' }),
    acquisition_status: z.enum(ACQUISITION_STATUS, { error: 'Invalid acquisition status' }),
    announcement_date: z.iso.date({ error: 'Announcement date must be a real date in YYYY-MM-DD format' }).nullable().optional(),
    release_year: z
        .number({ error: 'Release year must be a number' })
        .int('Release year must be an integer')
        .min(1900, 'Release year must be between 1900 and 2100')
        .max(2100, 'Release year must be between 1900 and 2100')
        .nullable()
        .optional(),
    release_month: z
        .number({ error: 'Release month must be a number' })
        .int('Release month must be an integer')
        .min(1, 'Release month must be between 1 and 12')
        .max(12, 'Release month must be between 1 and 12')
        .nullable()
        .optional(),
    // Whole COP: the column is INTEGER, so 12.5 must be rejected here (pg would throw 22P02 → 500)
    estimated_price: z
        .number({ error: 'Estimated price must be a number' })
        .int('Estimated price must be a whole number of pesos')
        .nonnegative('Estimated price cannot be negative')
        .max(INT_MAX, 'Estimated price is too large')
        .nullable()
        .optional(),
    purchase_priority: z.enum(PURCHASE_PRIORITY, { error: 'Invalid purchase priority' }).nullable().optional(),
    purchase_order: z
        .number({ error: 'Purchase order must be a number' })
        .int('Purchase order must be an integer')
        .positive('Purchase order must be greater than 0')
        .max(INT_MAX, 'Purchase order is too large')
        .nullable()
        .optional(),
    personal_notes: nullableText,
});

// 2. POST
export const createFigureSchema = baseFigureSchema
    .transform((data) => ({
        ...data,
        product_line_id: data.product_line_id ?? null,
        arc_id: data.arc_id ?? null,
        description: data.description ?? null,
        announcement_date: data.announcement_date ?? null,
        release_year: data.release_year ?? null,
        release_month: data.release_month ?? null,
        estimated_price: data.estimated_price ?? null,
        purchase_priority: data.purchase_priority ?? null,
        purchase_order: data.purchase_order ?? null,
        personal_notes: data.personal_notes ?? null,
    }))
    .refine((data) => !(data.release_month !== null && data.release_year === null), {
        message: 'Release year is required when release month is provided',
        path: ['release_month'],
    });

// 3. PATCH
// Only checks what comes in the body. If the body sends only release_month and the stored
// figure has no year, the DB CHECK chk_consistency_release catches it (mapped in the service).
export const updateFigureSchema = baseFigureSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided for update',
    })
    .refine((data) => !(data.release_month != null && data.release_year === null), {
        message: 'Release year cannot be null when release month is set',
        path: ['release_month'],
    });

// 4. ON/OFF Archivated figures
export const archiveFigureSchema = z.object({
    is_archived: z.boolean({ error: 'is_archived must be a boolean' }),
});

// 5. GET / query string (?q=&franchise_id=&...&archived=false&sort=newest)
// Query params always arrive as strings, so here coerce IS the right tool.
export const FIGURE_SORTS = ['name', 'release', 'price', 'newest', 'priority'] as const;

const queryId = (label: string) =>
    z.coerce
        .number({ error: `${label} must be a valid number` })
        .int(`${label} must be an integer`)
        .positive(`${label} must be greater than 0`)
        .max(INT_MAX, `${label} is too large`)
        .optional();

export const listFiguresQuerySchema = z.object({
    q: z
        .string()
        .trim()
        .max(100, 'Search text is too long')
        .transform((val) => (val === '' ? undefined : val))
        .optional(),
    franchise_id: queryId('Franchise ID'),
    character_id: queryId('Character ID'),
    product_line_id: queryId('Product line ID'),
    arc_id: queryId('Arc ID'),
    commercial_status: z.enum(COMMERCIAL_STATUS, { error: 'Invalid commercial status' }).optional(),
    acquisition_status: z.enum(ACQUISITION_STATUS, { error: 'Invalid acquisition status' }).optional(),
    purchase_priority: z.enum(PURCHASE_PRIORITY, { error: 'Invalid purchase priority' }).optional(),
    archived: z.stringbool({ error: 'archived must be true or false' }).default(false),
    sort: z.enum(FIGURE_SORTS, { error: `sort must be one of: ${FIGURE_SORTS.join(', ')}` }).default('newest'),
});

export type CreateFigureDTO = z.infer<typeof createFigureSchema>;
export type UpdateFigureDTO = z.infer<typeof updateFigureSchema>;
export type ArchiveFigureDTO = z.infer<typeof archiveFigureSchema>;
export type FigureFilters = z.infer<typeof listFiguresQuerySchema>;
export type FigureSort = (typeof FIGURE_SORTS)[number];
