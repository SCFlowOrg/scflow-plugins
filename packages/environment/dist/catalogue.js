/**
 * The catalogue of an environment: one active version of each module, with
 * its code (see `docs/environment.md`, The catalogue).
 */
import { MCL_CORE_KEY, isLocalModule, modelError, validateModuleManifest, } from "@scfloworg/core";
import { checkModuleCode } from "@scfloworg/module/code";
export function createCatalogue(load) {
    const installed = new Map();
    function add(module) {
        const { manifest } = module;
        const key = manifest.name;
        const form = canonical(manifest);
        if (key === MCL_CORE_KEY)
            throw modelError("duplicate_name", `"${MCL_CORE_KEY}" is embedded in the engine and is not installed`);
        if (isLocalModule(key))
            throw modelError("constraint_violation", `"${key}" is a local module, which no catalogue holds`);
        const existing = installed.get(key);
        if (existing) {
            if (canonical(existing.manifest) === form)
                return existing;
            throw modelError("duplicate_name", `"${key}" ${existing.version} is installed: an environment holds one version of a module, ` +
                `so ${manifest.version}${manifest.version === existing.version ? " with another content" : ""} needs a new environment`);
        }
        for (const other of installed.values()) {
            if (other.manifest.namespace === manifest.namespace)
                throw modelError("namespace_conflict", `"${key}" and "${other.key}" both declare the namespace "${manifest.namespace}"`);
        }
        const entry = Object.freeze({
            key,
            version: manifest.version,
            manifest,
            actions: module.actions,
            migrations: module.migrations,
            skills: module.skills,
            docs: module.docs,
        });
        installed.set(key, entry);
        return entry;
    }
    return {
        install(module) {
            const manifest = validateModuleManifest(module.manifest);
            const { actions, migrations, skills, docs } = checkModuleCode(manifest, { default: module });
            const loaders = new Map([...skills].map(([id, body]) => [id, async () => body]));
            const docLoaders = new Map([...docs].map(([file, body]) => [file, async () => body]));
            return add({ manifest, actions, migrations, skills: loaders, docs: docLoaders });
        },
        load: async (path) => add(await load(path)),
        get: (key) => installed.get(key),
        list: () => [...installed.values()],
    };
}
/**
 * The canonical JSON of a value, keys sorted and no white space: the form the
 * digest of a manifest is computed from, so two manifests with one canonical
 * form have one digest.
 */
function canonical(value) {
    if (Array.isArray(value))
        return `[${value.map((item) => (item === undefined ? "null" : canonical(item))).join(",")}]`;
    if (value !== null && typeof value === "object") {
        const record = value;
        const entries = Object.keys(record)
            .sort()
            .filter((key) => record[key] !== undefined)
            .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`);
        return `{${entries.join(",")}}`;
    }
    return JSON.stringify(value);
}
//# sourceMappingURL=catalogue.js.map