import type { Key, PersistenceInterface, TransientValue } from "@scfloworg/core";
/**
 * The `js` format's in-memory core: dataset storage, the persistence
 * primitives and the `areaOf`/`builtinRestFor` pair. Internal to the package,
 * not a public entry point.
 *
 * This module imports nothing that touches the filesystem, so the browser
 * entry point can load it alone. The Node entry point adds the area's YAML
 * fallback through the `diskFallback` hook of `createJsPersistenceInterfaceCore`.
 */
/** A dataset's own properties: name, the four version numbers and the two timestamps. */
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
/** One dataset's storage: its own properties, one `Map` per schema, and the id counter of each schema. */
export interface DatasetState {
    info: DatasetRecord;
    stores: Map<string, Map<Key, TransientValue>>;
    idCounters: Map<string, number>;
}
/** Deep copy through a JSON round-trip, so no two callers share an object. */
export declare function cloneValue<T extends TransientValue>(value: T): T;
/**
 * The area of `rest`: the part before its last `/`, or `""` when `rest` has
 * no `/`. `rest` is `"<area>/<localRest>"`, and the area may itself contain
 * `/`. A pure string function with no I/O, identical on every entry point.
 */
export declare function areaOf(rest: string): string;
/**
 * Builds a `js` `PersistenceInterface` over an in-memory dataset registry.
 *
 * Every read and write deep-copies through `cloneValue`, so callers may
 * mutate what they receive and two calls never return aliased objects.
 * `nextId` returns `"<schema>_<n>"` from a per-schema counter and never
 * reuses an id. `lock` serializes the callers of one `rest` in arrival order.
 * `getInstance` returns `null` for a missing key, while `deleteInstance`
 * throws `key_not_found`.
 *
 * `diskFallback`, when given, supplies the dataset of a `rest` that has no
 * in-memory dataset. The read primitives and the existence check of
 * `createDataset` consult it; `updateDataset`, `putInstance`,
 * `deleteInstance`, `deleteDataset` and `nextId` do not, so a dataset
 * resolved only through the fallback is read-only and those calls throw
 * `dataset_not_found` for it.
 *
 * `supportsTransactions` is `true`: only this process mutates an in-memory
 * dataset, so a captured delta can always be reverted or redone.
 *
 * @param name - the format prefix the interface answers to.
 * @param diskFallback - resolves a `rest` to a read-only dataset, or `null`
 * when nothing is there.
 * @throws `dataset_already_exists` from `createDataset` when `rest` resolves
 * to a dataset; `dataset_not_found` from any other dataset-level call on a
 * `rest` that does not.
 */
export declare function createJsPersistenceInterfaceCore(name: string, diskFallback?: (rest: string) => Promise<DatasetState | null>): PersistenceInterface;
