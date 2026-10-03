import { readFile } from "node:fs/promises";
import { load as loadYaml } from "js-yaml";
/**
 * Node-only disk-backed fallback for the `js` format's area built-in
 * dataset (document_part-definition-persistence_interface.md's "Area and
 * built-in dataset"). Isolated in its own module — the only place in this
 * package that imports `node:fs/promises`/`js-yaml` — so `browser.ts` can
 * import `inMemory.ts` alone and stay free of both; `index.ts` (the
 * package's default, Node-capable entry) wires `resolveAreaYamlState` in as
 * `createJsPersistenceInterfaceCore`'s `diskFallback` hook.
 */
function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
 * Reads and parses the YAML file at `path` as an area's built-in dataset.
 * Never throws — a missing file, unreadable YAML, or a shape that isn't at
 * least `dumpDataset`-like (a `dataset.name` string plus `schemas`/
 * `scalar_types` objects) all resolve to `null`, so every caller treats them
 * identically to "no dataset here". Read fresh on every call — nothing here
 * is cached, so an edit to the file on disk is visible on the very next call
 * that touches this rest.
 */
export async function readAreaYaml(path) {
    let text;
    try {
        text = await readFile(path, "utf-8");
    }
    catch {
        return null;
    }
    let parsed;
    try {
        parsed = loadYaml(text);
    }
    catch {
        return null;
    }
    if (!isPlainObject(parsed))
        return null;
    const { dataset, schemas, scalar_types } = parsed;
    if (!isPlainObject(dataset) || typeof dataset.name !== "string")
        return null;
    if (!isPlainObject(schemas))
        return null;
    if (!isPlainObject(scalar_types))
        return null;
    return {
        dataset: dataset,
        schemas: schemas,
        scalar_types: scalar_types,
    };
}
/** Builds a throwaway, read-only `DatasetState` from a parsed area-dump file. */
function stateFromAreaDump(dump) {
    const schemaStore = new Map(Object.entries(dump.schemas));
    const scalarTypeStore = new Map(Object.entries(dump.scalar_types));
    return {
        info: dump.dataset,
        stores: new Map([
            ["schema", schemaStore],
            ["scalar_type", scalarTypeStore],
        ]),
        idCounters: new Map(),
    };
}
/**
 * The `diskFallback` hook `index.ts` passes to `createJsPersistenceInterfaceCore`:
 * reads `rest` as a filesystem path to an area's built-in YAML dump, or
 * resolves to `null` if there's nothing usable there. See `readAreaYaml`.
 */
export async function resolveAreaYamlState(rest) {
    const dump = await readAreaYaml(rest);
    return dump ? stateFromAreaDump(dump) : null;
}
//# sourceMappingURL=areaYaml.js.map