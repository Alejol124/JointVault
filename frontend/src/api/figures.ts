import type {
  Figure,
  FigureDetail,
  FigureFilters,
  FigureInput,
  FigurePhoto,
  FigureSummary,
  ID,
} from "../types/domain";
import { PRIORITY_RANK } from "../lib/enums";
import { resizeImage } from "../lib/image";
import { http, query } from "./http";
import {
  badRequest,
  cleanText,
  clone,
  commit,
  conflict,
  db,
  isWholeNonNegative,
  latency,
  nextId,
  notFound,
  type Tables,
  Validator,
} from "./mock/db";
import { empty, notBuilt } from "./pending";
import { bySource } from "./source";

/* ================= Figures ================= */

export interface FiguresApi {
  list(filters?: FigureFilters): Promise<FigureSummary[]>;
  get(id: ID): Promise<FigureDetail>;
  create(input: FigureInput): Promise<Figure>;
  update(id: ID, patch: Partial<FigureInput>): Promise<Figure>;
  setArchived(id: ID, archived: boolean): Promise<Figure>;
  remove(id: ID): Promise<Figure>;
}

const live: FiguresApi = {
  list: (filters = {}) => http(`/api/figures${query({ ...filters })}`),
  get: (id) => http(`/api/figures/${id}`),
  create: (input) => http("/api/figures", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/figures/${id}`, { method: "PATCH", body: patch }),
  setArchived: (id, archived) => http(`/api/figures/${id}/archive`, { method: "PATCH", body: { is_archived: archived } }),
  remove: (id) => http(`/api/figures/${id}`, { method: "DELETE" }),
};

/** What a SQL query with LEFT JOINs + SUM() subqueries would return for one figure. */
export function summarize(f: Figure, t: Tables): FigureSummary {
  const primary = t.figure_photos.find((p) => p.figure_id === f.id && p.is_primary);
  return {
    ...f,
    franchise_name: t.franchises.find((x) => x.id === f.franchise_id)?.name ?? `Franchise #${f.franchise_id}`,
    character_name: t.characters.find((x) => x.id === f.character_id)?.name ?? `Character #${f.character_id}`,
    product_line_name: t.product_lines.find((x) => x.id === f.product_line_id)?.name ?? null,
    arc_name: t.arcs.find((x) => x.id === f.arc_id)?.arc_name ?? null,
    primary_photo_url: primary?.url ?? null,
    accessory_count: t.figure_accessories.filter((a) => a.figure_id === f.id).length,
    total_spent: t.expenses.filter((e) => e.figure_id === f.id).reduce((s, e) => s + e.amount, 0),
    total_saved: t.savings.filter((s) => s.figure_id === f.id).reduce((s, e) => s + e.amount, 0),
  };
}

function releaseKey(f: Figure): number {
  return f.release_year ? f.release_year * 100 + (f.release_month ?? 13) : 999999;
}

/** Validates a full figure row the same way the CHECK constraints, FKs and triggers do. */
function validateFigure(input: FigureInput, t: Tables) {
  new Validator()
    .require("name", cleanText(input.name), "Figure name cannot be empty")
    .require("franchise_id", input.franchise_id, "Pick a franchise")
    .require("character_id", input.character_id, "Pick a character")
    .require("commercial_status", input.commercial_status, "Pick a commercial status")
    .require("acquisition_status", input.acquisition_status, "Pick an acquisition status")
    .check("release_year", input.release_year === null || (input.release_year >= 1900 && input.release_year <= 2100), "Release year must be between 1900 and 2100")
    .check("release_month", input.release_month === null || (input.release_month >= 1 && input.release_month <= 12), "Release month must be between 1 and 12")
    .check("release_month", input.release_month === null || input.release_year !== null, "Set a release year before the month")
    .check("estimated_price", isWholeNonNegative(input.estimated_price), "Price must be a whole number of pesos, 0 or more")
    .check("estimated_price", input.estimated_price === null || input.estimated_price <= 9_999_999, "Price can't exceed $9.999.999 (DECIMAL(7,0))")
    .done();

  const franchise = t.franchises.find((f) => f.id === input.franchise_id) ?? conflict("The franchise does not exist.");
  const character = t.characters.find((c) => c.id === input.character_id) ?? conflict("The character does not exist.");
  // Composite FK (character_id, franchise_id) -> characters (id, franchise_id)
  if (character.franchise_id !== franchise.id) {
    conflict(`${character.name} does not belong to ${franchise.name}.`);
  }
  if (input.product_line_id !== null && !t.product_lines.some((p) => p.id === input.product_line_id)) {
    conflict("The product line does not exist.");
  }
  if (input.arc_id !== null) {
    // Trigger tg_protect_arc_usage
    if (!franchise.uses_arcs) badRequest(`Integrity error: Franchise ${franchise.id} is not allowed to use arcs.`);
    const arc = t.arcs.find((a) => a.id === input.arc_id) ?? conflict("The arc does not exist.");
    // Composite FK (arc_id, franchise_id) -> arcs (id, franchise_id)
    if (arc.franchise_id !== franchise.id) conflict(`The arc ${arc.arc_name} belongs to another franchise.`);
  }
}

