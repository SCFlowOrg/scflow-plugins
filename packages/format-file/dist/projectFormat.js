/**
 * What the entries of the package share: a dataset held in memory with the
 * sections of its project. This module does no input or output; each entry says
 * where a project comes from. The format of a project is specified in
 * `packages/core/docs/spec/project-file.md`.
 */
import { modelError } from "@scfloworg/core";
import { createJsPersistenceInterface } from "@scfloworg/format-js/browser";
import { createProject, writeSingleFile } from "@scfloworg/project-file";
const MANIFEST_SCHEMA = "module";
const DEFAULT_TYPE = "local:dataset";
const LEADING_DATASET_KEYS = ["name", "data_major_version", "data_minor_version"];
const NO_ROLES = {};
function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}
function sortedDeep(value) {
    if (Array.isArray(value))
        return value.map(sortedDeep);
    if (value === null || typeof value !== "object")
        return value;
    const entries = Object.entries(value).sort(([a], [b]) => compare(a, b));
    return Object.fromEntries(entries.map(([key, inner]) => [key, sortedDeep(inner)]));
}
/** The key the file gives an instance when it has no other record of it. */
function impliedKey(instance) {
    const record = instance;
    return record.id ?? record.name;
}
/** The content of a project, as a single file renders it. */
export function contentOf(project) {
    return writeSingleFile({ type: project.type, title: project.title, sections: project.sections, files: new Map() });
}
/**
 * Builds a format with its own datasets.
 * @param read The project at `rest`, or `null` when there is none.
 */
