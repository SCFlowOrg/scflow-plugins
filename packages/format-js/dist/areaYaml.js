import { readFile } from "node:fs/promises";
import { load as loadYaml } from "js-yaml";
/**
 * Node-only fallback that reads an area's built-in dataset from a YAML file.
 * Internal to the package: this is the only module importing
 * `node:fs/promises` and `js-yaml`, which keeps the browser entry point free
 * of both. The Node entry point passes `resolveAreaYamlState` to
 * `createJsPersistenceInterfaceCore` as its `diskFallback`.
 */
function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
 * Reads and parses the YAML file at `path` as an area's built-in dataset.
 *
 * The file is read on every call and never cached, so an edit on disk shows
 * on the next call.
 *
 * @param path - filesystem path of the YAML file.
 * @returns the parsed dump, or `null` when the file is missing, is not valid
 * YAML, or lacks a `dataset.name` string and `schemas` and `scalar_types`
 * objects. Never throws.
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
 * Resolves `rest` as the filesystem path of an area's built-in YAML dump.
 *
 * @param rest - the area of a locator, used as a file path.
 * @returns a throwaway read-only dataset state, or `null` when `readAreaYaml`
 * finds nothing usable at that path.
 */
export async function resolveAreaYamlState(rest) {
    const dump = await readAreaYaml(rest);
    return dump ? stateFromAreaDump(dump) : null;
}
//# sourceMappingURL=areaYaml.js.map