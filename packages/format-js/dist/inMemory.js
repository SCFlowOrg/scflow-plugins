import { modelError } from "@scfloworg/core";
export function cloneValue(value) {
    return JSON.parse(JSON.stringify(value));
}
/**
 * `rest`'s own area — this format's convention: `rest` is always
 * `"<area>/<localRest>"`. Returns the part before the *last* `/` (so the
 * path itself may contain `/`s), or `""` if `rest` has no `/` at all. A
 * pure string function, no I/O — used identically by every entry point.
 */
export function areaOf(rest) {
    const i = rest.lastIndexOf("/");
    return i === -1 ? "" : rest.slice(0, i);
}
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
export function createJsPersistenceInterfaceCore(name, diskFallback) {
    const datasets = new Map();
    function getState(rest) {
        const state = datasets.get(rest);
        if (!state)
            throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
        return state;
    }
    async function resolveState(rest) {
        const inMemory = datasets.get(rest);
        if (inMemory)
            return inMemory;
        return diskFallback ? diskFallback(rest) : null;
    }
    async function requireState(rest) {
        const state = await resolveState(rest);
        if (!state)
            throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
        return state;
    }
    function getStore(state, schema) {
        let store = state.stores.get(schema);
        if (!store) {
            store = new Map();
            state.stores.set(schema, store);
        }
        return store;
    }
    function builtinRestFor(rest) {
        return areaOf(rest);
    }
    return {
        name,
        areaOf,
        builtinRestFor,
        supportsTransactions: true,
        async datasetExists(rest) {
            return (await resolveState(rest)) !== null;
        },
        async createDataset(rest, dsName) {
            if (datasets.has(rest) || (diskFallback && (await diskFallback(rest)) !== null)) {
                throw modelError("dataset_already_exists", `a "${name}" dataset already exists at "${rest}"`);
            }
            const now = new Date().toISOString();
            const info = {
                name: dsName,
                model_major_version: 0,
                model_minor_version: 0,
                data_major_version: 0,
                data_minor_version: 0,
                created_at: now,
                updated_at: now,
            };
            datasets.set(rest, { info, stores: new Map(), idCounters: new Map() });
            return cloneValue(info);
        },
        async getDataset(rest) {
            return cloneValue((await requireState(rest)).info);
        },
        async updateDataset(rest, patch) {
            const state = getState(rest);
            Object.assign(state.info, patch);
            return cloneValue(state.info);
        },
        async deleteDataset(rest) {
            getState(rest); // throws dataset_not_found if missing
            datasets.delete(rest);
        },
        async getInstance(rest, schema, key) {
            const store = getStore(await requireState(rest), schema);
            const value = store.get(key);
            // The spec's Persistence Interface exception table names `key_not_found`
            // for getInstance too, but the TypeScript signature it defines right
            // above returns `TransientValue | null` — the more specific type wins
            // here, matching how filter.ts and command.ts use this call (a dangling
            // relation key should read as absent, not throw).
            return value === undefined ? null : cloneValue(value);
        },
        async listInstances(rest, schema) {
            const store = getStore(await requireState(rest), schema);
            return [...store.values()].map(cloneValue);
        },
        async putInstance(rest, schema, key, instance) {
            const store = getStore(getState(rest), schema);
            store.set(key, cloneValue(instance));
        },
        async deleteInstance(rest, schema, key) {
            const store = getStore(getState(rest), schema);
            if (!store.has(key)) {
                throw modelError("key_not_found", `no "${schema}" instance "${key}"`);
            }
            store.delete(key);
        },
        async nextId(rest, schema) {
            const state = getState(rest);
            const next = (state.idCounters.get(schema) ?? 0) + 1;
            state.idCounters.set(schema, next);
            return `${schema}_${next}`;
        },
    };
}
//# sourceMappingURL=inMemory.js.map