export function createFormatParts(options, read) {
    const name = options.name ?? "file";
    const inner = createJsPersistenceInterface(name);
    const files = new Map();
    const loading = new Map();
    const deleted = new Set();
    function track(file, schema, key) {
        let keys = file.keys.get(schema);
        if (!keys) {
            keys = new Set();
            file.keys.set(schema, keys);
        }
        keys.add(key);
    }
    async function store(file, rest, schema, key, instance) {
        track(file, schema, key);
        await inner.putInstance(rest, schema, key, instance, NO_ROLES);
    }
    async function adopt(rest, project) {
        const data = (project.sections.get("data") ?? {});
        const { instances, other_instances: others, ...info } = data;
        const moduleEntries = Object.entries((project.sections.get("modules") ?? {}));
        await inner.createDataset(rest, String(info.name ?? ""));
        // The patch clears the timestamps of the creation when the file has none.
        await inner.updateDataset(rest, {
            created_at: undefined,
            updated_at: undefined,
            ...info,
            ...(moduleEntries.length > 0
                ? { modules: moduleEntries.map(([module, entry]) => ({ module, ...entry })) }
                : {}),
        });
        const file = { project, baseline: contentOf(project), keys: new Map() };
        for (const [key, manifest] of Object.entries((project.sections.get("model") ?? {}))) {
            await store(file, rest, MANIFEST_SCHEMA, key, manifest);
        }
        for (const [schema, list] of Object.entries((instances ?? {}))) {
            for (const instance of list)
                await store(file, rest, schema, String(impliedKey(instance)), instance);
        }
        for (const [schema, byKey] of Object.entries((others ?? {}))) {
            for (const [key, instance] of Object.entries(byKey))
                await store(file, rest, schema, key, instance);
        }
        files.set(rest, file);
    }
    async function readAndAdopt(rest) {
        const project = await read(rest);
        if (project)
            await adopt(rest, project);
    }
    /** Reads the project at `rest` once. Reading again would discard what memory holds. */
    async function ensureLoaded(rest) {
        if (files.has(rest) || deleted.has(rest))
            return;
        let load = loading.get(rest);
        if (!load) {
            load = readAndAdopt(rest).finally(() => loading.delete(rest));
            loading.set(rest, load);
        }
        await load;
    }
    function requireFile(rest) {
        const file = files.get(rest);
        if (!file)
            throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
        return file;
    }
    async function fillSections(rest, file) {
        const { modules: moduleList, ...info } = (await inner.getDataset(rest));
        const listed = (moduleList ?? []);
        const project = file.project;
        const modules = Object.fromEntries(listed.map(({ module, ...entry }) => [module, { version: entry.version, digest: entry.digest }]));
        if (listed.length > 0 || project.sections.has("modules"))
            project.sections.set("modules", modules);
        const manifestKeys = [...(file.keys.get(MANIFEST_SCHEMA) ?? [])];
        const inList = listed.map((entry) => entry.module).filter((key) => manifestKeys.includes(key));
        const ordered = [...inList, ...manifestKeys.filter((key) => !inList.includes(key))];
        const model = [];
        for (const key of ordered)
            model.push([key, await inner.getInstance(rest, MANIFEST_SCHEMA, key, NO_ROLES)]);
        if (model.length > 0 || project.sections.has("model"))
            project.sections.set("model", Object.fromEntries(model));
        const instances = [];
        const others = [];
        for (const schema of [...file.keys.keys()].sort(compare)) {
            if (schema === MANIFEST_SCHEMA)
                continue;
            const listedHere = [];
            const otherHere = [];
            for (const key of [...(file.keys.get(schema) ?? [])].sort(compare)) {
                const instance = await inner.getInstance(rest, schema, key, NO_ROLES);
                if (impliedKey(instance) === key)
                    listedHere.push(sortedDeep(instance));
                else
                    otherHere.push([key, sortedDeep(instance)]);
            }
            if (listedHere.length > 0)
                instances.push([schema, listedHere]);
            if (otherHere.length > 0)
                others.push([schema, otherHere]);
        }
        const rest_of_info = Object.keys(info)
            .filter((key) => !LEADING_DATASET_KEYS.includes(key) && info[key] !== undefined)
            .filter((key) => !((key === "model_major_version" || key === "model_minor_version") && info[key] === 0))
            .sort(compare);
        project.sections.set("data", Object.fromEntries([
            ...[...LEADING_DATASET_KEYS, ...rest_of_info].map((key) => [key, info[key]]),
            ["instances", Object.fromEntries(instances)],
            ...(others.length > 0
                ? [["other_instances", Object.fromEntries(others.map(([s, e]) => [s, Object.fromEntries(e)]))]]
                : []),
        ]));
    }
    const format = {
        ...inner,
        name,
        areaOf(rest) {
            const separator = Math.max(rest.lastIndexOf("/"), rest.lastIndexOf("\\"));
            return separator === -1 ? "" : rest.slice(0, separator);
        },
        builtinRestFor(rest) {
            // Never a path: the built-in of an area is not a project on disk.
            return `${this.areaOf(rest)}#builtin`;
        },
        async datasetExists(rest) {
            await ensureLoaded(rest);
            return inner.datasetExists(rest);
        },
        async createDataset(rest, datasetName) {
            await ensureLoaded(rest);
            const created = await inner.createDataset(rest, datasetName);
            deleted.delete(rest);
            files.set(rest, {
                project: createProject({ type: DEFAULT_TYPE, title: datasetName }),
                baseline: null,
                keys: new Map(),
            });
            return created;
        },
        async getDataset(rest) {
            await ensureLoaded(rest);
            return inner.getDataset(rest);
        },
        async updateDataset(rest, patch) {
            await ensureLoaded(rest);
            return inner.updateDataset(rest, patch);
        },
        async deleteDataset(rest) {
            await ensureLoaded(rest);
            await inner.deleteDataset(rest);
            files.delete(rest);
            deleted.add(rest);
        },
        async getInstance(rest, schema, key, roles) {
            await ensureLoaded(rest);
            return inner.getInstance(rest, schema, key, roles);
        },
        async listInstances(rest, schema, roles) {
            await ensureLoaded(rest);
            return inner.listInstances(rest, schema, roles);
        },
        async putInstance(rest, schema, key, instance, roles) {
            await ensureLoaded(rest);
            await inner.putInstance(rest, schema, key, instance, roles);
            track(requireFile(rest), schema, key);
        },
        async deleteInstance(rest, schema, key) {
            await ensureLoaded(rest);
            await inner.deleteInstance(rest, schema, key);
            requireFile(rest).keys.get(schema)?.delete(key);
        },
        project(rest) {
            return requireFile(rest).project;
        },
        release(rest) {
            if (files.delete(rest))
                void inner.deleteDataset(rest);
        },
    };
    return { format, ensureLoaded, requireFile, adopt, fillSections };
}
//# sourceMappingURL=projectFormat.js.map