function normalize(input: FigureInput): FigureInput {
  return {
    ...input,
    name: input.name.trim(),
    description: cleanText(input.description),
    personal_notes: cleanText(input.personal_notes),
  };
}

const mock: FiguresApi = {
  async list(filters = {}) {
    await latency();
    const t = db();
    const q = filters.q?.trim().toLowerCase();
    let rows = t.figures
      .filter((f) => (filters.archived ? f.is_archived : !f.is_archived))
      .filter((f) => filters.franchise_id === undefined || f.franchise_id === filters.franchise_id)
      .filter((f) => filters.character_id === undefined || f.character_id === filters.character_id)
      .filter((f) => filters.product_line_id === undefined || f.product_line_id === filters.product_line_id)
      .filter((f) => filters.arc_id === undefined || f.arc_id === filters.arc_id)
      .filter((f) => !filters.commercial_status || f.commercial_status === filters.commercial_status)
      .filter((f) => !filters.acquisition_status || f.acquisition_status === filters.acquisition_status)
      .filter((f) => !filters.purchase_priority || f.purchase_priority === filters.purchase_priority)
      .map((f) => summarize(f, t));

    if (q) {
      rows = rows.filter((f) =>
        [f.name, f.character_name, f.franchise_name, f.product_line_name ?? "", f.arc_name ?? ""].some((s) =>
          s.toLowerCase().includes(q),
        ),
      );
    }

    const sorters: Record<NonNullable<FigureFilters["sort"]>, (a: FigureSummary, b: FigureSummary) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      release: (a, b) => releaseKey(a) - releaseKey(b),
      price: (a, b) => (b.estimated_price ?? -1) - (a.estimated_price ?? -1),
      newest: (a, b) => b.id - a.id,
      priority: (a, b) =>
        (a.purchase_order ?? 999) - (b.purchase_order ?? 999) ||
        (a.purchase_priority ? PRIORITY_RANK[a.purchase_priority] : 9) - (b.purchase_priority ? PRIORITY_RANK[b.purchase_priority] : 9),
    };
    rows.sort(sorters[filters.sort ?? "newest"]);
    return clone(rows);
  },

  async get(id) {
    await latency();
    const t = db();
    const f = t.figures.find((x) => x.id === id) ?? notFound("The figure does not exist");
    const detail: FigureDetail = {
      ...summarize(f, t),
      photos: t.figure_photos
        .filter((p) => p.figure_id === id)
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.id - b.id),
      accessories: t.figure_accessories.filter((a) => a.figure_id === id),
      expenses: t.expenses.filter((e) => e.figure_id === id).sort((a, b) => b.date.localeCompare(a.date)),
      savings: t.savings.filter((s) => s.figure_id === id).sort((a, b) => b.date.localeCompare(a.date)),
    };
    return clone(detail);
  },

  async create(input) {
    await latency();
    const t = db();
    const clean = normalize(input);
    validateFigure(clean, t);
    const row: Figure = { ...clean, id: nextId(t.figures), is_archived: false };
    t.figures.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const t = db();
    const row = t.figures.find((f) => f.id === id) ?? notFound("The figure does not exist");
    const { id: _id, is_archived: _archived, ...current } = row;
    const merged = normalize({ ...current, ...patch });
    validateFigure(merged, t);
    Object.assign(row, merged);
    commit();
    return clone(row);
  },

  async setArchived(id, archived) {
    await latency();
    const row = db().figures.find((f) => f.id === id) ?? notFound("The figure does not exist");
    row.is_archived = archived;
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.figures.find((f) => f.id === id) ?? notFound("The figure does not exist");
    const hasChildren =
      t.figure_photos.some((p) => p.figure_id === id) ||
      t.figure_accessories.some((a) => a.figure_id === id) ||
      t.expenses.some((e) => e.figure_id === id) ||
      t.savings.some((s) => s.figure_id === id);
    // ON DELETE RESTRICT on photos, accessories and money records
    if (hasChildren) {
      conflict("Cannot delete this figure because it still has photos, accessories or money records. Archive it instead.");
    }
    t.figures = t.figures.filter((f) => f.id !== id);
    commit();
    return clone(row);
  },
};

