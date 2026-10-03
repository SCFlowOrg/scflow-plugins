import type { Key, PersistenceInterface, TransientValue } from "@scfloworg/core";
/**
 * The `js` persistent format's pure in-memory core: dataset storage, the
 * CRUD primitives, and the `areaOf`/`builtinRestFor` pair — no filesystem
 * access anywhere, no import of anything that touches one. `index.ts` (the
 * package's default, Node-capable entry) layers `areaYaml.ts`'s disk-backed
 * area built-in fallback on top of this via the `diskFallback` hook below;
 * `browser.ts` (bundler-safe, no `node:fs`/`js-yaml`) calls this with no
 * hook at all, so it and everything it imports — this module alone — never
 * reference either. See README.md's "Two entry points" and 10-CORE
 * `todo_item` T034.
 */
export interface DatasetRecord {
    name: string;
    model_major_version: number;
    model_minor_version: number;
    data_major_version: number;
    data_minor_version: number;
    created_at: string;
    updated_at: string;
    [key: string]: TransientValue;
}
export interface DatasetState {
    info: DatasetRecord;
    stores: Map<string, Map<Key, TransientValue>>;
    idCounters: Map<string, number>;
}
export declare function cloneValue<T extends TransientValue>(value: T): T;
/**
 * `rest`'s own area — this format's convention: `rest` is always
 * `"<area>/<localRest>"`. Returns the part before the *last* `/` (so the
 * path itself may contain `/`s), or `""` if `rest` has no `/` at all. A
 * pure string function, no I/O — used identically by every entry point.
 */
export declare function areaOf(rest: string): string;
/**
 * Builds a `js` `PersistenceInterface` around a purely in-memory dataset
 * registry (`Map` of `Map`, per README.md's "Storage shape"). Every read
 * (`getInstance`/`listInstances`/`getDataset`) and write
 * (`putInstance`/`updateDataset`/`createDataset`) deep-clones via
 * `cloneValue`, so callers can freely mutate what they get back and two
 * calls never hand out aliased objects. `nextId` returns `"<schema>_<n>"`,
 * an incrementing per-schema counter, unique and never reused after
 * deletion.
 *
 * `diskFallback`, when given, is consulted by every read primitive (via
 * `resolveState`) and by `createDataset`'s existence check, exactly when
 * `rest` isn't already in the in-memory registry — the one seam the area's
 * built-in YAML-file fallback (`areaYaml.ts`) plugs into from `index.ts`.
 * The write primitives (`createDataset` aside)
 * — `updateDataset`/`putInstance`/`deleteInstance`/`deleteDataset` — only
 * ever look at the in-memory registry, `diskFallback` or not: this is what
 * makes a rest resolved from disk naturally read-only, in both entry
 * points.
 *
 * `supportsTransactions: true` (document_part-definition-typescript_api_transactions.md,
 * 10-CORE `todo_item` T020) — safe here because every rest this format can
 * actually mutate lives purely in the in-memory `datasets` registry above:
 * nothing outside this process ever changes it between a delta being
 * captured and it being reverted/redone, unlike a format backed by files a
 * human or another tool can edit directly. A rest resolved only through
 * `diskFallback` is already read-only for every write primitive (`getState`
 * throws `dataset_not_found` for it) regardless of transactions, so this
 * flag changes nothing about that path.
 */
export declare function createJsPersistenceInterfaceCore(name: string, diskFallback?: (rest: string) => Promise<DatasetState | null>): PersistenceInterface;
