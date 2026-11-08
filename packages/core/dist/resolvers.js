import { META_SCHEMAS } from "./builtins.js";
import { loadDatasetModel } from "./datasetModules.js";
import { MCL_CORE } from "./mclCore.js";
import { NO_ROLES, SCHEMA_ROLES } from "./schemaProcessing.js";
/** The `import` schema of `mcl:core`, which a command can query in any dataset. */
const IMPORT_SCHEMA = MCL_CORE.schemas.find((s) => s.name === "import");
/** The namespace of the import that `key` belongs to, or `undefined` for an instance of the dataset itself. */
export function importNamespaceOf(key, namespaces) {
    let found;
    for (const ns of namespaces)
        if (key.startsWith(ns) && (found === undefined || ns.length > found.length))
            found = ns;
    return found;
}
export async function loadResolvers(impl, rest) {
    const schemas = new Map(Object.entries(META_SCHEMAS));
    const scalarTypes = new Map();
    // The area's built-in, loaded live and never cached/copied (see the `import`
    // part of dataset `core`, section
    // "Built-in — virtual, not imported"). Loaded FIRST so `rest`'s own
    // schemas/scalar_types below always win on a name collision. api.ts's
    // `loadBuiltinOverlay` is the same lookup for dump/restore/queryDataset —
    // duplicated here (rather than imported) to keep command.ts's engine free
    // of any dependency on api.ts; keep the two in sync if this changes.
    const builtinRest = impl.builtinRestFor(rest);
    if (await impl.datasetExists(builtinRest)) {
        for (const raw of await impl.listInstances(builtinRest, "schema", SCHEMA_ROLES)) {
            const s = raw;
            schemas.set(s.name, s.content === undefined ? { ...s, content: "" } : s);
        }
        for (const raw of await impl.listInstances(builtinRest, "scalar_type", NO_ROLES)) {
            const st = raw;
            scalarTypes.set(st.name, st);
        }
    }
    for (const raw of await impl.listInstances(rest, "schema", SCHEMA_ROLES)) {
        const s = raw;
        // A schema stored before `content` was part of the meta-schema reads back
        // without it; treated as empty so `${this.schema.content}` resolves to an
        // empty string rather than raising unknown_reference.
        schemas.set(s.name, s.content === undefined ? { ...s, content: "" } : s);
    }
    for (const raw of await impl.listInstances(rest, "scalar_type", NO_ROLES)) {
        const st = raw;
        scalarTypes.set(st.name, st);
    }
    // The modules of the dataset: their schemas and scalar types by qualified
    // name, and the standard types of mcl:core. A schema or scalar type the
    // dataset stores itself, or reads from its built-in, keeps its name.
    const model = await loadDatasetModel(impl, rest);
    if (model) {
        for (const [key, schema] of model.schemas)
            if (!schemas.has(key))
                schemas.set(key, schema);
        for (const [key, type] of model.scalarTypes)
            if (!scalarTypes.has(key))
                scalarTypes.set(key, type);
    }
    if (!schemas.has(IMPORT_SCHEMA.name))
        schemas.set(IMPORT_SCHEMA.name, IMPORT_SCHEMA);
    const importNamespaces = (await impl.listInstances(rest, "import", NO_ROLES))
        .map((raw) => raw.namespace)
        .filter((ns) => typeof ns === "string" && ns !== "");
    const ctx = {
        resolveSchema: (name) => schemas.get(name),
        resolveScalarType: (name) => scalarTypes.get(name),
    };
    return { ctx, schemas, scalarTypes, importNamespaces };
}
//# sourceMappingURL=resolvers.js.map