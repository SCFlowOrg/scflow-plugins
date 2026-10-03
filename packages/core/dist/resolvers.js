import { META_SCHEMAS } from "./builtins.js";
import { NO_ROLES, SCHEMA_ROLES } from "./schemaProcessing.js";
export async function loadResolvers(impl, rest) {
    const schemas = new Map(Object.entries(META_SCHEMAS));
    const scalarTypes = new Map();
    // The area's built-in, loaded live and never cached/copied, per T017
    // (10-CORE `todo_item` T017, document_part-definition-import.md's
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
    const ctx = {
        resolveSchema: (name) => schemas.get(name),
        resolveScalarType: (name) => scalarTypes.get(name),
    };
    return { ctx, schemas, scalarTypes };
}
//# sourceMappingURL=resolvers.js.map