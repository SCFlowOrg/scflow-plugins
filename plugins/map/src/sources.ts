/**
 * Resolve the data selectors of a map config against the declaring plugin's
 * bindings: `{ "ref": "name" }` / `{ "ref": "plugin:name" }` (a `values`
 * binding), `{ "from": "slice", "path": "a.b" }`, or a literal array.
 */
import type { ManifestBindings, PlacementContext } from "@app/kernel/plugin-api";

export interface Source {
  get(): unknown;
  subscribe(listener: () => void): () => void;
}

const NONE: Source = { get: () => undefined, subscribe: () => () => {} };

function pick(value: unknown, path: string): unknown {
  return path.split(".").filter(Boolean).reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], value);
}

export function resolveSource(selector: unknown, bindings: ManifestBindings | undefined, context: PlacementContext): Source {
  if (Array.isArray(selector)) return { get: () => selector, subscribe: () => () => {} };
  if (!selector || typeof selector !== "object") return NONE;
  const s = selector as { ref?: string; from?: string; path?: string };
  if (typeof s.ref === "string") {
    const name = s.ref.includes(":") ? s.ref.slice(s.ref.indexOf(":") + 1) : s.ref;
    const src = bindings?.values?.[name] ?? bindings?.values?.[s.ref];
    if (!src) return NONE;
    return { get: () => src.get(context), subscribe: (l) => src.subscribe(l) };
  }
  if (s.from === "slice" && bindings?.slice) {
    const slice = bindings.slice;
    return { get: () => pick(slice.get(), s.path ?? ""), subscribe: (l) => slice.subscribe(l) };
  }
  return NONE;
}
