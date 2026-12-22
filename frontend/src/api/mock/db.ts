/**
 * Simulated backend storage: one array per table, saved in localStorage.
 * It answers with small delays and raises the same kinds of errors your
 * PostgreSQL constraints raise, so the UI behaves like it will with the real API.
 */

import type {
  Accessory,
  AccessoryPhoto,
  Arc,
  Character,
  Expense,
  Figure,
  FigureCharacterLink,
  FigurePhoto,
  Franchise,
  FundingSource,
  ProductLine,
  SavingsEntry,
} from "../../types/domain";
import { ApiError, type FieldIssue } from "../http";
import { forgetKey, readJson, writeJson } from "../../lib/storage";
import { createSeed } from "./seed";

export interface Settings {
  monthly_budget: number;
}

export interface Tables {
  franchises: Franchise[];
  characters: Character[];
  product_lines: ProductLine[];
  arcs: Arc[];
  figures: Figure[];
  figure_characters: FigureCharacterLink[];
  figure_photos: FigurePhoto[];
  figure_accessories: Accessory[];
  accessories_photos: AccessoryPhoto[];
  funding_sources: FundingSource[];
  expenses: Expense[];
  savings: SavingsEntry[];
  settings: Settings;
}

const KEY = "jv.mockdb.v1";
let cache: Tables | null = null;

export function db(): Tables {
  if (!cache) {
    cache = readJson<Tables | null>(KEY, null) ?? createSeed();
    // Simulated data saved before accessories_photos existed has no such table yet
    cache.accessories_photos ??= [];
    // ...and figures saved before acquisition_date existed have no such field
    for (const f of cache.figures) f.acquisition_date ??= null;
    // Data saved before figure_characters existed: same migration as the SQL one
    // (copy each figure's character_id into the new table, then drop the old field)
    if (!cache.figure_characters) {
      const old = cache.figures as (Figure & { character_id?: number })[];
      cache.figure_characters = old.flatMap((f) => (f.character_id ? [{ figure_id: f.id, character_id: f.character_id }] : []));
      for (const f of old) {
        delete f.character_id;
        f.item_type ??= "Figura";
      }
    }
  }
  return cache;
}

/** Persists the tables. Call after every write. */
export function commit(): void {
  if (!writeJson(KEY, cache)) {
    throw new ApiError(
      "The browser ran out of space for simulated data. Delete some photos or reset the simulated data in Backend Map.",
      507,
    );
  }
}

export function resetMockDb(): void {
  forgetKey(KEY);
  cache = null;
}

export function nextId(rows: { id: number }[]): number {
  return rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
}

/** Simulates network time so loading states are visible. */
export function latency(ms = 120 + Math.random() * 180): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

/* ---------- Error helpers matching the backend's status codes ---------- */

export function notFound(message: string): never {
  throw new ApiError(message, 404);
}

/** 409: unique or foreign-key violation (handleDatabaseError maps 23505/23503 to 409). */
export function conflict(message: string): never {
  throw new ApiError(message, 409);
}

/** 400: CHECK constraint or trigger (23514 / P0001). */
export function badRequest(message: string): never {
  throw new ApiError(message, 400);
}

/** Collects field problems and throws them like the Zod validator middleware. */
export class Validator {
  private issues: FieldIssue[] = [];

  require(field: string, value: unknown, message: string): this {
    if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
      this.issues.push({ field, message });
    }
    return this;
  }

  check(field: string, ok: boolean, message: string): this {
    if (!ok) this.issues.push({ field, message });
    return this;
  }

  done(): void {
    if (this.issues.length) throw new ApiError("Invalid data", 400, this.issues);
  }
}

export function isWholeNonNegative(value: number | null | undefined): boolean {
  return value === null || value === undefined || (Number.isInteger(value) && value >= 0);
}

export function cleanText(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}
