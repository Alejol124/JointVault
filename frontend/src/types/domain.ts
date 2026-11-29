/**
 * Domain types. Each interface mirrors one PostgreSQL table from
 * docs/V1/JointVault_QueryInicial.sql (same column names, snake_case),
 * so the JSON your backend returns can be used without renaming fields.
 *
 * Types marked "PROPOSED" do not exist in the database yet. They are the
 * shape the UI needs; treat them as a draft for your future tables.
 */

import type {
  AccessoryStatus,
  AccessoryType,
  AcquisitionStatus,
  CommercialStatus,
  ExpenseKind,
  Priority,
} from "../lib/enums";

export type ID = number;

/* ---------- Existing tables ---------- */

export interface Franchise {
  id: ID;
  name: string;
  uses_arcs: boolean;
}

export interface Character {
  id: ID;
  name: string;
  franchise_id: ID;
}

export interface ProductLine {
  id: ID;
  name: string;
}

export interface Arc {
  id: ID;
  arc_name: string;
  sort_order: number | null;
  franchise_id: ID;
}

export interface Figure {
  id: ID;
  name: string;
  franchise_id: ID;
  character_id: ID;
  product_line_id: ID | null;
  arc_id: ID | null;
  description: string | null;
  commercial_status: CommercialStatus;
  acquisition_status: AcquisitionStatus;
  /** ISO date, YYYY-MM-DD */
  announcement_date: string | null;
  release_year: number | null;
  release_month: number | null;
  /** Whole COP, no decimals (DECIMAL(7,0)) */
  estimated_price: number | null;
  purchase_priority: Priority | null;
  purchase_order: number | null;
  personal_notes: string | null;
  is_archived: boolean;
}

export interface FigurePhoto {
  id: ID;
  figure_id: ID;
  storage_key: string;
  is_primary: boolean;
  created_at: string;
  /** Resolved URL the browser can display. Derived from storage_key by the API. */
  url: string;
}

export interface Accessory {
  id: ID;
  figure_id: ID;
  name: string;
  type: AccessoryType;
  purchase_date: string | null;
  price: number | null;
  status: AccessoryStatus;
  store_url: string | null;
}

/* ---------- PROPOSED tables (finances) ---------- */

/** PROPOSED: where the money came from. Seeded with Cash + two bank accounts. */
export interface FundingSource {
  id: ID;
  name: string;
  kind: "cash" | "bank";
}

/** PROPOSED: one money movement spent on a figure (or one of its accessories). */
export interface Expense {
  id: ID;
  figure_id: ID;
  accessory_id: ID | null;
  kind: ExpenseKind;
  amount: number;
  source_id: ID;
  date: string;
  note: string | null;
}

/** PROPOSED: money set aside for a future figure. Negative amount = withdrawal. */
export interface SavingsEntry {
  id: ID;
  figure_id: ID;
  amount: number;
  source_id: ID;
  date: string;
  note: string | null;
}

/* ---------- Read models (what list/detail endpoints return, built with JOINs) ---------- */

export interface FigureSummary extends Figure {
  franchise_name: string;
  character_name: string;
  product_line_name: string | null;
  arc_name: string | null;
  primary_photo_url: string | null;
  accessory_count: number;
  total_spent: number;
  total_saved: number;
}

export interface FigureDetail extends FigureSummary {
  photos: FigurePhoto[];
  accessories: Accessory[];
  expenses: Expense[];
  savings: SavingsEntry[];
}

export interface AccessoryRow extends Accessory {
  figure_name: string;
}

export interface ExpenseRow extends Expense {
  figure_name: string;
  accessory_name: string | null;
  source_name: string;
}

/* ---------- Inputs (request bodies) ---------- */

export type FranchiseInput = Omit<Franchise, "id">;
export type CharacterInput = Omit<Character, "id">;
export type ProductLineInput = Omit<ProductLine, "id">;
export type ArcInput = Omit<Arc, "id">;
export type FigureInput = Omit<Figure, "id" | "is_archived">;
export type AccessoryInput = Omit<Accessory, "id">;
export type ExpenseInput = Omit<Expense, "id">;
export type SavingsInput = Omit<SavingsEntry, "id">;

export interface FigureFilters {
  q?: string;
  franchise_id?: ID;
  character_id?: ID;
  product_line_id?: ID;
  arc_id?: ID;
  commercial_status?: CommercialStatus;
  acquisition_status?: AcquisitionStatus;
  purchase_priority?: Priority;
  archived?: boolean;
  sort?: "name" | "release" | "price" | "newest" | "priority";
}
