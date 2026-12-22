import type { Accessory, AccessoryInput, AccessoryPhoto, AccessoryRow, AccessorySummary, ID } from "../types/domain";
import { ACCESSORY_STATUS, ACCESSORY_TYPE } from "../lib/enums";
import { resizeImage } from "../lib/image";
import { http, query } from "./http";
import { cleanText, clone, commit, conflict, db, isWholeNonNegative, latency, nextId, notFound, type Tables, Validator } from "./mock/db";
import { empty, notBuilt } from "./pending";
import { bySource } from "./source";

/* ================= Accessories ================= */

export interface AccessoryFilters {
  figure_id?: ID;
  type?: string;
  status?: string;
}

export interface AccessoriesApi {
  list(filters?: AccessoryFilters): Promise<AccessoryRow[]>;
  create(input: AccessoryInput): Promise<Accessory>;
  update(id: ID, patch: Partial<AccessoryInput>): Promise<Accessory>;
  remove(id: ID): Promise<Accessory>;
}

const live: AccessoriesApi = {
  list: (filters = {}) => http(`/api/accessories${query({ ...filters })}`),
  create: (input) => http("/api/accessories", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/accessories/${id}`, { method: "PATCH", body: patch }),
  remove: (id) => http(`/api/accessories/${id}`, { method: "DELETE" }),
};

/** What a LEFT JOIN on accessories_photos (is_primary) + COUNT(*) subquery returns for one accessory. */
export function summarizeAccessory(a: Accessory, t: Tables): AccessorySummary {
  const photos = t.accessories_photos.filter((p) => p.figure_accessory_id === a.id);
  return {
    ...a,
    primary_photo_url: photos.find((p) => p.is_primary)?.url ?? null,
    photo_count: photos.length,
  };
}

const URL_PATTERN = /^https?:\/\/.+/i; // same regex as CONSTRAINT store_url

function validate(input: AccessoryInput) {
  new Validator()
    .require("name", cleanText(input.name), "Accessory name cannot be empty")
    .check("name", (input.name ?? "").trim().length <= 200, "Accessory name can have at most 200 characters")
    .check("type", ACCESSORY_TYPE.some((o) => o.value === input.type), "Pick an accessory type")
    .check("status", ACCESSORY_STATUS.some((o) => o.value === input.status), "Pick a status")
    .check("price", isWholeNonNegative(input.price), "Price must be a whole number of pesos, 0 or more")
    .check("store_url", !input.store_url || URL_PATTERN.test(input.store_url), "Store link must start with http:// or https://")
    .done();
  if (!db().figures.some((f) => f.id === input.figure_id)) conflict("The figure does not exist.");
}

const mock: AccessoriesApi = {
  async list(filters = {}) {
    await latency();
    const t = db();
    const rows = t.figure_accessories
      .filter((a) => filters.figure_id === undefined || a.figure_id === filters.figure_id)
      .filter((a) => !filters.type || a.type === filters.type)
      .filter((a) => !filters.status || a.status === filters.status)
      .map((a) => ({
        ...summarizeAccessory(a, t),
        figure_name: t.figures.find((f) => f.id === a.figure_id)?.name ?? `Figure #${a.figure_id}`,
      }))
      .sort((a, b) => a.figure_name.localeCompare(b.figure_name) || a.name.localeCompare(b.name));
    return clone(rows);
  },

  async create(input) {
    await latency();
    const t = db();
    const clean = { ...input, name: input.name.trim(), store_url: cleanText(input.store_url) };
    validate(clean);
    const row: Accessory = { ...clean, id: nextId(t.figure_accessories) };
    t.figure_accessories.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const row = db().figure_accessories.find((a) => a.id === id) ?? notFound("The accessory does not exist");
    const merged = { ...row, ...patch };
    merged.name = merged.name.trim();
    merged.store_url = cleanText(merged.store_url);
    validate(merged);
    Object.assign(row, merged);
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.figure_accessories.find((a) => a.id === id) ?? notFound("The accessory does not exist");
    // Same as the backend: its photos go too (one transaction, photos first because the FK is RESTRICT)
    t.accessories_photos = t.accessories_photos.filter((p) => p.figure_accessory_id !== id);
    // Proposed: expenses.accessory_id uses ON DELETE SET NULL, so money history survives.
    for (const e of t.expenses) if (e.accessory_id === id) e.accessory_id = null;
    t.figure_accessories = t.figure_accessories.filter((a) => a.id !== id);
    commit();
    return clone(row);
  },
};