export const figuresApi = bySource("figures", live, mock);

/* ================= Figure photos ================= */

/** Same rules as the backend (MAX_PHOTO_SIZE, ALLOWED_PHOTO_TYPES), checked first so a bad file fails instantly. */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Why this file can't be uploaded, or null when it looks fine. */
export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return `${file.name}: only JPEG, PNG and WEBP images are allowed`;
  if (file.size > PHOTO_MAX_BYTES) return `${file.name}: photo must be smaller than 10 MB`;
  return null;
}

export interface PhotosApi {
  list(figureId: ID): Promise<FigurePhoto[]>;
  /** The first photo of a figure becomes its primary photo automatically. */
  upload(figureId: ID, file: File): Promise<FigurePhoto>;
  setPrimary(photoId: ID): Promise<FigurePhoto>;
  remove(photoId: ID): Promise<FigurePhoto>;
}

const photosLive: PhotosApi = {
  list: (figureId) => http(`/api/figures/${figureId}/photos`),
  upload: (figureId, file) => {
    const form = new FormData();
    form.append("photo", file);
    return http(`/api/figures/${figureId}/photos`, { method: "POST", body: form });
  },
  setPrimary: (photoId) => http(`/api/figure-photos/${photoId}/primary`, { method: "PATCH" }),
  remove: (photoId) => http(`/api/figure-photos/${photoId}`, { method: "DELETE" }),
};

const photosMock: PhotosApi = {
  async list(figureId) {
    await latency();
    return clone(db().figure_photos.filter((p) => p.figure_id === figureId));
  },

  async upload(figureId, file) {
    const t = db();
    if (!t.figures.some((f) => f.id === figureId)) notFound("The figure does not exist");
    const url = await resizeImage(file);
    await latency();
    const id = nextId(t.figure_photos);
    const row: FigurePhoto = {
      id,
      figure_id: figureId,
      storage_key: `figures/${figureId}/${id}.jpg`,
      is_primary: !t.figure_photos.some((p) => p.figure_id === figureId && p.is_primary),
      created_at: new Date().toISOString(),
      url,
    };
    t.figure_photos.push(row);
    try {
      commit();
    } catch (err) {
      t.figure_photos.pop();
      throw err;
    }
    return clone(row);
  },

  async setPrimary(photoId) {
    await latency();
    const t = db();
    const photo = t.figure_photos.find((p) => p.id === photoId) ?? notFound("The photo does not exist");
    // In SQL do both updates in one transaction, or the partial unique index
    // idx_figure_primary_photo rejects the second primary photo.
    for (const p of t.figure_photos) {
      if (p.figure_id === photo.figure_id) p.is_primary = p.id === photoId;
    }
    commit();
    return clone(photo);
  },

  async remove(photoId) {
    await latency();
    const t = db();
    const photo = t.figure_photos.find((p) => p.id === photoId) ?? notFound("The photo does not exist");
    t.figure_photos = t.figure_photos.filter((p) => p.id !== photoId);
    if (photo.is_primary) {
      const next = t.figure_photos.find((p) => p.figure_id === photo.figure_id);
      if (next) next.is_primary = true;
    }
    commit();
    return clone(photo);
  },
};

/** Live, but the backend has no photo endpoints yet: no photos, uploads disabled. */
const photosPending: PhotosApi = {
  list: empty([]),
  upload: notBuilt("photos"),
  setPrimary: notBuilt("photos"),
  remove: notBuilt("photos"),
};

export const photosApi = bySource("photos", photosLive, photosMock, photosPending);
