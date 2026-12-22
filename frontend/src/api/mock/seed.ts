/**
 * Example data for the simulated backend. None of it is your real collection:
 * it exists so every screen has something to show before the API is ready.
 * Reset it anytime from Backend Map.
 */

import type { Figure } from "../../types/domain";
import type { Tables } from "./db";
import { samplePhotos } from "./samplePhotos";

type FigureSeed = Omit<Figure, "id" | "item_type" | "description" | "announcement_date" | "acquisition_date" | "personal_notes" | "is_archived"> &
  Partial<Pick<Figure, "item_type" | "description" | "announcement_date" | "acquisition_date" | "personal_notes" | "is_archived">> &
  // Seed-only shorthand: a figure lists one character_id, an accessory pack several character_ids.
  // createSeed turns them into rows of figure_characters.
  ({ character_id: number } | { character_ids: number[] });

/** Day each owned sample figure was paid for: the same day as its "purchase" expense below. */
const PAID_ON: Record<number, string> = {
  1: "2026-01-14",
  2: "2026-02-20",
  5: "2026-03-08",
  13: "2026-04-11",
  10: "2026-05-03",
  12: "2026-06-21",
  6: "2026-10-29",
  11: "2026-11-12",
};

const figures: FigureSeed[] = [
  {
    name: "Monkey D. Luffy -Raid on Onigashima-", franchise_id: 1, character_id: 1, product_line_id: 1, arc_id: 3,
    commercial_status: "Disponible", acquisition_status: "En colección", announcement_date: "2023-03-10",
    release_year: 2023, release_month: 10, estimated_price: 289000, purchase_priority: null, purchase_order: null,
    description: "Luffy in his Wano kimono with interchangeable Gear effect parts.",
    personal_notes: "Best pose so far: Red Hawk with the flame effect.",
  },
  {
    name: "Roronoa Zoro -Raid on Onigashima-", franchise_id: 1, character_id: 2, product_line_id: 1, arc_id: 3,
    commercial_status: "Agotada", acquisition_status: "En colección", release_year: 2023, release_month: 12,
    estimated_price: 295000, purchase_priority: null, purchase_order: null,
    description: "Three-sword style with Enma, Wado Ichimonji and Sandai Kitetsu.",
  },
  {
    name: "Monkey D. Luffy -Gear 5-", franchise_id: 1, character_id: 1, product_line_id: 1, arc_id: 4,
    commercial_status: "Preventa disponible", acquisition_status: "Reservada", announcement_date: "2026-07-25",
    release_year: 2027, release_month: 2, estimated_price: 340000, purchase_priority: "Alta", purchase_order: 2,
    personal_notes: "Paid the pre-order deposit. Remaining balance due on release.",
  },
  {
    name: "Sanji -Raid on Onigashima-", franchise_id: 1, character_id: 3, product_line_id: 1, arc_id: 3,
    commercial_status: "Próximo lanzamiento", acquisition_status: "Deseada", release_year: 2026, release_month: 12,
    estimated_price: 299000, purchase_priority: "Urgente", purchase_order: 1,
    personal_notes: "Completes the Wano trio on the shelf.",
  },
  {
    name: "Son Goku -A Saiyan Raised on Earth-", franchise_id: 2, character_id: 5, product_line_id: 1, arc_id: 5,
    commercial_status: "Disponible", acquisition_status: "En colección", release_year: 2021, release_month: 6,
    estimated_price: 230000, purchase_priority: null, purchase_order: null,
  },
  {
    name: "Vegeta -24000 Power Level-", franchise_id: 2, character_id: 6, product_line_id: 1, arc_id: 5,
    commercial_status: "Disponible", acquisition_status: "En tránsito", release_year: 2022, release_month: 3,
    estimated_price: 245000, purchase_priority: null, purchase_order: null,
    personal_notes: "Tracking number arrived Nov 5.",
  },
  {
    name: "Piccolo -Proud Namekian-", franchise_id: 2, character_id: 7, product_line_id: 1, arc_id: 6,
    commercial_status: "Disponible", acquisition_status: "Deseada", release_year: 2022, release_month: 9,
    estimated_price: 260000, purchase_priority: "Baja", purchase_order: 5,
  },
  {
    name: "Gon Freecss", franchise_id: 3, character_id: 8, product_line_id: 3, arc_id: null,
    commercial_status: "Anunciada", acquisition_status: "Deseada", announcement_date: "2026-10-02",
    release_year: 2027, release_month: null, estimated_price: null, purchase_priority: "Media", purchase_order: 4,
    personal_notes: "No price yet. Watch for pre-order date.",
  },
  {
    name: "Killua Zoldyck", franchise_id: 3, character_id: 9, product_line_id: 3, arc_id: null,
    commercial_status: "Anunciada", acquisition_status: "Deseada", announcement_date: "2026-10-02",
    release_year: 2027, release_month: 6, estimated_price: 270000, purchase_priority: "Alta", purchase_order: 3,
  },
  {
    name: "Satoru Gojo", franchise_id: 4, character_id: 10, product_line_id: 1, arc_id: null,
    commercial_status: "Disponible", acquisition_status: "En colección", release_year: 2024, release_month: 4,
    estimated_price: 275000, purchase_priority: null, purchase_order: null,
  },
  {
    name: "Yuji Itadori", franchise_id: 4, character_id: 11, product_line_id: 2, arc_id: null,
    commercial_status: "Descontinuada", acquisition_status: "Comprada", release_year: 2023, release_month: 8,
    estimated_price: 260000, purchase_priority: null, purchase_order: null,
    personal_notes: "Bought second-hand. Seller ships next week.",
  },
  {
    name: "Denji", franchise_id: 5, character_id: 12, product_line_id: 2, arc_id: null,
    commercial_status: "Disponible", acquisition_status: "En colección", release_year: 2024, release_month: 1,
    estimated_price: 310000, purchase_priority: null, purchase_order: null,
  },
  {
    name: "Tanjiro Kamado -Mugen Train-", franchise_id: 6, character_id: 13, product_line_id: 1, arc_id: 8,
    commercial_status: "Disponible", acquisition_status: "En colección", release_year: 2021, release_month: 11,
    estimated_price: 250000, purchase_priority: null, purchase_order: null, is_archived: true,
    personal_notes: "Sold to a friend in August 2026. Archived to keep the money history.",
  },
  {
    name: "Kyojuro Rengoku", franchise_id: 6, character_id: 14, product_line_id: 1, arc_id: 8,
    commercial_status: "Preventa disponible", acquisition_status: "Deseada", release_year: 2027, release_month: 4,
    estimated_price: 320000, purchase_priority: "Media", purchase_order: 6,
  },
  // Accessory packs: one catalog item for several characters
  {
    name: "Straw Hat Pirates option parts set", item_type: "Set de accesorios", franchise_id: 1, character_ids: [1, 2, 3, 4],
    product_line_id: 1, arc_id: 3, commercial_status: "Disponible", acquisition_status: "Deseada", release_year: 2024, release_month: 5,
    estimated_price: 180000, purchase_priority: "Media", purchase_order: 7,
  },
  {
    name: "Gon & Killua option parts set", item_type: "Set de accesorios", franchise_id: 3, character_ids: [8, 9],
    product_line_id: 3, arc_id: null, commercial_status: "Anunciada", acquisition_status: "Deseada", announcement_date: "2026-10-02",
    release_year: null, release_month: null, estimated_price: 95000, purchase_priority: "Baja", purchase_order: null,
  },
];

