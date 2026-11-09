import type { Key, PersistenceInterface, TransientValue } from "@scfloworg/core";
/**
 * The `js` format's in-memory core: dataset storage, the persistence
 * primitives. Internal to the package, not a public entry point.
 *
 * This module imports nothing that touches the filesystem, so the browser
 * entry point can load it alone.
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
/** One dataset's storage: its own properties and one `Map` per schema. */
export interface DatasetState {
    info: DatasetRecord;
    stores: Map<string, Map<Key, TransientValue>>;
}
/** Deep copy through a JSON round-trip, so no two callers share an object. */
export declare function cloneValue<T extends TransientValue>(value: T): T;
/**
 * Builds a `js` `PersistenceInterface` over an in-memory dataset registry.
 *
 * Every read and write deep-copies through `cloneValue`, so callers may
 * mutate what they receive and two calls never return aliased objects.
 * It generates no id: the engine supplies every key. `lock` serializes the
 * callers of one `rest` in arrival order.
 * `getInstance` returns `null` for a missing key, while `deleteInstance`
 * throws `key_not_found`.
 *
 * `supportsTransactions` is `true`: only this process mutates an in-memory
 * dataset, so a captured delta can always be reverted or redone.
 *
 * @param name - the format prefix the interface answers to.
 * @throws `dataset_already_exists` from `createDataset` when `rest` resolves
 * to a dataset; `dataset_not_found` from any other dataset-level call on a
 * `rest` that does not.
 */
export declare function createJsPersistenceInterfaceCore(name: string): PersistenceInterface;
//# sourceMappingURL=inMemory.d.ts.map