/** Live, but the backend has no accessory endpoints yet. */
const pending: AccessoriesApi = {
  list: empty([]),
  create: notBuilt("accessories"),
  update: notBuilt("accessories"),
  remove: notBuilt("accessories"),
};

export const accessoriesApi = bySource("accessories", live, mock, pending);

/* ================= Accessory photos ================= */

export interface AccessoryPhotosApi {
  /** Primary photo first, then oldest first. */
  list(accessoryId: ID): Promise<AccessoryPhoto[]>;
  /** The first photo of an accessory becomes its primary (cover) photo automatically. */
  upload(accessoryId: ID, file: File): Promise<AccessoryPhoto>;
  setPrimary(photoId: ID): Promise<AccessoryPhoto>;
  remove(photoId: ID): Promise<AccessoryPhoto>;
}

const photosLive: AccessoryPhotosApi = {
  list: (accessoryId) => http(`/api/accessories/${accessoryId}/photos`),
  upload: (accessoryId, file) => {
    const form = new FormData();
    form.append("photo", file);
    return http(`/api/accessories/${accessoryId}/photos`, { method: "POST", body: form });
  },
  setPrimary: (photoId) => http(`/api/accessory-photos/${photoId}/primary`, { method: "PATCH" }),
  remove: (photoId) => http(`/api/accessory-photos/${photoId}`, { method: "DELETE" }),
};

const photosMock: AccessoryPhotosApi = {
  async list(accessoryId) {
    await latency();
    const t = db();
    if (!t.figure_accessories.some((a) => a.id === accessoryId)) notFound("The accessory does not exist");
    const rows = t.accessories_photos
      .filter((p) => p.figure_accessory_id === accessoryId)
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.id - b.id);
    return clone(rows);
  },

  async upload(accessoryId, file) {
    const t = db();
    if (!t.figure_accessories.some((a) => a.id === accessoryId)) notFound("The accessory does not exist");
    const url = await resizeImage(file);
    await latency();
    const id = nextId(t.accessories_photos);
    const row: AccessoryPhoto = {
      id,
      figure_accessory_id: accessoryId,
      storage_key: `accessories/${accessoryId}/${id}.jpg`,
      is_primary: !t.accessories_photos.some((p) => p.figure_accessory_id === accessoryId && p.is_primary),
      url,
    };
    t.accessories_photos.push(row);
    try {
      commit();
    } catch (err) {
      t.accessories_photos.pop();
      throw err;
    }
    return clone(row);
  },

  async setPrimary(photoId) {
    await latency();
    const t = db();
    const photo = t.accessories_photos.find((p) => p.id === photoId) ?? notFound("The photo does not exist");
    // Same as figure photos: unset the old primary and set the new one in one transaction,
    // or the partial unique index idx_accessory_primary_photo rejects it.
    for (const p of t.accessories_photos) {
      if (p.figure_accessory_id === photo.figure_accessory_id) p.is_primary = p.id === photoId;
    }
    commit();
    return clone(photo);
  },

  async remove(photoId) {
    await latency();
    const t = db();
    const photo = t.accessories_photos.find((p) => p.id === photoId) ?? notFound("The photo does not exist");
    t.accessories_photos = t.accessories_photos.filter((p) => p.id !== photoId);
    if (photo.is_primary) {
      const next = t.accessories_photos.find((p) => p.figure_accessory_id === photo.figure_accessory_id);
      if (next) next.is_primary = true;
    }
    commit();
    return clone(photo);
  },
};

/** Live, but the backend has no accessory photo endpoints yet: no photos, uploads disabled. */
const photosPending: AccessoryPhotosApi = {
  list: empty([]),
  upload: notBuilt("accessoryPhotos"),
  setPrimary: notBuilt("accessoryPhotos"),
  remove: notBuilt("accessoryPhotos"),
};

export const accessoryPhotosApi = bySource("accessoryPhotos", photosLive, photosMock, photosPending);
