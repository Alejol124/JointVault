const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Groups thousands with dots, Colombian style: 1289000 -> "1.289.000".
 * Done by hand because Intl's "es-CO" leaves 4-digit numbers ungrouped ("5000").
 */
export function groupDots(value: number | string): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Whole Colombian pesos, e.g. 289000 -> "$289.000". */
export function cop(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const sign = amount < 0 ? "-" : "";
  return `${sign}$${groupDots(Math.abs(Math.round(amount)))}`;
}

/** Short COP for chart axes, decimal comma: 1250000 -> "$1,25M", 289000 -> "$289K". */
export function copShort(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const value = (amount / 1_000_000).toFixed(2).replace(/\.?0+$/, "").replace(".", ",");
    return `$${value}M`;
  }
  if (abs >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${amount}`;
}

export function monthShort(month: number): string {
  return MONTHS_SHORT[month - 1] ?? "?";
}

export function monthLong(month: number): string {
  return MONTHS_LONG[month - 1] ?? "?";
}

/** release_year + release_month -> "Mar 2027", "2027" or "TBA". */
export function releaseLabel(year: number | null, month: number | null): string {
  if (!year) return "TBA";
  return month ? `${monthShort(month)} ${year}` : `${year}`;
}

/** "2026-11-20" -> "Nov 20, 2026" (no timezone shifting). */
export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${monthShort(m)} ${d}, ${y}`;
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Character names of a catalog item for one line of text:
 * "Gon Freecss", "Gon Freecss & Killua Zoldyck", "Monkey D. Luffy, Roronoa Zoro +5".
 */
export function characterNames(characters: readonly { name: string }[], max = 2): string {
  if (characters.length === 0) return "No character";
  if (characters.length === 2) return `${characters[0]!.name} & ${characters[1]!.name}`;
  const shown = characters.slice(0, max).map((c) => c.name).join(", ");
  return characters.length > max ? `${shown} +${characters.length - max}` : shown;
}

export function initials(text: string): string {
  const words = text.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  const first = words[0];
  const last = words[words.length - 1];
  if (!first) return "?";
  if (words.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return (first[0]! + last[0]!).toUpperCase();
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
