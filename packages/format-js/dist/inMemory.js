import { modelError } from "@scfloworg/core";
/** Deep copy through a JSON round-trip, so no two callers share an object. */
export function cloneValue(value) {
    return JSON.parse(JSON.stringify(value));
}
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
export function createJsPersistenceInterfaceCore(name) {
    const datasets = new Map();
    // The tail of each rest's lock chain: a caller waits for the tail it found,
    // then becomes the new tail. Removed once the last holder releases.
    const lockTails = new Map();
    function getState(rest) {
        const state = datasets.get(rest);
        if (!state)
            throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
        return state;
    }
    async function resolveState(rest) {
        return datasets.get(rest) ?? null;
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
    return {
        name,
        supportsTransactions: true,
        async datasetExists(rest) {
            return (await resolveState(rest)) !== null;
        },
        async createDataset(rest, dsName) {
            if (datasets.has(rest)) {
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
            datasets.set(rest, { info, stores: new Map() });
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
            // `key_not_found` is not thrown by getInstance: the `PersistenceInterface`
            // signature returns `TransientValue | null`, so a missing key reads as null;
            // the more specific type wins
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
        // One process holds every dataset of this format, so a promise queue per
        // `rest` is the whole mechanism. `release` is idempotent, so a caller that
        // releases twice cannot free the next holder's lock.
        async lock(rest) {
            const prior = lockTails.get(rest) ?? Promise.resolve();
            let open;
            const gate = new Promise((resolve) => {
                open = resolve;
            });
            const tail = prior.then(() => gate);
            lockTails.set(rest, tail);
            await prior;
            let released = false;
            return async () => {
                if (released)
                    return;
                released = true;
                if (lockTails.get(rest) === tail)
                    lockTails.delete(rest);
                open();
            };
        },
    };
}
//# sourceMappingURL=inMemory.js.map