/** Characters of each seed item, by its position + 1 (= its id). */
function seedCharacterIds(f: FigureSeed): number[] {
  return "character_ids" in f ? f.character_ids : [f.character_id];
}

export function createSeed(): Tables {
  return {
    franchises: [
      { id: 1, name: "One Piece", uses_arcs: true },
      { id: 2, name: "Dragon Ball", uses_arcs: true },
      { id: 3, name: "Hunter x Hunter", uses_arcs: false },
      { id: 4, name: "Jujutsu Kaisen", uses_arcs: false },
      { id: 5, name: "Chainsaw Man", uses_arcs: false },
      { id: 6, name: "Demon Slayer", uses_arcs: true },
    ],
    characters: [
      { id: 1, name: "Monkey D. Luffy", franchise_id: 1 },
      { id: 2, name: "Roronoa Zoro", franchise_id: 1 },
      { id: 3, name: "Sanji", franchise_id: 1 },
      { id: 4, name: "Nami", franchise_id: 1 },
      { id: 5, name: "Son Goku", franchise_id: 2 },
      { id: 6, name: "Vegeta", franchise_id: 2 },
      { id: 7, name: "Piccolo", franchise_id: 2 },
      { id: 8, name: "Gon Freecss", franchise_id: 3 },
      { id: 9, name: "Killua Zoldyck", franchise_id: 3 },
      { id: 10, name: "Satoru Gojo", franchise_id: 4 },
      { id: 11, name: "Yuji Itadori", franchise_id: 4 },
      { id: 12, name: "Denji", franchise_id: 5 },
      { id: 13, name: "Tanjiro Kamado", franchise_id: 6 },
      { id: 14, name: "Kyojuro Rengoku", franchise_id: 6 },
    ],
    product_lines: [
      { id: 1, name: "S.H.Figuarts" },
      { id: 2, name: "Revoltech Amazing Yamaguchi" },
      { id: 3, name: "figma" },
      { id: 4, name: "Figuarts mini" },
    ],
    arcs: [
      { id: 1, arc_name: "Romance Dawn", sort_order: 1, franchise_id: 1 },
      { id: 2, arc_name: "Marineford", sort_order: 2, franchise_id: 1 },
      { id: 3, arc_name: "Wano Country", sort_order: 3, franchise_id: 1 },
      { id: 4, arc_name: "Egghead", sort_order: 4, franchise_id: 1 },
      { id: 5, arc_name: "Saiyan Saga", sort_order: 1, franchise_id: 2 },
      { id: 6, arc_name: "Frieza Saga", sort_order: 2, franchise_id: 2 },
      { id: 7, arc_name: "Cell Saga", sort_order: 3, franchise_id: 2 },
      { id: 8, arc_name: "Mugen Train", sort_order: 1, franchise_id: 6 },
      { id: 9, arc_name: "Entertainment District", sort_order: 2, franchise_id: 6 },
    ],
    figures: figures.map((seed, i) => {
      const { character_id: _one, character_ids: _many, ...f } = seed as FigureSeed & { character_id?: number; character_ids?: number[] };
      return {
        item_type: "Figura" as const,
        description: null,
        announcement_date: null,
        acquisition_date: PAID_ON[i + 1] ?? null,
        personal_notes: null,
        is_archived: false,
        ...f,
        id: i + 1,
      };
    }),
    figure_characters: figures.flatMap((f, i) => seedCharacterIds(f).map((character_id) => ({ figure_id: i + 1, character_id }))),
    figure_photos: samplePhotos(figures.map((_, i) => i + 1)),
    figure_accessories: [
      { id: 1, figure_id: 1, name: "Gomu Gomu effect set", type: "Efectos", purchase_date: "2026-01-28", price: 85000, status: "En uso", store_url: null },
      { id: 2, figure_id: 1, name: "Clear action stand", type: "Base", purchase_date: "2026-02-02", price: 38000, status: "En uso", store_url: null },
      { id: 3, figure_id: 2, name: "Flying slash effect parts", type: "Efectos", purchase_date: null, price: 120000, status: "Deseado", store_url: null },
      { id: 4, figure_id: 10, name: "Infinity effect parts", type: "Efectos", purchase_date: "2026-09-10", price: 95000, status: "Reservado", store_url: null },
      { id: 5, figure_id: 5, name: "Flying Nimbus diorama", type: "Escenario", purchase_date: "2026-07-15", price: 110000, status: "Recibido", store_url: null },
      { id: 6, figure_id: 12, name: "Pochita", type: "Figura adicional", purchase_date: null, price: null, status: "En uso", store_url: null },
      { id: 7, figure_id: 12, name: "Alternate grin face", type: "Rostro", purchase_date: null, price: null, status: "Almacenado", store_url: null },
    ],
    accessories_photos: [],
    funding_sources: [
      { id: 1, name: "Cash", kind: "cash" },
      { id: 2, name: "Bank account 1", kind: "bank" },
      { id: 3, name: "Bank account 2", kind: "bank" },
    ],
    expenses: [
      { figure_id: 1, accessory_id: null, kind: "purchase", amount: 289000, source_id: 2, date: "2026-01-14", note: null },
      { figure_id: 1, accessory_id: null, kind: "shipping", amount: 45000, source_id: 2, date: "2026-01-14", note: "Courier from Bogotá" },
      { figure_id: 1, accessory_id: null, kind: "fees", amount: 32000, source_id: 2, date: "2026-01-20", note: "Import taxes" },
      { figure_id: 1, accessory_id: 1, kind: "accessory", amount: 85000, source_id: 1, date: "2026-01-28", note: null },
      { figure_id: 1, accessory_id: 2, kind: "accessory", amount: 38000, source_id: 1, date: "2026-02-02", note: null },
      { figure_id: 2, accessory_id: null, kind: "purchase", amount: 310000, source_id: 3, date: "2026-02-20", note: "Above retail, it was sold out" },
      { figure_id: 2, accessory_id: null, kind: "shipping", amount: 45000, source_id: 3, date: "2026-02-20", note: null },
      { figure_id: 5, accessory_id: null, kind: "purchase", amount: 230000, source_id: 1, date: "2026-03-08", note: null },
      { figure_id: 5, accessory_id: null, kind: "shipping", amount: 20000, source_id: 1, date: "2026-03-08", note: null },
      { figure_id: 13, accessory_id: null, kind: "purchase", amount: 250000, source_id: 1, date: "2026-04-11", note: null },
      { figure_id: 13, accessory_id: null, kind: "shipping", amount: 30000, source_id: 1, date: "2026-04-11", note: null },
      { figure_id: 10, accessory_id: null, kind: "purchase", amount: 275000, source_id: 2, date: "2026-05-03", note: null },
      { figure_id: 10, accessory_id: null, kind: "shipping", amount: 38000, source_id: 2, date: "2026-05-03", note: null },
      { figure_id: 12, accessory_id: null, kind: "purchase", amount: 310000, source_id: 3, date: "2026-06-21", note: null },
      { figure_id: 12, accessory_id: null, kind: "shipping", amount: 40000, source_id: 3, date: "2026-06-21", note: null },
      { figure_id: 12, accessory_id: null, kind: "fees", amount: 28000, source_id: 3, date: "2026-06-25", note: "Import taxes" },
      { figure_id: 5, accessory_id: 5, kind: "accessory", amount: 110000, source_id: 2, date: "2026-07-15", note: null },
      { figure_id: 3, accessory_id: null, kind: "purchase", amount: 100000, source_id: 2, date: "2026-08-01", note: "Pre-order deposit" },
      { figure_id: 10, accessory_id: 4, kind: "accessory", amount: 30000, source_id: 1, date: "2026-09-10", note: "Pre-order deposit" },
      { figure_id: 6, accessory_id: null, kind: "purchase", amount: 245000, source_id: 2, date: "2026-10-29", note: null },
      { figure_id: 6, accessory_id: null, kind: "shipping", amount: 52000, source_id: 2, date: "2026-11-05", note: null },
      { figure_id: 11, accessory_id: null, kind: "purchase", amount: 260000, source_id: 3, date: "2026-11-12", note: "Second-hand" },
    ].map((e, i) => ({ ...e, id: i + 1 }) as Tables["expenses"][number]),
    savings: [
      { figure_id: 4, amount: 120000, source_id: 1, date: "2026-09-30", note: null },
      { figure_id: 4, amount: 80000, source_id: 2, date: "2026-10-30", note: null },
      { figure_id: 4, amount: 50000, source_id: 1, date: "2026-11-15", note: null },
      { figure_id: 3, amount: 120000, source_id: 2, date: "2026-10-15", note: "For the remaining balance" },
      { figure_id: 9, amount: 60000, source_id: 1, date: "2026-11-02", note: null },
      { figure_id: 7, amount: 40000, source_id: 1, date: "2026-08-20", note: null },
    ].map((s, i) => ({ ...s, id: i + 1 })),
    settings: { monthly_budget: 350000 },
  };
}
