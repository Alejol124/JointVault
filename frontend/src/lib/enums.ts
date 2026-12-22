/**
 * Enum values exactly as the database CHECK constraints store them (Spanish),
 * paired with the English label the UI shows.
 *
 * The UI only ever displays `label`; requests always send `value`.
 * If you later switch the database to English codes, this is the only file to change.
 */

export type Tone = "yellow" | "red" | "cyan" | "green" | "violet" | "muted";

export interface EnumOption<V extends string> {
  value: V;
  label: string;
  tone: Tone;
  hint?: string;
}

export const COMMERCIAL_STATUS = [
  { value: "Anunciada", label: "Announced", tone: "violet", hint: "Revealed by the maker, no pre-orders yet" },
  { value: "Preventa disponible", label: "Pre-order open", tone: "cyan", hint: "Stores are taking pre-orders" },
  { value: "Próximo lanzamiento", label: "Releasing soon", tone: "yellow", hint: "Shipping date is close" },
  { value: "Disponible", label: "Available", tone: "green", hint: "On shelves now" },
  { value: "Agotada", label: "Sold out", tone: "red", hint: "Hard to find at retail price" },
  { value: "Descontinuada", label: "Discontinued", tone: "muted", hint: "No longer produced" },
] as const satisfies readonly EnumOption<string>[];

export const ACQUISITION_STATUS = [
  { value: "Deseada", label: "Wanted", tone: "violet", hint: "On your wishlist" },
  { value: "Reservada", label: "Pre-ordered", tone: "cyan", hint: "Reserved or pre-ordered" },
  { value: "Comprada", label: "Paid", tone: "yellow", hint: "Paid, not shipped yet" },
  { value: "En tránsito", label: "In transit", tone: "yellow", hint: "On its way to you" },
  { value: "En colección", label: "In collection", tone: "green", hint: "On your shelf" },
] as const satisfies readonly EnumOption<string>[];

export const PRIORITY = [
  { value: "Urgente", label: "Urgent", tone: "red" },
  { value: "Alta", label: "High", tone: "yellow" },
  { value: "Media", label: "Medium", tone: "cyan" },
  { value: "Baja", label: "Low", tone: "muted" },
] as const satisfies readonly EnumOption<string>[];

export const ACCESSORY_TYPE = [
  { value: "Figura adicional", label: "Extra figure", tone: "violet" },
  { value: "Rostro", label: "Face", tone: "cyan" },
  { value: "Manos", label: "Hands", tone: "cyan" },
  { value: "Armas", label: "Weapon", tone: "red" },
  { value: "Efectos", label: "Effect parts", tone: "yellow" },
  { value: "Vestimenta", label: "Clothing", tone: "violet" },
  { value: "Base", label: "Stand", tone: "muted" },
  { value: "Escenario", label: "Diorama", tone: "green" },
  { value: "Piezas", label: "Spare parts", tone: "muted" },
  { value: "Otros", label: "Other", tone: "muted" },
] as const satisfies readonly EnumOption<string>[];

export const ACCESSORY_STATUS = [
  { value: "Deseado", label: "Wanted", tone: "violet" },
  { value: "Reservado", label: "Pre-ordered", tone: "cyan" },
  { value: "Comprado", label: "Paid", tone: "yellow" },
  { value: "En tránsito", label: "In transit", tone: "yellow" },
  { value: "Recibido", label: "Received", tone: "green" },
  { value: "En uso", label: "On display", tone: "green" },
  { value: "Almacenado", label: "Stored", tone: "muted" },
] as const satisfies readonly EnumOption<string>[];

/** PROPOSED (no table yet): what an expense paid for. */
export const EXPENSE_KIND = [
  { value: "purchase", label: "Figure price", tone: "yellow" },
  { value: "shipping", label: "Shipping", tone: "cyan" },
  { value: "fees", label: "Taxes & fees", tone: "red" },
  { value: "accessory", label: "Accessory", tone: "violet" },
  { value: "other", label: "Other", tone: "muted" },
] as const satisfies readonly EnumOption<string>[];

/** What a catalog item is. A figure has one character; an accessory pack one or more. */
export const ITEM_TYPE = [
  { value: "Figura", label: "Figure", tone: "muted" },
  { value: "Set de accesorios", label: "Accessory pack", tone: "violet", hint: "Option parts for one or more characters" },
] as const satisfies readonly EnumOption<string>[];

export type ItemType = (typeof ITEM_TYPE)[number]["value"];
export type CommercialStatus = (typeof COMMERCIAL_STATUS)[number]["value"];
export type AcquisitionStatus = (typeof ACQUISITION_STATUS)[number]["value"];
export type Priority = (typeof PRIORITY)[number]["value"];
export type AccessoryType = (typeof ACCESSORY_TYPE)[number]["value"];
export type AccessoryStatus = (typeof ACCESSORY_STATUS)[number]["value"];
export type ExpenseKind = (typeof EXPENSE_KIND)[number]["value"];

/** Acquisition states that mean "the figure is already yours or paid for". */
export const OWNED_STATES: readonly AcquisitionStatus[] = ["Comprada", "En tránsito", "En colección"];
/** Commercial states that mean "not on shelves yet". */
export const UPCOMING_STATES: readonly CommercialStatus[] = ["Anunciada", "Preventa disponible", "Próximo lanzamiento"];

export function findOption<V extends string>(
  options: readonly EnumOption<V>[],
  value: V | null | undefined,
): EnumOption<V> | undefined {
  return options.find((o) => o.value === value);
}

export function labelOf<V extends string>(options: readonly EnumOption<V>[], value: V | null | undefined): string {
  return findOption(options, value)?.label ?? "—";
}

export const PRIORITY_RANK: Record<Priority, number> = { Urgente: 0, Alta: 1, Media: 2, Baja: 3 };
