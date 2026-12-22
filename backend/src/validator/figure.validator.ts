import { z } from 'zod';

import {
    COMMERCIAL_STATUS,
    ACQUISITION_STATUS,
    PURCHASE_PRIORITY,
    OWNED_ACQUISITION_STATUS,
    ITEM_TYPE,
    type AcquisitionStatus,
} from '../types/statusFigures.js';
import { INT_MAX, bodyId, queryId } from './common.validator.js';

// Today as YYYY-MM-DD in the server's local time zone (Colombia). toISOString() would use UTC,
// which after 7 p.m. in Colombia is already tomorrow.
const todayLocal = (): string => new Date().toLocaleDateString('en-CA');

const isOwned = (status: AcquisitionStatus): boolean => OWNED_ACQUISITION_STATUS.includes(status);
const OWNED_DATE_MESSAGE = 'Only figures you already paid for (Comprada, En tránsito, En colección) can have an acquisition date';

//NULL string: "" and "   " become null, so "no description" is stored one way only
const nullableText = z
    .string()
    .trim()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .optional();

//Optional IDs (no coerce: it would turn null into 0)
const nullableId = (label: string) => bodyId(label).nullable().optional();

// The characters of a catalog item (rows of figure_characters). At least one, no repeats.
// "Exactly one for a 'Figura'" is checked below when the body has both fields; the DB
// constraint trigger check_characters_of_figure always has the last word.
const characterIds = z
    .array(bodyId('Character ID'), { error: 'character_ids must be a list of character IDs' })
    .min(1, 'Pick at least one character')
    .max(50, 'Too many characters')
    .refine((ids) => new Set(ids).size === ids.length, 'The same character is listed twice');

const SINGLE_CHARACTER_MESSAGE = "A figure has exactly one character. Only an accessory pack ('Set de accesorios') can have several";

// 1. Base object: allow null or undefined, but do not fill null. No cross-field rules here,
//    so .partial() can reuse it for PATCH.
const baseFigureSchema = z.object({
    name: z.string({ error: 'Name is required' }).trim().min(1, 'Name cannot be empty'),
    item_type: z.enum(ITEM_TYPE, { error: 'Invalid item type' }).optional(),
    franchise_id: bodyId('Franchise ID'),
    character_ids: characterIds,
    product_line_id: nullableId('Product line ID'),
    arc_id: nullableId('Arc ID'),
    description: nullableText,
    commercial_status: z.enum(COMMERCIAL_STATUS, { error: 'Invalid commercial status' }),
    acquisition_status: z.enum(ACQUISITION_STATUS, { error: 'Invalid acquisition status' }),
    announcement_date: z.iso.date({ error: 'Announcement date must be a real date in YYYY-MM-DD format' }).nullable().optional(),
    // Day you paid for it (DATE, no time). Left empty on a paid figure, the DB trigger puts today.
    // YYYY-MM-DD strings compare correctly as text, so <= works for "not in the future".
    acquisition_date: z.iso
        .date({ error: 'Acquisition date must be a real date in YYYY-MM-DD format' })
        .refine((date) => date <= todayLocal(), 'Acquisition date cannot be in the future')
        .nullable()
        .optional(),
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
        item_type: data.item_type ?? 'Figura',
        product_line_id: data.product_line_id ?? null,
        arc_id: data.arc_id ?? null,
        description: data.description ?? null,
        announcement_date: data.announcement_date ?? null,
        // null on a paid figure → the trigger set_acquisition_date_before_save puts today
        acquisition_date: data.acquisition_date ?? null,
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
    })
    .refine((data) => data.acquisition_date === null || isOwned(data.acquisition_status), {
        message: OWNED_DATE_MESSAGE,
        path: ['acquisition_date'],
    })
    .refine((data) => data.item_type !== 'Figura' || data.character_ids.length === 1, {
        message: SINGLE_CHARACTER_MESSAGE,
        path: ['character_ids'],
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
    })
    // Only when the body has both fields. If it sends just one, the stored value decides:
    // the DB CHECK chk_acquisition_date_status catches it (mapped in the service).
    .refine(
        (data) => !(data.acquisition_date != null && data.acquisition_status !== undefined && !isOwned(data.acquisition_status)),
        { message: OWNED_DATE_MESSAGE, path: ['acquisition_date'] },
    )
    // Same idea: with only one of the two fields in the body, the stored value decides (DB trigger)
    .refine(
        (data) => !(data.item_type === 'Figura' && data.character_ids !== undefined && data.character_ids.length !== 1),
        { message: SINGLE_CHARACTER_MESSAGE, path: ['character_ids'] },
    );

// 4. ON/OFF Archivated figures
export const archiveFigureSchema = z.object({
    is_archived: z.boolean({ error: 'is_archived must be a boolean' }),
});

// 5. GET / query string (?q=&franchise_id=&...&archived=false&sort=acquired)
// Query params always arrive as strings, so here coerce IS the right tool.
// acquired (default) = most recently paid first; figures without a date go after, newest added first.
export const FIGURE_SORTS = ['acquired', 'name', 'release', 'price', 'newest', 'priority'] as const;

export const listFiguresQuerySchema = z.object({
    q: z
        .string()
        .trim()
        .max(100, 'Search text is too long')
        .transform((val) => (val === '' ? undefined : val))
        .optional(),
    item_type: z.enum(ITEM_TYPE, { error: 'Invalid item type' }).optional(),
    franchise_id: queryId('Franchise ID'),
    // Items that include this character (a pack shows up for each of its characters)
    character_id: queryId('Character ID'),
    product_line_id: queryId('Product line ID'),
    arc_id: queryId('Arc ID'),
    commercial_status: z.enum(COMMERCIAL_STATUS, { error: 'Invalid commercial status' }).optional(),
    acquisition_status: z.enum(ACQUISITION_STATUS, { error: 'Invalid acquisition status' }).optional(),
    purchase_priority: z.enum(PURCHASE_PRIORITY, { error: 'Invalid purchase priority' }).optional(),
    archived: z.stringbool({ error: 'archived must be true or false' }).default(false),
    sort: z.enum(FIGURE_SORTS, { error: `sort must be one of: ${FIGURE_SORTS.join(', ')}` }).default('acquired'),
});

export type CreateFigureDTO = z.infer<typeof createFigureSchema>;
export type UpdateFigureDTO = z.infer<typeof updateFigureSchema>;
export type ArchiveFigureDTO = z.infer<typeof archiveFigureSchema>;
export type FigureFilters = z.infer<typeof listFiguresQuerySchema>;
export type FigureSort = (typeof FIGURE_SORTS)[number];
