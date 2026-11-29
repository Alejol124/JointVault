/**
 * Helpers for modules that are set to Live but have no endpoints yet.
 * Reads answer empty; writes fail with a clear message instead of a 404.
 */

import { ApiError } from "./http";
import { moduleLabel, type ModuleKey } from "./source";

export function empty<T>(value: T): () => Promise<T> {
  return () => Promise.resolve(value);
}

export function notBuilt(module: ModuleKey): () => Promise<never> {
  return () =>
    Promise.reject(
      new ApiError(
        `${moduleLabel(module)} isn't built in your backend yet, so this can't be saved. Build its endpoints, or switch it to simulated data in Backend Map.`,
        501,
      ),
    );
}
