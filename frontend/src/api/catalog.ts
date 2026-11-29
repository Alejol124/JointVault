/** Arcs and product lines: small reference tables used by the figure form and filters. */

import type { Arc, ArcInput, ID, ProductLine, ProductLineInput } from "../types/domain";
import { http, query } from "./http";
import { badRequest, cleanText, clone, commit, conflict, db, latency, nextId, notFound, Validator } from "./mock/db";
import { bySource } from "./source";

/* ================= Arcs ================= */

export interface ArcsApi {
  /** Ordered by sort_order, then name. */
  list(franchiseId?: ID): Promise<Arc[]>;
  create(input: ArcInput): Promise<Arc>;
  update(id: ID, patch: Partial<ArcInput>): Promise<Arc>;
  remove(id: ID): Promise<Arc>;
}

const arcsLive: ArcsApi = {
  list: (franchiseId) => http(`/api/arcs${query({ franchise_id: franchiseId })}`),
  create: (input) => http("/api/arcs", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/arcs/${id}`, { method: "PATCH", body: patch }),
  remove: (id) => http(`/api/arcs/${id}`, { method: "DELETE" }),
};

function sortArcs(arcs: Arc[]): Arc[] {
  return [...arcs].sort(
    (a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.arc_name.localeCompare(b.arc_name),
  );
}

function assertUniqueArc(franchiseId: ID, name: string, exceptId?: ID) {
  const clash = db().arcs.some(
    (a) => a.franchise_id === franchiseId && a.id !== exceptId && a.arc_name.toLowerCase() === name.toLowerCase(),
  );
  // Mirrors UNIQUE (franchise_id, arc_name)
  if (clash) conflict(`The arc "${name}" already exists in this franchise.`);
}

const arcsMock: ArcsApi = {
  async list(franchiseId) {
    await latency();
    const rows = db().arcs.filter((a) => franchiseId === undefined || a.franchise_id === franchiseId);
    return clone(sortArcs(rows));
  },

  async create(input) {
    await latency();
    const t = db();
    new Validator()
      .require("arc_name", cleanText(input.arc_name), "Arc name cannot be empty")
      .check("arc_name", (input.arc_name ?? "").trim().length <= 60, "Arc name can have at most 60 characters")
      .done();
    const franchise = t.franchises.find((f) => f.id === input.franchise_id) ?? conflict("The franchise does not exist");
    // Recommended rule (not enforced by the SQL schema yet): only arc-enabled franchises get arcs
    if (!franchise.uses_arcs) badRequest(`${franchise.name} doesn't use arcs. Turn arcs on for it first.`);
    const name = input.arc_name.trim();
    assertUniqueArc(input.franchise_id, name);
    const sameFranchise = t.arcs.filter((a) => a.franchise_id === input.franchise_id);
    const row: Arc = {
      id: nextId(t.arcs),
      arc_name: name,
      franchise_id: input.franchise_id,
      sort_order: input.sort_order ?? sameFranchise.reduce((m, a) => Math.max(m, a.sort_order ?? 0), 0) + 1,
    };
    t.arcs.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const t = db();
    const row = t.arcs.find((a) => a.id === id) ?? notFound("The arc does not exist");
    if (patch.arc_name !== undefined) {
      new Validator().require("arc_name", cleanText(patch.arc_name), "Arc name cannot be empty").done();
      assertUniqueArc(row.franchise_id, patch.arc_name.trim(), id);
      row.arc_name = patch.arc_name.trim();
    }
    if (patch.sort_order !== undefined) row.sort_order = patch.sort_order;
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.arcs.find((a) => a.id === id) ?? notFound("The arc does not exist");
    if (t.figures.some((f) => f.arc_id === id)) {
      conflict("Cannot delete this arc because figures are assigned to it.");
    }
    t.arcs = t.arcs.filter((a) => a.id !== id);
    commit();
    return clone(row);
  },
};

export const arcsApi = bySource("arcs", arcsLive, arcsMock);

/* ================= Product lines ================= */

export interface ProductLinesApi {
  list(): Promise<ProductLine[]>;
  create(input: ProductLineInput): Promise<ProductLine>;
  update(id: ID, patch: Partial<ProductLineInput>): Promise<ProductLine>;
  remove(id: ID): Promise<ProductLine>;
}

const linesLive: ProductLinesApi = {
  list: () => http("/api/product-lines"),
  create: (input) => http("/api/product-lines", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/product-lines/${id}`, { method: "PATCH", body: patch }),
  remove: (id) => http(`/api/product-lines/${id}`, { method: "DELETE" }),
};

const linesMock: ProductLinesApi = {
  async list() {
    await latency();
    return clone([...db().product_lines].sort((a, b) => a.name.localeCompare(b.name)));
  },

  async create(input) {
    await latency();
    new Validator()
      .require("name", cleanText(input.name), "Product line name cannot be empty")
      .check("name", (input.name ?? "").trim().length <= 90, "Product line name can have at most 90 characters")
      .done();
    const row: ProductLine = { id: nextId(db().product_lines), name: input.name.trim() };
    db().product_lines.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const row = db().product_lines.find((p) => p.id === id) ?? notFound("The product line does not exist");
    if (patch.name !== undefined) {
      new Validator().require("name", cleanText(patch.name), "Product line name cannot be empty").done();
      row.name = patch.name.trim();
    }
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.product_lines.find((p) => p.id === id) ?? notFound("The product line does not exist");
    if (t.figures.some((f) => f.product_line_id === id)) {
      conflict("Cannot delete this product line because figures still use it.");
    }
    t.product_lines = t.product_lines.filter((p) => p.id !== id);
    commit();
    return clone(row);
  },
};

export const productLinesApi = bySource("productLines", linesLive, linesMock);
