/**
 * Every endpoint the frontend calls, with the request and response it expects.
 * "built" = exists in backend/src today. Everything else is a proposal you can
 * change; if you change a path or shape, update the matching *Api live object.
 */

import type { ModuleKey } from "./source";

export type Method = "GET" | "POST" | "PATCH" | "DELETE";

export interface Endpoint {
  method: Method;
  path: string;
  purpose: string;
  built: boolean;
  body?: string;
  returns: string;
  errors?: string;
}

export interface ModuleContract {
  module: ModuleKey;
  title: string;
  table: string;
  usedBy: string;
  endpoints: Endpoint[];
  rules: string[];
}

export const CONTRACT: ModuleContract[] = [
  {
    module: "franchises",
    title: "Franchises",
    table: "franchises",
    usedBy: "Franchises page, every franchise picker",
    endpoints: [
      { method: "GET", path: "/api/franchises", purpose: "List all franchises", built: true, returns: "Franchise[]  ordered by id" },
      { method: "GET", path: "/api/franchises/:id", purpose: "One franchise", built: true, returns: "Franchise", errors: "404 not found" },
      { method: "POST", path: "/api/franchises", purpose: "Create a franchise", built: true, body: `{ "name": "One Piece", "uses_arcs": true }`, returns: "201 Franchise", errors: "400 invalid data" },
      { method: "PATCH", path: "/api/franchises/:id", purpose: "Rename or turn arcs on/off", built: true, body: `{ "name"?: "…", "uses_arcs"?: false }`, returns: "Franchise", errors: "404, 400 when disabling arcs that figures use (trigger)" },
      { method: "DELETE", path: "/api/franchises/:id", purpose: "Delete an unused franchise", built: true, returns: "Franchise (deleted row)", errors: "404, 409 when characters/arcs/figures reference it" },
    ],
    rules: [
      "Turning uses_arcs off fails while any figure of the franchise has an arc (trigger tg_prevent_disabling_arcs).",
      "Is the franchise name unique? The schema has no UNIQUE yet, but the service already has a 409 message for it. Decide one way and align both.",
    ],
  },
  {
    module: "characters",
    title: "Characters",
    table: "characters",
    usedBy: "Characters page, figure form (character picker filtered by franchise)",
    endpoints: [
      { method: "GET", path: "/api/characters", purpose: "List all characters", built: true, returns: "Character[]" },
      { method: "GET", path: "/api/characters/:franchiseId", purpose: "Characters of one franchise", built: true, returns: "Character[]", errors: "404 franchise not found" },
      { method: "POST", path: "/api/characters", purpose: "Create a character", built: true, body: `{ "name": "Sanji", "franchise_id": 1 }`, returns: "201 Character", errors: "400, 409 franchise missing" },
      { method: "PATCH", path: "/api/characters/:id", purpose: "Rename a character", built: true, body: `{ "name"?: "…", "franchise_id"?: 2 }`, returns: "Character", errors: "404, 409 moving a character that has figures" },
      { method: "DELETE", path: "/api/characters/:id", purpose: "Delete a character", built: true, returns: "Character", errors: "404, 409 when figures use it" },
    ],
    rules: [
      "GET /api/characters/:id means \"by franchise\" today, while DELETE /api/characters/:id means \"by character\". Consider GET /api/franchises/:id/characters so :id always means the same thing.",
      "A character belongs to exactly one franchise. Figures depend on (character_id, franchise_id) matching.",
    ],
  },
  {
    module: "arcs",
    title: "Arcs",
    table: "arcs",
    usedBy: "Arcs page, figure form (only for franchises with uses_arcs)",
    endpoints: [
      { method: "GET", path: "/api/arcs?franchise_id=1", purpose: "Arcs, optionally for one franchise", built: true, returns: "Arc[]  ordered by sort_order, arc_name" },
      { method: "POST", path: "/api/arcs", purpose: "Create an arc", built: true, body: `{ "arc_name": "Egghead", "franchise_id": 1, "sort_order": 4 }`, returns: "201 Arc", errors: "400 franchise without arcs, 409 duplicate name in franchise" },
      { method: "PATCH", path: "/api/arcs/:id", purpose: "Rename or reorder", built: true, body: `{ "arc_name"?: "…", "sort_order"?: 2 }`, returns: "Arc", errors: "409 duplicate name" },
      { method: "DELETE", path: "/api/arcs/:id", purpose: "Delete an arc", built: true, returns: "Arc", errors: "409 when figures use it" },
    ],
    rules: [
      "UNIQUE (franchise_id, arc_name): same arc name allowed in different franchises only.",
      "The schema doesn't stop creating arcs for a franchise with uses_arcs = false. The UI blocks it; the service should too.",
      "Reordering changes sort_order of two arcs. Do both updates in one transaction.",
    ],
  },
  {
    module: "productLines",
    title: "Product lines",
    table: "product_lines",
    usedBy: "Product lines page, figure form, catalog filter",
    endpoints: [
      { method: "GET", path: "/api/product-lines", purpose: "List product lines", built: true, returns: "ProductLine[]  ordered by name" },
      { method: "POST", path: "/api/product-lines", purpose: "Create", built: true, body: `{ "name": "S.H.Figuarts" }`, returns: "201 ProductLine" },
      { method: "PATCH", path: "/api/product-lines/:id", purpose: "Rename", built: true, body: `{ "name": "…" }`, returns: "ProductLine" },
      { method: "DELETE", path: "/api/product-lines/:id", purpose: "Delete", built: true, returns: "ProductLine", errors: "409 when figures use it" },
    ],
    rules: ["Figures point here through product_line_id (constraint figures_product_lines_id_fkey)."],
  },
  {
    module: "figures",
    title: "Figures",
    table: "figures",
    usedBy: "Dashboard, Catalog, Figure page, Releases, Finances",
    endpoints: [
      {
        method: "GET",
        path: "/api/figures?q=&franchise_id=&character_id=&product_line_id=&arc_id=&commercial_status=&acquisition_status=&purchase_priority=&archived=false&sort=newest",
        purpose: "Catalog list with filters. sort = name | release | price | newest | priority",
        built: true,
        returns: "FigureSummary[]: figure columns + franchise_name, character_name, product_line_name, arc_name, primary_photo_url, accessory_count, total_spent, total_saved",
      },
      { method: "GET", path: "/api/figures/:id", purpose: "Figure page", built: true, returns: "FigureDetail: FigureSummary + photos[], accessories[], expenses[], savings[]", errors: "404" },
      {
        method: "POST",
        path: "/api/figures",
        purpose: "Create a figure",
        built: true,
        body: `{ "name": "…", "franchise_id": 1, "character_id": 1, "product_line_id": null, "arc_id": null,\n  "description": null, "commercial_status": "Anunciada", "acquisition_status": "Deseada",\n  "announcement_date": null, "release_year": 2027, "release_month": null,\n  "estimated_price": 320000, "purchase_priority": "Alta", "purchase_order": 3, "personal_notes": null }`,
        returns: "201 FigureSummary",
        errors: "400 checks/trigger, 409 character or arc from another franchise",
      },
      { method: "PATCH", path: "/api/figures/:id", purpose: "Edit any field (also used to reorder the wishlist)", built: true, body: "Partial of the POST body", returns: "FigureSummary", errors: "404, 400 checks/trigger, 409 character or arc from another franchise" },
      { method: "PATCH", path: "/api/figures/:id/archive", purpose: "Archive or restore", built: true, body: `{ "is_archived": true }`, returns: "FigureSummary", errors: "404" },
      { method: "DELETE", path: "/api/figures/:id", purpose: "Delete a figure with no history", built: true, returns: "Figure", errors: "404, 409 when photos, accessories or money records exist" },
    ],
    rules: [
      "character must belong to the figure's franchise (composite FK).",
      "arc is optional, must belong to the same franchise, and only if franchise.uses_arcs (trigger tg_protect_arc_usage).",
      "release_month requires release_year; year 1900–2100; month 1–12.",
      "estimated_price is whole COP (INTEGER), ≥ 0.",
      "Archived figures are hidden from lists unless archived=true is sent.",
    ],
  },
  {
    module: "photos",
    title: "Figure photos",
    table: "figure_photos",
    usedBy: "Figure page gallery, catalog card image",
    endpoints: [
      { method: "GET", path: "/api/figures/:figureId/photos", purpose: "Photos of a figure (primary first)", built: true, returns: "FigurePhoto[] (each with a url like /uploads/figures/1/x.webp)", errors: "404 figure not found" },
      { method: "POST", path: "/api/figures/:figureId/photos", purpose: "Upload one photo (multipart/form-data, field \"photo\")", built: true, body: "FormData { photo: File } (JPEG, PNG or WEBP, max 10 MB)", returns: "201 FigurePhoto (the figure's first photo becomes primary)", errors: "404 figure not found, 400 missing file / not a real image, 413 body over 10 MB" },
      { method: "PATCH", path: "/api/figure-photos/:photoId/primary", purpose: "Make it the catalog image (one transaction: unset old, set new)", built: true, returns: "FigurePhoto (200 also when it already was primary)", errors: "404 photo not found, 409 changed at the same time" },
      { method: "DELETE", path: "/api/figure-photos/:photoId", purpose: "Delete a photo (promotes another if it was primary, then removes the file)", built: true, returns: "FigurePhoto (the deleted one)", errors: "404 photo not found, 409 changed at the same time" },
    ],
    rules: [
      "At most one primary photo per figure (partial unique index). Unset the old one and set the new one in one transaction.",
      "The first photo of a figure becomes primary. Deleting the primary promotes another photo.",
      "Store files outside the DB (disk or object storage); keep only storage_key in the table. The API returns url.",
    ],
  },
  {
    module: "accessories",
    title: "Accessories",
    table: "figure_accessories",
    usedBy: "Accessories page, Figure page",
    endpoints: [
      { method: "GET", path: "/api/accessories?figure_id=&type=&status=", purpose: "List with filters", built: false, returns: "AccessoryRow[] (accessory + figure_name)" },
      { method: "POST", path: "/api/accessories", purpose: "Add an accessory to a figure", built: false, body: `{ "figure_id": 1, "name": "Effect set", "type": "Efectos", "status": "Deseado",\n  "price": 85000, "purchase_date": null, "store_url": null }`, returns: "201 Accessory", errors: "400 bad url/price/enum" },
      { method: "PATCH", path: "/api/accessories/:id", purpose: "Edit", built: false, body: "Partial of the POST body", returns: "Accessory" },
      { method: "DELETE", path: "/api/accessories/:id", purpose: "Delete", built: false, returns: "Accessory" },
    ],
    rules: [
      "store_url must match ^https?://.+ when present.",
      "In the SQL file a comma is missing after the status CHECK in figure_accessories; the CREATE TABLE fails until it's added.",
    ],
  },
  {
    module: "finances",
    title: "Finances (proposed tables)",
    table: "funding_sources, expenses, savings, settings",
    usedBy: "Finances page, Dashboard, Figure page (costs and savings)",
    endpoints: [
      { method: "GET", path: "/api/funding-sources", purpose: "Cash + bank accounts", built: false, returns: "FundingSource[]" },
      { method: "PATCH", path: "/api/funding-sources/:id", purpose: "Rename a source", built: false, body: `{ "name": "Savings account" }`, returns: "FundingSource" },
      { method: "GET", path: "/api/expenses?year=2026&figure_id=&source_id=", purpose: "Ledger", built: false, returns: "ExpenseRow[] (expense + figure_name, accessory_name, source_name)" },
      { method: "POST", path: "/api/expenses", purpose: "Log a payment", built: false, body: `{ "figure_id": 3, "accessory_id": null, "kind": "shipping", "amount": 45000,\n  "source_id": 2, "date": "2026-11-20", "note": null }`, returns: "201 Expense" },
      { method: "DELETE", path: "/api/expenses/:id", purpose: "Remove a payment", built: false, returns: "Expense" },
      { method: "GET", path: "/api/savings?figure_id=", purpose: "Savings entries", built: false, returns: "SavingsEntry[]" },
      { method: "POST", path: "/api/savings", purpose: "Put money aside (negative = withdraw)", built: false, body: `{ "figure_id": 4, "amount": 50000, "source_id": 1, "date": "2026-11-20", "note": null }`, returns: "201 SavingsEntry", errors: "400 withdrawing more than saved" },
      { method: "DELETE", path: "/api/savings/:id", purpose: "Remove an entry", built: false, returns: "SavingsEntry" },
      { method: "GET", path: "/api/settings", purpose: "Monthly budget", built: false, returns: `{ "monthly_budget": 350000 }` },
      { method: "PATCH", path: "/api/settings", purpose: "Change the budget", built: false, body: `{ "monthly_budget": 400000 }`, returns: "Settings" },
    ],
    rules: [
      "Every amount is whole COP (INTEGER or DECIMAL(9,0)), > 0 for expenses.",
      "Each figure keeps its own shipping cost: one expense row per figure, never a shared shipment.",
      "kind: purchase | shipping | fees | accessory | other. accessory_id only with kind = accessory, and the accessory must belong to the same figure.",
      "expenses.accessory_id → ON DELETE SET NULL keeps money history when an accessory is removed.",
    ],
  },
];
