/**
 * Thin fetch wrapper for the real backend.
 *
 * It understands the error shapes your Hono app already returns:
 *   - AppError / global handler:  { ok: false, error: "message" }
 *   - Zod validator middleware:   { ok: false, error: "Invalid data", detalles: [{ field, message }] }
 */

export interface FieldIssue {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly issues: FieldIssue[];

  constructor(message: string, status: number, issues: FieldIssue[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }

  /** True when the request never reached the backend (server down, proxy error). */
  get isNetwork(): boolean {
    return this.status === 0;
  }

  /** Field -> message map, handy for showing errors under form inputs. */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.issues.map((i) => [i.field, i.message]));
  }
}

const BASE = import.meta.env.VITE_API_BASE ?? "";

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
}

export async function http<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body } = options;
  const isForm = body instanceof FormData;
  const init: RequestInit = { method, headers: { Accept: "application/json" } };
  if (body !== undefined) {
    init.body = isForm ? body : JSON.stringify(body);
    if (!isForm) init.headers = { ...init.headers, "Content-Type": "application/json" };
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw unreachable();
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // The Vite proxy answers 500/502/504 with a non-JSON body when the backend is off.
    if (response.status >= 500) throw unreachable();
    throw new ApiError(`The server sent a response that isn't JSON (${response.status}).`, response.status);
  }

  if (!response.ok) {
    const err = (payload ?? {}) as { error?: string; detalles?: FieldIssue[] };
    // app.notFound() answers "Not Found" for routes that don't exist yet
    if (response.status === 404 && err.error === "Not Found") {
      throw new ApiError(`The backend has no ${method} ${path.split("?")[0]} route yet. Build it, or switch this module to simulated data in Backend Map.`, 404);
    }
    throw new ApiError(err.error ?? `Request failed with status ${response.status}.`, response.status, err.detalles ?? []);
  }
  return payload as T;
}

/**
 * Text for a toast. A validation error says "Invalid data" on its own, which
 * tells the user nothing, so the field messages ("Photo must be smaller than 10 MB") win.
 */
export function errorText(err: unknown): string {
  if (err instanceof ApiError && err.issues.length) {
    return [...new Set(err.issues.map((i) => i.message))].join(" · ");
  }
  return err instanceof Error ? err.message : String(err);
}

function unreachable(): ApiError {
  return new ApiError(
    "Can't reach the backend. Start it with `pnpm dev` inside backend/, or switch this module to simulated data in Backend Map.",
    0,
  );
}

export function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}
