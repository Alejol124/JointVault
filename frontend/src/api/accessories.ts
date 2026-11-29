import type { AccessoryInput, AccessoryRow, ID, Accessory } from "../types/domain";
import { ACCESSORY_STATUS, ACCESSORY_TYPE } from "../lib/enums";
import { http, query } from "./http";
import { cleanText, clone, commit, conflict, db, isWholeNonNegative, latency, nextId, notFound, Validator } from "./mock/db";
import { empty, notBuilt } from "./pending";
import { bySource } from "./source";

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
      .map((a) => ({ ...a, figure_name: t.figures.find((f) => f.id === a.figure_id)?.name ?? `Figure #${a.figure_id}` }))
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
