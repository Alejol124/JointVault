import type { Franchise, FranchiseInput, ID } from "../types/domain";
import { http } from "./http";
import { badRequest, cleanText, clone, commit, conflict, db, latency, nextId, notFound, Validator } from "./mock/db";
import { bySource } from "./source";

export interface FranchisesApi {
  list(): Promise<Franchise[]>;
  get(id: ID): Promise<Franchise>;
  create(input: FranchiseInput): Promise<Franchise>;
  update(id: ID, patch: Partial<FranchiseInput>): Promise<Franchise>;
  remove(id: ID): Promise<Franchise>;
}

/* Live: GET, GET/:id, POST and DELETE already exist in backend/src/modules/franchises. PATCH is planned. */
const live: FranchisesApi = {
  list: () => http("/api/franchises"),
  get: (id) => http(`/api/franchises/${id}`),
  create: (input) => http("/api/franchises", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/franchises/${id}`, { method: "PATCH", body: patch }),
  remove: (id) => http(`/api/franchises/${id}`, { method: "DELETE" }),
};

const mock: FranchisesApi = {
  async list() {
    await latency();
    return clone([...db().franchises].sort((a, b) => a.id - b.id));
  },

  async get(id) {
    await latency();
    const found = db().franchises.find((f) => f.id === id);
    return found ? clone(found) : notFound("The franchise does not exist");
  },

  async create(input) {
    await latency();
    new Validator().require("name", cleanText(input.name), "Franchise name cannot be empty").done();
    const row: Franchise = { id: nextId(db().franchises), name: input.name.trim(), uses_arcs: input.uses_arcs };
    db().franchises.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const t = db();
    const row = t.franchises.find((f) => f.id === id) ?? notFound("The franchise does not exist");
    if (patch.name !== undefined) {
      new Validator().require("name", cleanText(patch.name), "Franchise name cannot be empty").done();
    }
    // Mirrors trigger tg_prevent_disabling_arcs
    if (row.uses_arcs && patch.uses_arcs === false && t.figures.some((f) => f.franchise_id === id && f.arc_id !== null)) {
      badRequest(`Cannot disable arcs: Franchise ${id} has figures with active arcs assigned.`);
    }
    if (patch.name !== undefined) row.name = patch.name.trim();
    if (patch.uses_arcs !== undefined) row.uses_arcs = patch.uses_arcs;
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.franchises.find((f) => f.id === id) ?? notFound("The franchise does not exist");
    // Mirrors ON DELETE RESTRICT on characters, arcs and figures
    const used =
      t.characters.some((c) => c.franchise_id === id) ||
      t.arcs.some((a) => a.franchise_id === id) ||
      t.figures.some((f) => f.franchise_id === id);
    if (used) conflict("Cannot delete this franchise because it still has characters, arcs, or figures associated with it.");
    t.franchises = t.franchises.filter((f) => f.id !== id);
    commit();
    return clone(row);
  },
};

export const franchisesApi = bySource("franchises", live, mock);
