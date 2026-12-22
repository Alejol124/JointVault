/**
 * Chooses, per module, whether calls go to the real backend ("live")
 * or to the simulated backend that runs in the browser ("mock").
 *
 * Same idea as dependency inversion in your backend: pages depend on an
 * interface (e.g. FranchisesApi) and don't know which implementation answers.
 *
 * A module that is "live" but not built yet (built: false) answers with empty
 * data instead of calling routes that don't exist. Flip `built` to true when
 * you finish its endpoints and the same pages start using them.
 */

import { readJson, writeJson } from "../lib/storage";

export type DataSource = "live" | "mock";

export const MODULES = [
  { key: "franchises", label: "Franchises", built: true },
  { key: "characters", label: "Characters", built: true },
  { key: "arcs", label: "Arcs", built: true },
  { key: "productLines", label: "Product lines", built: true },
  { key: "figures", label: "Figures", built: true },
  { key: "photos", label: "Figure photos", built: true },
  { key: "accessories", label: "Accessories", built: true },
  { key: "accessoryPhotos", label: "Accessory photos", built: true },
  { key: "finances", label: "Finances", built: false },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

// v2: everything starts on your real backend (v1 started on simulated data)
const KEY = "jv.sources.v2";

export function getSource(module: ModuleKey): DataSource {
  return readJson<Partial<Record<ModuleKey, DataSource>>>(KEY, {})[module] ?? "live";
}

export function setSource(module: ModuleKey, source: DataSource): void {
  const current = readJson<Partial<Record<ModuleKey, DataSource>>>(KEY, {});
  writeJson(KEY, { ...current, [module]: source });
}

export function isBuilt(module: ModuleKey): boolean {
  return MODULES.find((m) => m.key === module)?.built ?? false;
}

export function moduleLabel(module: ModuleKey): string {
  return MODULES.find((m) => m.key === module)?.label ?? module;
}

/** True when the module is set to Live but its endpoints don't exist yet, so it answers empty. */
export function isPending(module: ModuleKey): boolean {
  return getSource(module) === "live" && !isBuilt(module);
}

/**
 * True when one operation of a module would hit a route that doesn't exist yet:
 * the whole module is pending, or the module is built except for this operation.
 * Simulated data supports everything, so it's never pending there.
 */
export function isOpPending(module: ModuleKey, op: string): boolean {
  if (getSource(module) === "mock") return false;
  if (!isBuilt(module)) return true;
  const entry = MODULES.find((m) => m.key === module) as { pendingOps?: readonly string[] } | undefined;
  return entry?.pendingOps?.includes(op) ?? false;
}

export function liveModuleCount(): number {
  return MODULES.filter((m) => getSource(m.key) === "live").length;
}

/**
 * Returns an object that forwards every method call to the live, pending or
 * mock implementation, deciding at call time. Switching a source therefore
 * takes effect on the next request, without rebuilding anything.
 */
export function bySource<T extends object>(module: ModuleKey, live: T, mock: T, pending?: T): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const impl = getSource(module) === "mock" ? mock : isBuilt(module) || !pending ? live : pending;
      return Reflect.get(impl, prop);
    },
  });
}
