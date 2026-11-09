import * as YAML from "js-yaml";
import { assertDistinct, computePropertyValue, requiresDistinct, resolveCommandForm, runCommand as runCommandEngine, validateMapValue, validateScalarValue, deleteImpact as deleteImpactEngine } from "./command.js";
import { META_SCHEMAS } from "./builtins.js";
import { modelError } from "./errors.js";
import { isOwnProperty } from "./extensions.js";
import { ensureExtensionInstances } from "./extensionUpgrade.js";
import { computeModelDiff, clone as cloneUpgrade, getUpgradeMarker, isModelSchema, setUpgradeMarker, setUpgradeSnapshot, } from "./modelUpgrade.js";
import { importNamespaceOf, loadResolvers } from "./resolvers.js";
import { evaluateRules, modelHasRules, ruleViolationError } from "./rules.js";
import { validateRules } from "./ruleValidation.js";
import { buildDatasetModel, isLocalModule, loadDatasetModel, moduleDigest, readModuleEntries, readModuleManifests, writeModules, } from "./datasetModules.js";
import { applyDeclaredMigration, compareVersions, migrationsBetween } from "./migrations.js";
import { listImports, performImport, performRefreshImport, performRemoveImport, planImport } from "./imports.js";
import { validateModuleManifest } from "./modules.js";
import { isEmbedded, keyPropertyName } from "./schema.js";
import { createScriptSession as createScriptSessionEngine, runScript as runScriptEngine } from "./script.js";
import { NO_ROLES, SCHEMA_ROLES, derivePropertyRoles, resolveType } from "./schemaProcessing.js";
function newScope(formats) {
    const scope = { formats: new Map(), listeners: new Map() };
    for (const impl of formats) {
        if (scope.formats.has(impl.name))
            throw modelError("duplicate_name", `two persistent formats are named "${impl.name}"`);
        scope.formats.set(impl.name, impl);
    }
    return scope;
}
/** The scope of the free functions of the API. */
const GLOBAL_SCOPE = newScope([]);
/** Registers `impl` under `impl.name` for the free functions, the prefix of the locators it serves; a later registration under the same name replaces the earlier one. An engine made by `createEngine` does not see it. */
export function registerPersistentFormat(impl) {
    GLOBAL_SCOPE.formats.set(impl.name, impl);
}
function splitLocator(locator) {
    const i = locator.indexOf(":");
    if (i === -1) {
        return { formatName: locator, rest: "" };
    }
    return { formatName: locator.slice(0, i), rest: locator.slice(i + 1) };
}
function resolveImpl(scope, locator) {
    const { formatName, rest } = splitLocator(locator);
    const impl = scope.formats.get(formatName);
    if (!impl)
        throw modelError("unknown_persistent_format", `no persistent format registered for "${formatName}"`);
    return { impl, rest };
}
async function bumpVersion(impl, rest, field) {
    const dataset = (await impl.getDataset(rest));
    const current = typeof dataset[field] === "number" ? dataset[field] : 0;
    await impl.updateDataset(rest, { [field]: current + 1, updated_at: new Date().toISOString() });
}
/**
 * Runs `fn` under `rest`'s write lock when the format provides one, and
 * releases it however `fn` settles. The lock is not re-entrant, so `fn` never
 * calls back into another `withLock` on the same `rest`.
 */
async function withLock(impl, rest, fn) {
    if (!impl.lock)
        return fn();
    const release = await impl.lock(rest);
    try {
        return await fn();
    }
    finally {
        await release();
    }
}
// ---------------------------------------------------------------------------
// Built-in overlay (packages/core/docs/spec/meta-model.md#import's "Built-in — virtual,
// not imported", `PersistenceInterface`'s `builtinRestFor`): a dataset never copies its area's built-in
// schemas/scalar_types in, and never gets a standing import for them.
// `initDataset` does nothing built-in-related at all; `loadResolvers`
// (resolvers.ts) and `datasetTransientForm` below read the built-in live,
// every time, via `builtinRestFor`. `dumpDataset` and `restoreDataset` are the
// only two places that touch the `import` schema for the built-in, and only
// as bookkeeping — see below.
// ---------------------------------------------------------------------------
/**
 * The area's built-in dataset for `rest` — its current schema/scalar_type
 * instances, resolved live via `builtinRestFor` — or `null` if no dataset
 * exists yet at the rest `builtinRestFor` names. Never copied or cached:
 * every caller sees whatever the built-in currently holds. `resolvers.ts`'s
 * `loadResolvers` has its own small copy of this same lookup (command
 * processing can't import from here without a cycle) — keep the two in sync.
 */
async function loadBuiltinOverlay(impl, rest) {
    const builtinRest = impl.builtinRestFor(rest);
    if (!(await impl.datasetExists(builtinRest)))
        return null;
    const [schemaInstances, scalarTypeInstances] = await Promise.all([
        impl.listInstances(builtinRest, "schema", SCHEMA_ROLES),
        impl.listInstances(builtinRest, "scalar_type", NO_ROLES),
    ]);
    return {
        builtinRest,
        schemas: schemaInstances.map((raw) => raw),
        scalarTypes: scalarTypeInstances.map((raw) => raw),
    };
}
const BUILTIN_IMPORT_NAME = "builtin";
/**
 * Builds the bookkeeping-only `import` entry `dumpDataset` includes for the
 * area's built-in — no schema/scalar_type content: its `locator`, the names
 * it currently overlays (`imported_schemas`/`imported_scalar_types`), and its
 * four versions at `0`. A built-in can be assembled at run time by its host,
 * so its own version numbers say nothing about its content; `restoreDataset`
 * ignores them and checks the restored instances instead.
 */
function builtinImportRecord(impl, builtinRest, overlay) {
    return {
        name: BUILTIN_IMPORT_NAME,
        locator: `${impl.name}:${builtinRest}`,
        namespace: "",
        model_major_version: 0,
        model_minor_version: 0,
        data_major_version: 0,
        data_minor_version: 0,
        caching_policy: "none",
        imported_schemas: overlay.schemas.map((s) => s.name),
        imported_scalar_types: overlay.scalarTypes.map((s) => s.name),
    };
}
// ---------------------------------------------------------------------------
// Dormant instances (packages/core/docs/spec/meta-model.md#import's "Dormant
// instances"): an instance whose schema is neither in its dataset, nor in the
// meta-model, nor in its area's current built-in. `restoreDataset` stores it
// as it is and records its schema and key in an internal instance of `rest`,
// the way modelUpgrade.ts records an upgrade locator's marker: no command
// addresses that schema, so the record and the dormant instances stay out of
// every query and command. `dumpDataset` reads the record to write the
// dormant instances back unchanged.
// ---------------------------------------------------------------------------
const DORMANT_RECORD_SCHEMA = "__dormant_instances__";
const DORMANT_RECORD_KEY = "self";
async function getDormantRecord(impl, rest) {
    const raw = (await impl.getInstance(rest, DORMANT_RECORD_SCHEMA, DORMANT_RECORD_KEY, NO_ROLES));
    return raw !== null && isPlainObject(raw.schemas) ? raw.schemas : {};
}
async function setDormantRecord(impl, rest, record) {
    await impl.putInstance(rest, DORMANT_RECORD_SCHEMA, DORMANT_RECORD_KEY, { schemas: record }, NO_ROLES);
}
/**
 * Checks every restored instance of a built-in schema against that schema's
 * *current* definition, per packages/core/docs/spec/meta-model.md#import's "Built-in —
 * virtual, not imported" — whatever versions the dump recorded. A valid
 * instance is left as it is, one that becomes valid by backfilling defaults
 * is upgraded in place (`reconcileInstanceAgainstSchema` below), and the
 * first one that cannot be throws `incompatible_upgrade`; `restoreDataset`
 * then deletes the dataset it was creating. A built-in schema shadowed by one
 * of `rest`'s own (`ownSchemaNames`) is skipped: `rest`'s own wins.
 *
 * This is a single-schema check rather than the old-vs-new
 * `classifySchemaInstances`/`backfillInstance` machinery `upgradeDataset`
 * uses below: that machinery needs both versions of the schema, and the dump
 * carries none of the built-in's content.
 */
async function reconcileRestoredBuiltinData(impl, rest, locator, ownSchemaNames) {
    const overlay = await loadBuiltinOverlay(impl, rest);
    if (!overlay)
        return;
    const resolvers = await loadResolvers(impl, rest);
    const datasetValue = await impl.getDataset(rest);
    for (const schema of overlay.schemas) {
        if (ownSchemaNames.has(schema.name))
            continue;
        const keyProp = keyPropertyName(schema);
        if (!keyProp)
            continue; // embedded — never independently stored
        const roles = derivePropertyRoles(schema);
        for (const raw of await impl.listInstances(rest, schema.name, roles)) {
            const reconciled = reconcileInstanceAgainstSchema(schema, raw, resolvers.ctx, datasetValue, `restoring "${locator}" against its built-in`);
            if (reconciled)
                await impl.putInstance(rest, schema.name, reconciled[keyProp], reconciled, roles);
        }
    }
}
/**
 * Checks one already-stored instance against `schema` as it stands *right
 * now* — backfilling a property missing from the instance exactly as
 * `backfillInstance` below does for a freshly-added property (scalars always
 * resolve some default; a missing mandatory relation is incompatible),
 * dropping an instance property no longer declared on `schema` (other than
 * its own key), and re-validating every scalar property already present
 * against `schema`'s current constraints. Generated (virtual) properties are
 * never stored, so they are neither backfilled nor checked. Returns the
 * reconciled instance, or `null` if nothing needed to change.
 */
function reconcileInstanceAgainstSchema(schema, instance, ctx, datasetValue, where) {
    const keyProp = keyPropertyName(schema);
    const props = new Map(schema.properties.map((p) => [p.name, p]));
    let touched = false;
    const result = { ...instance };
    for (const key of Object.keys(instance)) {
        if (key === keyProp || props.has(key))
            continue;
        delete result[key];
        touched = true;
    }
    for (const [name, prop] of props) {
        if (prop.constraints.__generated === true || !isOwnProperty(prop))
            continue;
        const hasProvided = Object.prototype.hasOwnProperty.call(instance, name) && instance[name] !== undefined;
        let resolved;
        try {
            resolved = resolveType(prop.type, ctx);
        }
        catch {
            throw modelError("incompatible_upgrade", `${where}: schema "${schema.name}"'s property "${name}" has an unresolvable type "${prop.type}"`);
        }
        if (!hasProvided) {
            if (resolved.kind === "relation" && prop.constraints.mandatory === true) {
                throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance has no value for "${name}", now mandatory on its current schema`);
            }
            result[name] = computePropertyValue(prop, false, undefined, resolved, result, schema, datasetValue);
            touched = true;
            continue;
        }
        if (resolved.kind === "scalar") {
            const eff = { ...resolved.constraints, ...prop.constraints };
            const value = result[name];
            const isArray = prop.constraints.is_array === true;
            try {
                if (isArray) {
                    if (requiresDistinct(prop.constraints))
                        assertDistinct(name, Array.isArray(value) ? value : []);
                    for (const v of Array.isArray(value) ? value : [])
                        validateScalarValue(name, resolved.base, v, eff);
                }
                else {
                    validateScalarValue(name, resolved.base, value, eff);
                }
            }
            catch {
                throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance's "${name}" no longer satisfies its current schema`);
            }
        }
    }
    return touched ? result : null;
}
/**
 * Creates an empty dataset named `name` at `locator`, with the modules of
 * `options`, and returns its transient form; observers get a reset.
 * Throws `unknown_persistent_format` and `dataset_already_exists`; and, before
 * anything is created, what `createModuleSet` throws for the modules:
 * `duplicate_name` for two versions of one module, `namespace_conflict`,
 * `constraint_violation` for a manifest that breaks the `module` schema. See
 * `docs/datasets.md`.
 */
async function initDatasetIn(scope, locator, name, options = {}) {
    const { impl, rest } = resolveImpl(scope, locator);
    const manifests = (options.modules ?? []).map((m) => validateModuleManifest(m));
    if (manifests.length > 0)
        buildDatasetModel(manifests);
    await impl.createDataset(rest, name);
    if (manifests.length > 0) {
        await writeModules(impl, rest, manifests);
        try {
            await seedSingletons(impl, rest);
        }
        catch (error) {
            await impl.deleteDataset(rest);
            throw error;
        }
    }
    notifyObservable(scope, locator, { kind: "reset" });
    return datasetTransientForm(impl, rest);
}
/**
 * Creates, from its default values, the one instance of each `singleton`
 * schema of the modules of the new dataset at `rest` that is neither `abstract`
 * nor a facet (see Action, Singletons, in `docs/spec/meta-model.md`). Throws what
 * a `create` with no value throws.
 */
async function seedSingletons(impl, rest) {
    const model = await loadDatasetModel(impl, rest);
    if (!model)
        return;
    const resolvers = await loadResolvers(impl, rest);
    for (const [name, schema] of model.schemas) {
        if (schema.constraints.singleton !== true || schema.constraints.abstract === true || schema.constraints.facet_of !== undefined)
            continue;
        const missing = schema.properties.find((p) => (p.constraints.mandatory === true || (p.name === "name" && schema.constraints.shared_by_name === true)) && p.default_value === null && p.constraints.__generated !== true);
        if (missing)
            throw modelError("constraint_violation", `the singleton "${name}" cannot be created with the dataset: "${missing.name}" has no default_value`);
        await runCommandEngine(impl, rest, { kind: "create", schema: name, input: [{}] }, resolvers);
    }
}
/**
 * Assembles a dataset's transient form per the `dataset` schema of the
 * `dataset_unit` part (dataset `core`): the scalar fields from getDataset (name,
 * the four version numbers, created_at/updated_at) plus
 * schemas/scalar_types/imports as arrays of names — a relation value is always
 * a Key (name), never a nested object (see `TransientValue`).
 * `schemas`/`scalar_types` include the area's built-in overlay (see
 * `loadBuiltinOverlay`) alongside `rest`'s own; `rest`'s own names win on a
 * name collision. `modules` lists the `dataset_module` entries, `[]` for a
 * dataset with none. `imports` names the stored imports: the built-in is
 * never a standing import (`import` part, "Built-in — virtual, not imported").
 */
async function datasetTransientForm(impl, rest) {
    const info = (await impl.getDataset(rest));
    const [schemas, scalarTypes] = await Promise.all([
        impl.listInstances(rest, "schema", SCHEMA_ROLES),
        impl.listInstances(rest, "scalar_type", NO_ROLES),
    ]);
    const names = (instances) => instances.map((i) => i.name);
    const ownSchemaNames = new Set(names(schemas));
    const ownScalarTypeNames = new Set(names(scalarTypes));
    const overlay = await loadBuiltinOverlay(impl, rest);
    const overlaySchemaNames = overlay ? overlay.schemas.map((s) => s.name).filter((n) => !ownSchemaNames.has(n)) : [];
    const overlayScalarTypeNames = overlay ? overlay.scalarTypes.map((s) => s.name).filter((n) => !ownScalarTypeNames.has(n)) : [];
    return {
        ...info,
        schemas: [...names(schemas), ...overlaySchemaNames],
        scalar_types: [...names(scalarTypes), ...overlayScalarTypeNames],
        modules: Array.isArray(info.modules) ? info.modules : [],
        imports: names(await impl.listInstances(rest, "import", NO_ROLES)),
    };
}
/** Returns the transient form of the dataset at `locator`, or `null` when none exists. Throws `unknown_persistent_format`. */
async function queryDatasetIn(scope, locator) {
    const { impl, rest } = resolveImpl(scope, locator);
    if (!(await impl.datasetExists(rest)))
        return null;
    return datasetTransientForm(impl, rest);
}
/**
 * Bumps model_major_version and/or data_major_version by 1, resetting that
 * part's minor version to 0 (semver-style).
 */
async function bumpMajorVersionsIn(scope, locator, bumpModel, bumpPdata) {
    const { impl, rest } = resolveImpl(scope, locator);
    const dataset = (await impl.getDataset(rest));
    const patch = { updated_at: new Date().toISOString() };
    if (bumpModel) {
        const current = typeof dataset.model_major_version === "number" ? dataset.model_major_version : 0;
        patch.model_major_version = current + 1;
        patch.model_minor_version = 0;
    }
    if (bumpPdata) {
        const current = typeof dataset.data_major_version === "number" ? dataset.data_major_version : 0;
        patch.data_major_version = current + 1;
        patch.data_minor_version = 0;
    }
    await impl.updateDataset(rest, patch);
    return datasetTransientForm(impl, rest);
}
/**
 * Removes the dataset at `locator` and returns its transient form as it was before removal; observers get a reset.
 * Throws `unknown_persistent_format` and `dataset_not_found`.
 */
async function deleteDatasetIn(scope, locator) {
    const { impl, rest } = resolveImpl(scope, locator);
    const before = await datasetTransientForm(impl, rest); // throws dataset_not_found if missing
    await impl.deleteDataset(rest);
    notifyObservable(scope, locator, { kind: "reset" });
    return before;
}
function serialize(value, format) {
    return format === "yaml" ? YAML.dump(value, { noRefs: true, lineWidth: -1 }) : JSON.stringify(value, null, 2);
}
function deserialize(dump, format) {
    try {
        return format === "yaml" ? YAML.load(dump) : JSON.parse(dump);
    }
    catch (err) {
        throw modelError("invalid_dump", `dump does not parse as ${format}: ${err.message}`);
    }
}
function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
 * Structural validation only — confirms the parsed dump has the shape
 * dumpDataset itself produces (a `dataset` record plus `schemas`/`scalar_types`/
 * `imports`/`data` dictionaries), not full meta-model validation (re-running
 * Schema Processing over every dumped schema/scalar_type, Command's instance
 * validation over every dumped instance). That deeper pass is out of scope for
 * this first implementation — flagged in scaffoldplan-log.md.
 */
function validateDumpShape(parsed) {
    if (!isPlainObject(parsed))
        throw modelError("invalid_dump", "dump is not an object");
    const { dataset, schemas, scalar_types, imports, data, modules, model } = parsed;
    if (modules !== undefined && !isPlainObject(modules))
        throw modelError("invalid_dump", "dump.modules is not an object");
    if (model !== undefined && !isPlainObject(model))
        throw modelError("invalid_dump", "dump.model is not an object");
    if (!isPlainObject(dataset) || typeof dataset.name !== "string") {
        throw modelError("invalid_dump", "dump has no dataset.name");
    }
    if (!isPlainObject(schemas))
        throw modelError("invalid_dump", "dump.schemas is not an object");
    if (!isPlainObject(scalar_types))
        throw modelError("invalid_dump", "dump.scalar_types is not an object");
    if (!isPlainObject(imports))
        throw modelError("invalid_dump", "dump.imports is not an object");
    if (!isPlainObject(data))
        throw modelError("invalid_dump", "dump.data is not an object");
}
/**
 * Serializes the dataset's model (schemas, scalar types), its modules (the
 * `modules` section, each entry with its version and digest, and the `model`
 * section, each manifest embedded whole) and data (every instance of every
 * schema the dataset defines or reads from its modules, imported instances
 * included) as a single string.
 * Deliberately dumps by schema name rather than filtering on `is_root`: the
 * fixture model in packages/conformance only tags `task` `is_root: true`
 * (not `person`/`comment`, which are still queried/created directly at the
 * top level today) — `is_root` isn't consistently authored yet, and every
 * schema already has its own independent store regardless of it. Embedded
 * schemas are skipped: they have no store of their own, only ever nesting
 * inside their owner's instance. See scaffoldplan-log.md for the full
 * reasoning; worth revisiting once the dataset's own auto-relation-per-root-
 * schema mechanism (packages/core/docs/spec/meta-model.md#dataset) is implemented.
 */
async function dumpDatasetIn(scope, locator, format) {
    const { impl, rest } = resolveImpl(scope, locator);
    const info = (await impl.getDataset(rest)); // throws dataset_not_found if missing
    const [schemaInstances, scalarTypeInstances, importInstances] = await Promise.all([
        impl.listInstances(rest, "schema", SCHEMA_ROLES),
        impl.listInstances(rest, "scalar_type", NO_ROLES),
        impl.listInstances(rest, "import", NO_ROLES),
    ]);
    const schemas = {};
    for (const raw of schemaInstances)
        schemas[raw.name] = raw;
    const scalarTypes = {};
    for (const raw of scalarTypeInstances)
        scalarTypes[raw.name] = raw;
    const imports = {};
    for (const raw of importInstances)
        imports[raw.name] = raw;
    // The area's built-in is never physically stored in `rest` — its
    // bookkeeping-only `import` entry is synthesized here instead of read back
    // from storage, and no schema/scalar_type content is added to
    // `schemas`/`scalar_types` for it.
    const overlay = await loadBuiltinOverlay(impl, rest);
    if (overlay) {
        const record = builtinImportRecord(impl, overlay.builtinRest, overlay);
        imports[record.name] = record;
    }
    // Data collection covers `rest`'s own schemas AND the built-in's — an
    // instance of a built-in schema (e.g. a "widget") is real, physically
    // stored data in `rest` even though the "widget" schema definition itself
    // is never stored there.
    const data = {};
    const datasetModel = await loadDatasetModel(impl, rest);
    const schemasForData = [
        ...schemaInstances.map((raw) => raw),
        ...(overlay?.schemas ?? []),
        ...(datasetModel ? datasetModel.schemas.values() : []),
    ];
    for (const schema of schemasForData) {
        if (isEmbedded(schema))
            continue;
        const key = keyPropertyName(schema);
        if (!key)
            continue;
        if (Object.prototype.hasOwnProperty.call(data, schema.name))
            continue; // `rest`'s own wins over the built-in's
        const instances = await impl.listInstances(rest, schema.name, derivePropertyRoles(schema));
        const bySchemaKey = {};
        for (const instance of instances)
            bySchemaKey[instance[key]] = instance;
        data[schema.name] = bySchemaKey;
    }
    // Dormant instances are written back unchanged. One whose schema has
    // become available since is an ordinary instance, already dumped above.
    for (const [schemaName, keys] of Object.entries(await getDormantRecord(impl, rest))) {
        if (Object.prototype.hasOwnProperty.call(data, schemaName))
            continue;
        const bySchemaKey = {};
        for (const key of keys) {
            const instance = await impl.getInstance(rest, schemaName, key, NO_ROLES);
            if (instance !== null)
                bySchemaKey[key] = instance;
        }
        if (Object.keys(bySchemaKey).length > 0)
            data[schemaName] = bySchemaKey;
    }
    // The modules of the dataset, in the shape of the `modules` and `model`
    // sections of a project file: the entries by module key, and each manifest
    // embedded whole.
    const entries = await readModuleEntries(impl, rest);
    const manifests = await readModuleManifests(impl, rest, entries);
    const modules = {};
    const model = {};
    entries.forEach((entry, i) => {
        modules[entry.module] = { version: entry.version, digest: entry.digest };
        model[entry.module] = manifests[i];
    });
    const { modules: _listed, ...datasetRecord } = info;
    return serialize({ dataset: datasetRecord, modules, model, schemas, scalar_types: scalarTypes, imports, data }, format);
}
/**
 * Creates a new dataset at `locator` from a `dumpDataset` output — the exact
 * dumped versions/timestamps are carried over (via `updateDataset` right after
 * `createDataset`), not reset the way a fresh `initDataset` would, since a
 * restore is meant to reproduce the prior state exactly. The area's own
 * built-in, if the dump carries a synthesized entry for it (see
 * `builtinImportRecord`), is never installed as a standing import: every
 * restored instance of a built-in schema is checked against its current
 * definition instead (see `reconcileRestoredBuiltinData`). An instance whose
 * schema is missing everywhere is kept dormant. An instance of a schema that is
 * an extension target, in the dataset or in its built-in, and that has no
 * extension instance in the dump (a dump written before the schema became an
 * extension) gets it, from the defaults, as `upgradeDataset` does; the dump's
 * versions are kept. A restore that fails once the dataset is created deletes
 * it again, so it creates nothing.
 * The modules of the dump (its `modules` and `model` sections) are embedded
 * again; a snapshot of a published module that does not match its digest is
 * refused with `invalid_dump` (see `restoredModules`).
 * `pendingRealignment` lists every import restored with a `none` caching
 * policy still needing manual realignment; the built-in never appears in it,
 * and `createImport` makes every import `full`, so it is always `[]`.
 */
async function restoreDatasetIn(scope, locator, dump, format) {
    const { impl, rest } = resolveImpl(scope, locator);
    const parsed = deserialize(dump, format);
    validateDumpShape(parsed);
    await impl.createDataset(rest, parsed.dataset.name); // throws dataset_already_exists
    try {
        await populateRestoredDataset(impl, rest, locator, parsed);
    }
    catch (err) {
        await impl.deleteDataset(rest);
        throw err;
    }
    notifyObservable(scope, locator, { kind: "reset" });
    return { dataset: await datasetTransientForm(impl, rest), pendingRealignment: [] };
}
async function populateRestoredDataset(impl, rest, locator, parsed) {
    const { modules: _listed, ...datasetRecord } = parsed.dataset;
    await impl.updateDataset(rest, datasetRecord);
    const manifests = await restoredModules(parsed.modules ?? {}, parsed.model ?? {});
    const datasetModel = manifests.length > 0 ? buildDatasetModel(manifests) : null;
    if (manifests.length > 0)
        await writeModules(impl, rest, manifests);
    for (const [name, instance] of Object.entries(parsed.scalar_types)) {
        await impl.putInstance(rest, "scalar_type", name, instance, NO_ROLES);
    }
    for (const [name, instance] of Object.entries(parsed.schemas)) {
        await impl.putInstance(rest, "schema", name, instance, SCHEMA_ROLES);
    }
    // The built-in's synthesized entry (namespace "") is never installed as a
    // standing import; every other import is restored as one.
    for (const [name, instance] of Object.entries(parsed.imports)) {
        if (instance.namespace === "")
            continue;
        await impl.putInstance(rest, "import", name, instance, NO_ROLES);
    }
    // Roles come from the dump's own schema definition when it's one of
    // `rest`'s own, from the built-in's current one when it's a built-in
    // schema, or from the meta-model. A schema found nowhere makes its
    // instances dormant: stored as they are, with no roles.
    const overlay = await loadBuiltinOverlay(impl, rest);
    const overlaySchemasByName = new Map((overlay?.schemas ?? []).map((s) => [s.name, s]));
    const dormant = {};
    for (const [schemaName, bySchemaKey] of Object.entries(parsed.data)) {
        if (!isPlainObject(bySchemaKey))
            throw modelError("invalid_dump", `dump.data.${schemaName} is not an object`);
        const schemaDef = parsed.schemas[schemaName] ??
            overlaySchemasByName.get(schemaName) ??
            datasetModel?.schemas.get(schemaName) ??
            (Object.prototype.hasOwnProperty.call(META_SCHEMAS, schemaName) ? META_SCHEMAS[schemaName] : undefined);
        const roles = schemaDef ? derivePropertyRoles(schemaDef) : NO_ROLES;
        for (const [key, instance] of Object.entries(bySchemaKey)) {
            await impl.putInstance(rest, schemaName, key, instance, roles);
        }
        if (!schemaDef)
            dormant[schemaName] = Object.keys(bySchemaKey);
    }
    if (Object.keys(dormant).length > 0)
        await setDormantRecord(impl, rest, dormant);
    await reconcileRestoredBuiltinData(impl, rest, locator, new Set(Object.keys(parsed.schemas)));
    // A dump written before a schema became an extension of the schema of its
    // instances, in `rest` or in its built-in, holds no extension instance for
    // them. The versions of the dump are kept, so nothing is bumped here.
    await ensureExtensionInstances(impl, rest, await loadResolvers(impl, rest), await impl.getDataset(rest));
}
/**
 * The manifests a dump embeds, in the order of its `modules` section. Each entry
 * of `modules` has its manifest in `model`, named and versioned as the entry
 * says. A published module whose manifest does not match its digest is a
 * hand-edited snapshot and is refused with `invalid_dump`; a local module is
 * editable, so its digest is computed again.
 */
async function restoredModules(modules, model) {
    const manifests = [];
    for (const [key, entry] of Object.entries(modules)) {
        if (!isPlainObject(entry))
            throw modelError("invalid_dump", `dump.modules["${key}"] is not an object`);
        if (!Object.prototype.hasOwnProperty.call(model, key))
            throw modelError("invalid_dump", `dump.model has no manifest for module "${key}"`);
        let manifest;
        try {
            manifest = validateModuleManifest(model[key]);
        }
        catch (err) {
            throw modelError("invalid_dump", `the manifest of module "${key}" in the dump is not valid: ${err.message}`);
        }
        if (manifest.name !== key)
            throw modelError("invalid_dump", `dump.model["${key}"] is the manifest of "${manifest.name}"`);
        if (manifest.version !== entry.version) {
            throw modelError("invalid_dump", `dump.modules lists "${key}" at version ${String(entry.version)}, its manifest is at ${manifest.version}`);
        }
        if (!isLocalModule(key) && (await moduleDigest(manifest)) !== entry.digest) {
            throw modelError("invalid_dump", `the manifest of module "${key}" does not match its digest: a snapshot of a published module is never edited`);
        }
        manifests.push(manifest);
    }
    return manifests;
}
// ---------------------------------------------------------------------------
// Local modules — see `docs/datasets.md`, Local modules
// ---------------------------------------------------------------------------
/**
 * Adds or replaces the local module `manifest` (`local:<name>`) of the dataset
 * at `locator` and returns the dataset's transient form; observers get a reset.
 * The instances already stored are checked against the new schemas: a property
 * missing from an instance takes its default, and `data_minor_version` is
 * bumped when one is backfilled. Throws `constraint_violation` for a module
 * that is not local (a published module changes through a model upgrade) or a
 * manifest that breaks the `module` schema; what `createModuleSet` throws for
 * the new set of modules; and `incompatible_upgrade`, changing nothing, when a
 * stored instance cannot take the change or its schema leaves the module.
 */
async function setLocalModuleIn(scope, locator, manifest) {
    const { impl, rest } = resolveImpl(scope, locator);
    const local = validateModuleManifest(manifest);
    if (!isLocalModule(local.name)) {
        throw modelError("constraint_violation", `"${local.name}" is a published module: only a local module, local:<name>, is edited in its dataset`);
    }
    await withLock(impl, rest, async () => {
        const before = await readModuleManifests(impl, rest);
        const index = before.findIndex((m) => m.name === local.name);
        const after = index < 0 ? [...before, local] : before.map((m, i) => (i === index ? local : m));
        const oldModel = await loadDatasetModel(impl, rest);
        const newModel = buildDatasetModel(after);
        const changes = await reconcileModuleInstances(impl, rest, oldModel, newModel, local.name, `changing "${local.name}" of "${locator}"`);
        await writeModules(impl, rest, after);
        for (const change of changes) {
            await impl.putInstance(rest, change.schema.name, change.key, change.instance, derivePropertyRoles(change.schema));
        }
        const patch = { updated_at: new Date().toISOString() };
        if (changes.length > 0) {
            const info = (await impl.getDataset(rest));
            patch.data_minor_version = (typeof info.data_minor_version === "number" ? info.data_minor_version : 0) + 1;
        }
        await impl.updateDataset(rest, patch);
    });
    notifyObservable(scope, locator, { kind: "reset" });
    return datasetTransientForm(impl, rest);
}
/**
 * Checks the instances stored for the schemas of the module `moduleKey`
 * against `newModel`, without writing anything, and returns those to write
 * back: a property missing from an instance takes its default, one the schema
 * no longer declares is dropped (see `reconcileInstanceAgainstSchema`). Throws
 * `incompatible_upgrade` for a value the new schema no longer accepts and for
 * an instance of a schema that leaves the module. The schemas of the module
 * are those of `oldModel` and of `newModel`. `renames` gives the schemas a
 * declared migration renamed: a relation that follows one keeps its values.
 */
async function reconcileModuleInstances(impl, rest, oldModel, newModel, moduleKey, where, renames) {
    const datasetValue = await impl.getDataset(rest);
    const ctx = {
        resolveSchema: (n) => newModel.schemas.get(n),
        resolveScalarType: (n) => newModel.scalarTypes.get(n),
    };
    const importNamespaces = (await listImports(impl, rest)).map((i) => i.namespace);
    const ofModule = (model) => [...(model?.schemas ?? new Map())].filter(([key]) => model?.set.resolveSchema(key)?.module.key === moduleKey);
    const schemas = new Map([...ofModule(newModel), ...ofModule(oldModel)]);
    const changes = [];
    for (const [key, declared] of schemas) {
        const stored = oldModel?.schemas.get(key) ?? declared;
        const keyProp = keyPropertyName(stored);
        if (!keyProp)
            continue;
        const instances = await impl.listInstances(rest, key, derivePropertyRoles(stored));
        if (instances.length === 0)
            continue;
        const schema = newModel.schemas.get(key);
        if (!schema)
            throw modelError("incompatible_upgrade", `${where}: schema "${key}" leaves the module but the dataset holds instances of it`);
        for (const raw of instances) {
            // The key of an imported instance carries the namespace of its import,
            // which its own type does not allow for: it is checked without it.
            const instanceKey = raw[keyProp];
            const ns = importNamespaceOf(instanceKey, importNamespaces) ?? "";
            const bare = { ...raw, [keyProp]: instanceKey.slice(ns.length) };
            const reconciled = reconcileInstanceAgainstSchema(schema, bare, ctx, datasetValue, where);
            checkRetypedValues(stored === schema ? undefined : stored, schema, reconciled ?? bare, ctx, where, renames);
            if (reconciled)
                changes.push({ schema, key: instanceKey, instance: { ...reconciled, [keyProp]: instanceKey } });
        }
    }
    return changes;
}
/**
 * Checks the values of the properties whose type or array-ness changed from
 * `oldSchema` to `schema`: a scalar value must have the shape of its new base
 * type (`string`, `number`, `integer`, `boolean`) and of its new array-ness,
 * and a relation that changed its target, other than to the new name of its
 * schema in `renames`, must have no value. Throws
 * `incompatible_upgrade`. A value a migration converted passes.
 */
function checkRetypedValues(oldSchema, schema, instance, ctx, where, renames) {
    if (!oldSchema)
        return;
    for (const prop of schema.properties) {
        if (prop.constraints.__generated === true || !isOwnProperty(prop))
            continue;
        const old = oldSchema.properties.find((p) => p.name === prop.name);
        const isArray = prop.constraints.is_array === true;
        if (!old || ((renames?.get(old.type) ?? old.type) === prop.type && (old.constraints.is_array === true) === isArray))
            continue;
        const value = instance[prop.name];
        if (value === null || value === undefined)
            continue;
        const resolved = resolveType(prop.type, ctx);
        const fits = (v) => {
            if (resolved.kind !== "scalar")
                return false;
            switch (resolved.base) {
                case "string":
                    return typeof v === "string";
                case "number":
                    return typeof v === "number" && Number.isFinite(v);
                case "integer":
                    return typeof v === "number" && Number.isInteger(v);
                case "boolean":
                    return typeof v === "boolean";
                default:
                    return true;
            }
        };
        const ok = isArray ? Array.isArray(value) && value.every(fits) : !Array.isArray(value) && fits(value);
        if (!ok) {
            throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance's "${prop.name}" does not fit its new type "${prop.type}"${isArray ? " (an array)" : ""}`);
        }
    }
}
// ---------------------------------------------------------------------------
// Import — see `docs/datasets.md`, Imports
// ---------------------------------------------------------------------------
async function datasetRef(scope, locator) {
    const { impl, rest } = resolveImpl(scope, locator);
    if (!(await impl.datasetExists(rest)))
        throw modelError("dataset_not_found", `no dataset at "${locator}"`);
    return { impl, rest, locator };
}
/**
 * Whether the dataset at `importedLocator` can be imported into the one at
 * `locator`. `canImport` is false for a dataset imported into itself, a back
 * loop, an import already there at other data versions, a nested import both
 * datasets hold at other data versions, and modules that cannot join: two
 * versions of one module, or a set that does not build. Throws
 * `unknown_persistent_format` and `dataset_not_found`.
 */
async function checkImportIn(scope, locator, importedLocator) {
    const importer = await datasetRef(scope, locator);
    const imported = await datasetRef(scope, importedLocator);
    return (await planImport(importer, imported)).result;
}
/**
 * Imports the dataset at `importedLocator` into the one at `locator` and
 * returns the new import, or the existing one when it is already imported at
 * the same data versions. Its instances are copied under a new namespace, its
 * modules join the dataset's and its imports are flattened. Bumps
 * `data_minor_version`; observers get a reset. Throws
 * `unknown_persistent_format`, `dataset_not_found`, and `cannot_import` when
 * `checkImport` finds the import impossible.
 */
async function createImportIn(scope, locator, importedLocator) {
    const importer = await datasetRef(scope, locator);
    const imported = await datasetRef(scope, importedLocator);
    const { record, changed } = await withLock(importer.impl, importer.rest, async () => {
        const done = await performImport(importer, imported);
        if (done.changed)
            await bumpVersion(importer.impl, importer.rest, "data_minor_version");
        return done;
    });
    if (changed)
        notifyObservable(scope, locator, { kind: "reset" });
    return record;
}
/**
 * Removes import `importKey` from the dataset at `locator`, with its
 * instances, and returns it. A relation of the dataset's own instances to a
 * removed instance is cleared. The modules it brought stay. Bumps
 * `data_minor_version`; observers get a reset. Throws
 * `unknown_persistent_format`, `dataset_not_found` and `key_not_found`.
 */
async function removeImportIn(scope, locator, importKey) {
    const ref = await datasetRef(scope, locator);
    const record = await withLock(ref.impl, ref.rest, async () => {
        const removed = await performRemoveImport(ref, importKey);
        await bumpVersion(ref.impl, ref.rest, "data_minor_version");
        return removed;
    });
    notifyObservable(scope, locator, { kind: "reset" });
    return record;
}
/**
 * Realigns import `importKey` of the dataset at `locator` with its dataset:
 * new instances are copied, changed ones overwritten, removed ones deleted,
 * and a relation of the dataset's own instances to a removed one is cleared,
 * reported in `updated-before` and `updated-after`. The import records the
 * data versions it reached. Bumps `data_minor_version` when anything changed;
 * observers get a reset then. Throws `unknown_persistent_format`,
 * `dataset_not_found`, `key_not_found`, and `import_not_upgraded` when the
 * imported dataset uses another version of a module the dataset uses.
 */
async function refreshImportIn(scope, locator, importKey) {
    const ref = await datasetRef(scope, locator);
    const resolveRef = (l) => ({ ...resolveImpl(scope, l), locator: l });
    const { result, changed } = await withLock(ref.impl, ref.rest, async () => {
        const done = await performRefreshImport(ref, resolveRef, importKey);
        if (done.changed)
            await bumpVersion(ref.impl, ref.rest, "data_minor_version");
        return done;
    });
    if (changed)
        notifyObservable(scope, locator, { kind: "reset" });
    return result;
}
// ---------------------------------------------------------------------------
// Model Upgrade — createUpgradeLocator/queryUpgradeLocator/checkUpgrade/
// upgradeDataset; see `docs/model-upgrade.md`.
// `schema`/`scalar_type` are created or changed only through
// runCommand/runScript against an upgrade locator created here, like any other
// instance; see modelUpgrade.ts's `runSchemaCommand`, wired into command.ts's
// engine.
// ---------------------------------------------------------------------------
let upgradeLocatorCounter = 0;
function newUpgradeRest(rest) {
    upgradeLocatorCounter += 1;
    return `${rest}::upgrade::${Date.now()}::${upgradeLocatorCounter}`;
}
/**
 * Creates a temporary dataset holding a copy of `locator`'s current model
 * (schemas + scalar types, not data) and returns its locator. Every
 * subsequent `schema`/`scalar_type` change is made against *that* locator via
 * `runCommand`/`runScript` — never against `locator` itself, see
 * command.ts's `not_upgrade_locator` gating.
 */
async function createUpgradeLocatorIn(scope, locator) {
    const { impl, rest } = resolveImpl(scope, locator);
    if (!(await impl.datasetExists(rest)))
        throw modelError("dataset_not_found", `no dataset at "${locator}"`);
    const info = (await impl.getDataset(rest));
    const upgradeRest = newUpgradeRest(rest);
    await impl.createDataset(upgradeRest, `${String(info.name)} (upgrade)`);
    const schemaSnapshot = {};
    for (const raw of await impl.listInstances(rest, "schema", SCHEMA_ROLES)) {
        const s = raw;
        schemaSnapshot[s.name] = s;
        await impl.putInstance(upgradeRest, "schema", s.name, raw, SCHEMA_ROLES);
    }
    const scalarSnapshot = {};
    for (const raw of await impl.listInstances(rest, "scalar_type", NO_ROLES)) {
        const st = raw;
        scalarSnapshot[st.name] = st;
        await impl.putInstance(upgradeRest, "scalar_type", st.name, raw, NO_ROLES);
    }
    await setUpgradeSnapshot(impl, upgradeRest, { schemas: schemaSnapshot, scalar_types: scalarSnapshot });
    // Import isn't implemented yet (see scaffoldplan.md) — every upgrade locator
    // is for the local model today, so `namespace` is always "".
    await setUpgradeMarker(impl, upgradeRest, { source_locator: locator, namespace: "" });
    const { formatName } = splitLocator(locator);
    return `${formatName}:${upgradeRest}`;
}
async function requireUpgradeLocator(scope, upgradeLocator) {
    const { impl, rest } = resolveImpl(scope, upgradeLocator);
    if (!(await impl.datasetExists(rest)))
        throw modelError("dataset_not_found", `no dataset at "${upgradeLocator}"`);
    const marker = await getUpgradeMarker(impl, rest);
    if (!marker)
        throw modelError("not_upgrade_locator", `"${upgradeLocator}" is not an upgrade locator`);
    return { impl, rest, marker };
}
/**
 * Returns the model changes recorded in `upgradeLocator` so far, structured
 * as a `CommandResult`: `before`/`after` hold every added/modified/removed
 * `schema`/`scalar_type` (an addition has no `before` entry, a removal no
 * `after` entry — the two arrays aren't index-parallel here, unlike an
 * ordinary command's, since a batch of model edits is inherently mixed-kind).
 * `cascade-deleted` holds schemas that weren't themselves edited but
 * transitively `extends` one that was — "considered as deleted", per
 * packages/core/docs/spec/meta-model.md#model-upgrade.
 *
 * `source_locator` and `namespace` are the marker's own, so an upgrade
 * locator identifies the dataset it was created for on its own terms: a
 * caller holding nothing but the locator — one left on disk by an earlier
 * process, say — recovers that dataset from here rather than having to
 * remember it from the `createUpgradeLocator` call.
 */
async function queryUpgradeLocatorIn(scope, upgradeLocator) {
    const { impl, rest, marker } = await requireUpgradeLocator(scope, upgradeLocator);
    const diff = await computeModelDiff(impl, rest);
    const before = [];
    const after = [];
    for (const entry of [...diff.changed, ...diff.deleted]) {
        if (entry.before !== null)
            before.push(cloneUpgrade(entry.before));
        if (entry.after !== null)
            after.push(cloneUpgrade(entry.after));
    }
    const cascadeDeleted = diff.cascadeDeleted.map((entry) => cloneUpgrade(entry.before));
    return {
        source_locator: marker.source_locator,
        namespace: marker.namespace,
        commandResult: { before, after, "cascade-deleted": cascadeDeleted, "updated-before": [], "updated-after": [] },
    };
}
/**
 * Whether retargeting a relation from `oldType` to `newType` widens it — that
 * is, whether `newType` is an ancestor of `oldType` through `extends`. A value
 * stored against `oldType` is an instance of it or of a schema extending it,
 * so it is an instance of each of `oldType`'s own ancestors as well. Both a
 * narrowing and a move to an unrelated schema read as false.
 */
function widensRelation(oldType, newType, ctx) {
    const seen = new Set([oldType]);
    let current = ctx.resolveSchema(oldType)?.extends ?? null;
    while (current !== null && !seen.has(current)) {
        if (current === newType)
            return true;
        seen.add(current);
        current = ctx.resolveSchema(current)?.extends ?? null;
    }
    return false;
}
/**
 * Classifies every existing instance of a modified schema as either
 * automatically upgradeable (a backfill on added/removed properties is
 * enough) or not (`modifiedSchema`), per packages/core/docs/spec/meta-model.md#model-upgrade's
 * "Automatic upgrade": "a change that can never invalidate an already-stored
 * value is compatible; a change that could turn an existing stored value into
 * something violating the new schema is not." What exactly counts is "left to
 * implementation" there — this implementation's rule:
 * - a property added with a scalar type is always compatible (every scalar
 *   type resolves *some* default, authored or the base type's own);
 * - a property added as a mandatory relation is never compatible (there is no
 *   value to invent for an existing instance);
 * - a removed property is always compatible (dropped on backfill);
 * - a relation retargeted to an ancestor of its old target — a widening — is
 *   compatible: every stored value is an instance of the old target, so it is
 *   an instance of every schema that one extends, and the retarget alone can
 *   never invalidate it. The instance still counts as touched, so the backfill
 *   rewrites it and whatever a format derives from the target schema (a link's
 *   path, say) is rewritten with it;
 * - any other change of `type`, and any change of relation shape (array-ness),
 *   is incompatible outright rather than inspected value by value: a narrowing
 *   or a sideways retarget can't be safely value-checked without resolving the
 *   other side's instances too, out of scope for a first pass;
 * - a property whose scalar constraints changed (enum, pattern, min/max, ...)
 *   is compatible for instances whose *current* stored value still validates
 *   against the new definition, incompatible otherwise.
 * An instance untouched by any of the above (no added/removed property, no
 * common property whose constraints actually differ) isn't reported at all —
 * it needs no upgrade.
 */
function classifySchemaInstances(oldSchema, newSchema, instances, ctx) {
    // the properties an extension adds are stored in the instance of the extension, not in these instances
    const oldProps = new Map(oldSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
    const newProps = new Map(newSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
    const added = [...newProps.keys()].filter((n) => !oldProps.has(n));
    const removed = [...oldProps.keys()].filter((n) => !newProps.has(n));
    const common = [...newProps.keys()].filter((n) => oldProps.has(n) && JSON.stringify(oldProps.get(n)) !== JSON.stringify(newProps.get(n)));
    const autoUpdate = [];
    const modifiedSchema = [];
    for (const raw of instances) {
        const instance = raw;
        let touched = removed.length > 0;
        let incompatible = false;
        for (const name of added) {
            const prop = newProps.get(name);
            touched = true;
            try {
                const resolved = resolveType(prop.type, ctx);
                if (resolved.kind === "relation" && prop.constraints.mandatory === true)
                    incompatible = true;
            }
            catch {
                incompatible = true; // e.g. a type this pass's ctx can't resolve — safe default
            }
        }
        for (const name of common) {
            const oldProp = oldProps.get(name);
            const newProp = newProps.get(name);
            let resolvedOld;
            let resolvedNew;
            try {
                resolvedOld = resolveType(oldProp.type, ctx);
                resolvedNew = resolveType(newProp.type, ctx);
            }
            catch {
                incompatible = true;
                continue;
            }
            const currentValue = instance[name];
            const isArrayOld = oldProp.constraints.is_array === true;
            const isArrayNew = newProp.constraints.is_array === true;
            if (resolvedOld.kind === "relation" || resolvedNew.kind === "relation") {
                const retargeted = oldProp.type !== newProp.type;
                if (resolvedOld.kind !== resolvedNew.kind ||
                    isArrayOld !== isArrayNew ||
                    (retargeted && !widensRelation(oldProp.type, newProp.type, ctx))) {
                    incompatible = true;
                    continue;
                }
                if (retargeted)
                    touched = true;
                if (newProp.constraints.mandatory === true) {
                    const empty = isArrayNew ? !Array.isArray(currentValue) || currentValue.length === 0 : currentValue === null || currentValue === undefined;
                    if (empty)
                        incompatible = true;
                }
                continue;
            }
            if (resolvedOld.kind === "map" && resolvedNew.kind === "map" && oldProp.type === newProp.type) {
                // the same map type: the stored maps keep their shape, only the new constraints can reject them
                touched = true;
                try {
                    validateMapValue(name, resolvedNew, newProp.constraints, currentValue);
                }
                catch {
                    incompatible = true;
                }
                continue;
            }
            if (oldProp.type !== newProp.type || resolvedNew.kind !== "scalar") {
                incompatible = true;
                continue;
            }
            touched = true;
            const eff = { ...resolvedNew.constraints, ...newProp.constraints };
            try {
                if (isArrayNew) {
                    if (requiresDistinct(newProp.constraints))
                        assertDistinct(name, Array.isArray(currentValue) ? currentValue : []);
                    for (const v of Array.isArray(currentValue) ? currentValue : [])
                        validateScalarValue(name, resolvedNew.base, v, eff);
                }
                else {
                    validateScalarValue(name, resolvedNew.base, currentValue, eff);
                }
            }
            catch {
                incompatible = true;
            }
        }
        if (incompatible) {
            modifiedSchema.push(cloneUpgrade(raw));
        }
        else if (touched) {
            autoUpdate.push(cloneUpgrade(raw));
        }
    }
    return { autoUpdate, modifiedSchema };
}
/**
 * Analyses the data in the dataset at `locator` against the modified model
 * held in `upgradeLocator`. See `classifySchemaInstances` above for what
 * counts as automatic.
 */
async function checkUpgradeIn(scope, locator, upgradeLocator) {
    const { impl, rest } = resolveImpl(scope, locator);
    if (!(await impl.datasetExists(rest)))
        throw modelError("dataset_not_found", `no dataset at "${locator}"`);
    const { impl: upgradeImpl, rest: upgradeRest } = await requireUpgradeLocator(scope, upgradeLocator);
    const diff = await computeModelDiff(upgradeImpl, upgradeRest);
    // Resolve property types against the upgrade dataset's model, not the real
    // dataset's current (pre-upgrade) one — a property added in this same
    // upgrade batch may reference a scalar_type also newly added in it, which
    // the real dataset doesn't know about yet. Matches upgradeDataset's own
    // backfill below, which resolves against the same upgrade resolvers.
    const resolvers = await loadResolvers(upgradeImpl, upgradeRest);
    const autoUpdate = [];
    const modifiedSchema = [];
    const lostSchema = [];
    const deletedSchemaEntries = new Map([...diff.deleted, ...diff.cascadeDeleted].filter((e) => e.kind === "schema").map((e) => [e.name, e]));
    for (const [name, entry] of deletedSchemaEntries) {
        // Existing instances are still stored under the pre-deletion shape — roles
        // come from the snapshot's before-schema, the only one that still exists.
        const oldSchema = entry.before;
        const roles = oldSchema ? derivePropertyRoles(oldSchema) : NO_ROLES;
        for (const instance of await impl.listInstances(rest, name, roles))
            lostSchema.push(cloneUpgrade(instance));
    }
    for (const entry of diff.changed) {
        if (entry.kind !== "schema" || entry.before === null || entry.after === null)
            continue; // pure additions: nothing existing to check
        const oldSchema = entry.before;
        const newSchema = entry.after;
        const instances = await impl.listInstances(rest, entry.name, derivePropertyRoles(oldSchema));
        const classified = classifySchemaInstances(oldSchema, newSchema, instances, resolvers.ctx);
        autoUpdate.push(...classified.autoUpdate);
        modifiedSchema.push(...classified.modifiedSchema);
    }
    return { autoUpdate, modifiedSchema, lostSchema };
}
function backfillInstance(oldSchema, newSchema, instance, ctx, datasetValue) {
    const oldProps = new Set(oldSchema.properties.filter(isOwnProperty).map((p) => p.name));
    const newProps = new Map(newSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
    const added = [...newProps.keys()].filter((n) => !oldProps.has(n));
    const removed = [...oldProps].filter((n) => !newProps.has(n));
    if (added.length === 0 && removed.length === 0)
        return null;
    const result = { ...instance };
    for (const name of removed)
        delete result[name];
    for (const name of added) {
        const prop = newProps.get(name);
        const resolved = resolveType(prop.type, ctx);
        // `newSchema` is what a backfilled property belongs to, so `${this.schema...}`
        // in its default_value reads the schema the property was added to.
        result[name] = computePropertyValue(prop, false, undefined, resolved, result, newSchema, datasetValue);
    }
    return result;
}
/**
 * Applies every automatic change recorded in `upgradeLocator` to the dataset
 * at `locator`: backfills every instance `checkUpgrade` would put in
 * `autoUpdate`, replaces/removes the changed `schema`/`scalar_type`
 * definitions, and bumps `model_minor_version` (plus `data_minor_version` if
 * any instance was actually touched). Rejects outright — `incompatible_upgrade`
 * — if `checkUpgrade` would report any `modifiedSchema`/`lostSchema` entries,
 * per packages/core/docs/spec/meta-model.md#model-upgrade's "If the change is
 * incompatible, it is rejected." See `docs/model-upgrade.md` and the
 * `incompatible_upgrade` doc comment of `ErrorCode`.
 */
async function upgradeDatasetIn(scope, locator, upgradeLocator) {
    const { impl, rest } = resolveImpl(scope, locator);
    if (!(await impl.datasetExists(rest)))
        throw modelError("dataset_not_found", `no dataset at "${locator}"`);
    const { impl: upgradeImpl, rest: upgradeRest, marker } = await requireUpgradeLocator(scope, upgradeLocator);
    if (marker.source_locator !== locator) {
        throw modelError("not_upgrade_locator", `"${upgradeLocator}" was not created for "${locator}"`);
    }
    const check = await checkUpgradeIn(scope, locator, upgradeLocator);
    if (check.modifiedSchema.length > 0 || check.lostSchema.length > 0) {
        throw modelError("incompatible_upgrade", `upgrade rejected: ${check.modifiedSchema.length} instance(s) with a modified schema and ${check.lostSchema.length} instance(s) with a lost schema — resolve outside the modelling language first`);
    }
    const diff = await computeModelDiff(upgradeImpl, upgradeRest);
    const upgradeResolvers = await loadResolvers(upgradeImpl, upgradeRest);
    // the rules of the new model are declared against all of it
    validateRules(upgradeResolvers.schemas, upgradeResolvers.ctx);
    const datasetValue = await impl.getDataset(rest);
    // every write is captured, so a breach of a rule undoes the upgrade as a whole
    const resolversBefore = await loadResolvers(impl, rest);
    const captured = { id: "upgrade", depth: 1, delta: new Map(), versionsAtBegin: {} };
    const writer = wrapForDeltaCapture(impl, locator, new Map([[locator, captured]]), async () => resolversBefore);
    const before = [];
    const after = [];
    for (const entry of diff.changed) {
        if (entry.kind !== "schema" || entry.before === null || entry.after === null)
            continue;
        const oldSchema = entry.before;
        const newSchema = entry.after;
        const keyProp = keyPropertyName(newSchema);
        if (!keyProp)
            continue; // embedded — never a command target, nothing stored under its own name
        // Reading pre-backfill instances: they're still stored under the old
        // shape. Writing backfilled instances: they now conform to the new one.
        const oldRoles = derivePropertyRoles(oldSchema);
        const newRoles = derivePropertyRoles(newSchema);
        for (const raw of await impl.listInstances(rest, entry.name, oldRoles)) {
            const backfilled = backfillInstance(oldSchema, newSchema, raw, upgradeResolvers.ctx, datasetValue);
            if (!backfilled)
                continue;
            before.push(cloneUpgrade(raw));
            await writer.putInstance(rest, entry.name, backfilled[keyProp], backfilled, newRoles);
            after.push(cloneUpgrade(backfilled));
        }
    }
    for (const entry of [...diff.changed, ...diff.deleted]) {
        // entry.kind is "schema"/"scalar_type" here — writing the definition
        // itself back into the real dataset's model store, so the roles are the
        // `schema` meta-schema's own, never a data schema's.
        if (entry.after !== null) {
            await writer.putInstance(rest, entry.kind, entry.name, entry.after, entry.kind === "schema" ? SCHEMA_ROLES : NO_ROLES);
        }
        else {
            try {
                await writer.deleteInstance(rest, entry.kind, entry.name);
            }
            catch {
                // already gone — nothing left to remove
            }
        }
    }
    // Cascade-deleted entries (extending a modified/deleted schema) are only
    // ever "considered as deleted" for reporting — their own stored definition
    // didn't change, so nothing is written back for them here.
    // an extension added to a populated dataset lacks an instance for each instance it extends
    const createdExtensions = await ensureExtensionInstances(writer, rest, upgradeResolvers, datasetValue);
    // the declared rules hold on every instance under the new model: an upgrade that breaks one is refused
    const violations = await evaluateRules(impl, rest, await loadResolvers(impl, rest), "all");
    if (violations.length > 0) {
        await applyEntries(impl, rest, resolversBefore, [...captured.delta.values()], true);
        throw ruleViolationError(violations, "the upgrade");
    }
    const patch = { updated_at: new Date().toISOString() };
    const info = (await impl.getDataset(rest));
    patch.model_minor_version = (typeof info.model_minor_version === "number" ? info.model_minor_version : 0) + 1;
    if (after.length > 0 || createdExtensions > 0) {
        patch.data_minor_version = (typeof info.data_minor_version === "number" ? info.data_minor_version : 0) + 1;
    }
    await impl.updateDataset(rest, patch);
    // The upgrade locator has done its job — its snapshot/marker and the model
    // copy it held were only ever scratch for this round-trip. Leaving it
    // around after a successful upgrade is pure leftover: invisible for an
    // in-memory format (a dangling entry in a module-scoped registry) but a
    // real orphaned dataset — a folder on disk, for a file-backed format like
    // `obsidian` — otherwise.
    await upgradeImpl.deleteDataset(upgradeRest);
    return { before, after, "cascade-deleted": [], "updated-before": [], "updated-after": [] };
}
// ---------------------------------------------------------------------------
// Commands and scripts
// ---------------------------------------------------------------------------
function isNoopDatasetRename(command, result) {
    if (command.schema !== "dataset" || command.kind !== "update")
        return false;
    if (result.before.length === 0 || result.after.length === 0)
        return false;
    return result.before[0].name === result.after[0].name;
}
/**
 * Runs one command against the dataset at `locator` and returns its result; a command that writes data bumps the data minor version.
 * Throws `unknown_persistent_format`, `dataset_not_found`, `not_upgrade_locator`, `upgrade_locator`, and any Command or Filter exception.
 * See `docs/commands.md`.
 */
async function runCommandIn(scope, locator, command) {
    const { impl, rest } = resolveImpl(scope, locator);
    const resolved = resolveCommandForm(command);
    return withLock(impl, rest, async () => {
        const resolvers = await loadResolvers(impl, rest);
        const result = await runChecked(impl, rest, locator, resolvers, (checked) => runCommandEngine(checked, rest, resolved, resolvers));
        if (resolved.kind !== "query" && !isModelSchema(resolved.schema) && !isNoopDatasetRename(resolved, result))
            await bumpVersion(impl, rest, "data_minor_version");
        return result;
    });
}
/**
 * Runs `fn`, the writes of a command or a script run outside a transaction,
 * as a transaction of its own (see Rules, *When rules are checked*): through
 * `impl` wrapped to capture what it writes, the declared rules are evaluated
 * on that delta once `fn` is done, and a breach undoes every write and throws
 * `rule_violation`. A model without any rule runs `fn` on `impl` directly.
 */
async function runChecked(impl, rest, locator, resolvers, fn) {
    if (!modelHasRules(resolvers))
        return fn(impl);
    const state = { id: "implicit", depth: 1, delta: new Map(), versionsAtBegin: {} };
    const checked = wrapForDeltaCapture(impl, locator, new Map([[locator, state]]), async () => resolvers);
    const result = await fn(checked);
    const entries = [...state.delta.values()];
    const violations = entries.length === 0 ? [] : await evaluateRules(impl, rest, resolvers, entries);
    if (violations.length > 0) {
        await applyEntries(impl, rest, resolvers, entries, true);
        throw ruleViolationError(violations, "the command");
    }
    return result;
}
/**
 * Runs the commands of `script` in order against the dataset at `locator` and returns the result of the last one;
 * a command names its result with `as` for later placeholders. Throws what `runCommand` throws, and `unknown_reference`.
 */
async function runScriptIn(scope, locator, script) {
    const { impl, rest } = resolveImpl(scope, locator);
    const resolvedCommands = script.commands.map((c) => resolveCommandForm(c));
    return withLock(impl, rest, async () => {
        const resolvers = await loadResolvers(impl, rest);
        const resolvedScript = { commands: resolvedCommands };
        const result = await runChecked(impl, rest, locator, resolvers, (checked) => runScriptEngine(checked, rest, resolvedScript, async () => resolvers));
        if (resolvedCommands.some((c) => c.kind !== "query" && !isModelSchema(c.schema)))
            await bumpVersion(impl, rest, "data_minor_version");
        return result;
    });
}
/**
 * Opens a `ScriptSession` against `locator` — the incremental counterpart to
 * `runScript` above, for a caller (today: `@scfloworg/repl`) that wants to
 * run one `ScriptCommand` at a time, over an open-ended period, rather than a
 * complete `Script` in one call. See script.ts's `createScriptSession`.
 *
 * `resolvers` (schemas/scalar_types) are loaded once, when the session opens
 * — a model change on this same locator is not picked up by later `run()`
 * calls on this session. A caller that needs a fresh model opens a fresh
 * session (the REPL's `:new`/`:use` does).
 *
 * Unlike `runScript`'s single bump for the whole script, each `run()` call
 * here bumps `data_minor_version` on its own if it wasn't a `query` — every
 * separately-typed command is its own change, not a batch.
 */
async function createScriptSessionIn(scope, locator) {
    const { impl, rest } = resolveImpl(scope, locator);
    const resolvers = await loadResolvers(impl, rest);
    // each run is a transaction of its own: its writes go through the capture of the current run
    let current = impl;
    const through = new Proxy(impl, {
        get: (_target, name) => {
            const value = Reflect.get(current, name);
            return typeof value === "function" ? value.bind(current) : value;
        },
    });
    const session = await createScriptSessionEngine(through, rest, async () => resolvers);
    return {
        variables: session.variables,
        run(scriptCommand) {
            return withLock(impl, rest, async () => {
                const result = await runChecked(impl, rest, locator, resolvers, async (checked) => {
                    current = checked;
                    try {
                        return await session.run(scriptCommand);
                    }
                    finally {
                        current = impl;
                    }
                });
                if (scriptCommand.kind !== "query" && !isModelSchema(scriptCommand.schema))
                    await bumpVersion(impl, rest, "data_minor_version");
                return result;
            });
        },
    };
}
// ---------------------------------------------------------------------------
// Observable notifications — kept by the engine scope, independent of
// any ApiSession. Keyed by locator alone; a listener may register before a
// dataset exists at that locator, or after one has been deleted, and stays
// registered. Survives restoreDataset (an Open), not just set up after one.
// ---------------------------------------------------------------------------
/**
 * Registers `listener` for the changes of `observable` schemas at `locator`, independent of any session, and returns the function that unregisters it.
 * The registration may precede the dataset. See `docs/observability.md`.
 */
function subscribeObservableIn(scope, locator, listener) {
    let listeners = scope.listeners.get(locator);
    if (!listeners) {
        listeners = new Set();
        scope.listeners.set(locator, listeners);
    }
    listeners.add(listener);
    return () => {
        const current = scope.listeners.get(locator);
        if (current) {
            current.delete(listener);
            if (current.size === 0)
                scope.listeners.delete(locator);
        }
    };
}
function notifyObservable(scope, locator, change) {
    const listeners = scope.listeners.get(locator);
    if (!listeners || listeners.size === 0)
        return;
    for (const listener of listeners) {
        try {
            listener(change);
        }
        catch {
            // Listener threw — continue notifying others
        }
    }
}
/**
 * Filters a transaction's delta map to only include entries for schemas
 * carrying the `observable` constraint, and adds related-change entries
 * for instances whose `observable`-marked relations point at changed targets
 * Returns the filtered delta in the ObservableDelta format
 * (before/after as `null` rather than `undefined` for create/delete).
 * Dataset changes (schema="dataset", key="dataset") are excluded: a dataset
 * patch is not reported to subscribeObservable.
 */
async function filterObservableDelta(entries, resolvers, impl, rest) {
    const result = [];
    const directlyTouched = new Set();
    // First pass: collect directly-touched entries
    for (const entry of entries) {
        // Exclude dataset changes from observable notifications
        if (entry.schema === "dataset" && entry.key === "dataset")
            continue;
        const schema = resolvers.schemas.get(entry.schema);
        if (!schema || schema.constraints.observable !== true)
            continue;
        const mapKey = `${entry.schema}::${entry.key}`;
        directlyTouched.add(mapKey);
        result.push({
            schema: entry.schema,
            key: entry.key,
            before: entry.before === undefined ? null : entry.before,
            after: entry.after === undefined ? null : entry.after,
        });
    }
    // Second pass: find related-change entries via observable relations
    // Build a map of changed (schema, key) pairs for quick lookup
    const changedTargets = new Map();
    for (const entry of entries) {
        if (!changedTargets.has(entry.schema)) {
            changedTargets.set(entry.schema, new Set());
        }
        changedTargets.get(entry.schema).add(entry.key);
    }
    // For each observable schema with observable relations, check if any
    // instances point at changed targets
    for (const [schemaName, schema] of resolvers.schemas) {
        if (schema.constraints.observable !== true)
            continue;
        // Find observable relation properties on this schema
        const observableRelations = [];
        for (const prop of schema.properties) {
            if (prop.constraints.observable !== true)
                continue;
            const resolved = resolveType(prop.type, resolvers.ctx);
            if (resolved.kind === "relation") {
                observableRelations.push({ propName: prop.name, targetSchema: prop.type });
            }
        }
        if (observableRelations.length === 0)
            continue;
        // Check each instance of this schema
        const keyProp = keyPropertyName(schema);
        if (!keyProp)
            continue;
        const roles = derivePropertyRoles(schema);
        const instances = await impl.listInstances(rest, schemaName, roles);
        for (const raw of instances) {
            const instance = raw;
            const instanceKey = instance[keyProp];
            const mapKey = `${schemaName}::${instanceKey}`;
            // Skip if this instance was directly touched
            if (directlyTouched.has(mapKey))
                continue;
            // Check each observable relation
            for (const { propName, targetSchema } of observableRelations) {
                const relationValue = instance[propName];
                // Check if this relation points at a changed target
                const targetKeys = changedTargets.get(targetSchema);
                if (!targetKeys)
                    continue;
                let pointsAtChangedTarget = false;
                if (typeof relationValue === "string" && targetKeys.has(relationValue)) {
                    pointsAtChangedTarget = true;
                }
                else if (Array.isArray(relationValue)) {
                    for (const key of relationValue) {
                        if (typeof key === "string" && targetKeys.has(key)) {
                            pointsAtChangedTarget = true;
                            break;
                        }
                    }
                }
                if (pointsAtChangedTarget) {
                    // Add a related-change entry with via
                    result.push({
                        schema: schemaName,
                        key: instanceKey,
                        before: cloneUpgrade(instance),
                        after: cloneUpgrade(instance),
                        via: propName,
                    });
                    // Mark as added so we don't add it again for another relation
                    directlyTouched.add(mapKey);
                    break; // Only one via entry per instance
                }
            }
        }
    }
    return result;
}
let transactionIdCounter = 0;
function newTransactionId() {
    transactionIdCounter += 1;
    return `tx_${transactionIdCounter}`;
}
/**
 * One (schema, key) touch's net effect within a still-open transaction —
 * shared by every call site, since delta capture happens once, at the
 * storage layer (see wrapForDeltaCapture below), not per CommandResult
 * shape. A second touch of the same (schema, key) keeps the earliest
 * `before` and the latest `after`; a touch that nets out to no change at
 * all — created then deleted within the same transaction — drops the entry
 * entirely, as `docs/sessions.md` (Delta and revert) states.
 */
function touchDelta(state, schema, key, before, after) {
    const mapKey = `${schema}::${key}`;
    const existing = state.delta.get(mapKey);
    if (existing) {
        existing.after = after;
        if (existing.before === undefined && existing.after === undefined)
            state.delta.delete(mapKey);
    }
    else if (!(before === undefined && after === undefined)) {
        state.delta.set(mapKey, { schema, key, before, after });
    }
}
/**
 * Wraps `impl` so every real `putInstance`/`deleteInstance` call it sees is
 * captured into `locator`'s currently open transaction, if any — checked
 * fresh on every call (`openTx.get(locator)`, not decided once at wrap
 * time), so the same wrapped impl is safe to hand to a long-lived
 * `ScriptSession` whose individual `run()` calls may straddle a transaction
 * being opened or closed in between. This is what makes delta capture
 * generic across whatever produced the write — command.ts's own instance, a
 * cascade delete, detachFromOwner's write to an owner's own field on a
 * completely different schema — rather than tied to one command's own
 * primary schema, per the ApiSession interface's "Transactions and
 * "Transactions and revert" comment above. Every other PersistenceInterface member passes
 * straight through, unwrapped.
 *
 * `getResolversFor` is only needed for `deleteInstance`, to derive the
 * schema's `propertyRoles` for the pre-delete `getInstance` read the same
 * way `applyEntries` does when it later replays this entry — `putInstance`
 * calls always carry their own `propertyRoles` already, so no lookup is
 * needed there.
 */
function wrapForDeltaCapture(impl, locator, openTx, getResolversFor) {
    return {
        name: impl.name,
        supportsTransactions: impl.supportsTransactions,
        areaOf: (rest) => impl.areaOf(rest),
        builtinRestFor: (rest) => impl.builtinRestFor(rest),
        datasetExists: (rest) => impl.datasetExists(rest),
        createDataset: (rest, name) => impl.createDataset(rest, name),
        getDataset: (rest) => impl.getDataset(rest),
        deleteDataset: (rest) => impl.deleteDataset(rest),
        getInstance: (rest, schema, key, propertyRoles) => impl.getInstance(rest, schema, key, propertyRoles),
        listInstances: (rest, schema, propertyRoles) => impl.listInstances(rest, schema, propertyRoles),
        async updateDataset(rest, patch) {
            const state = openTx.get(locator);
            if (!state) {
                return impl.updateDataset(rest, patch);
            }
            // Only capture name changes in the delta - versions/timestamps are
            // bumped by the engine and must move forward on revert, not restore
            // old values
            const patchObj = patch;
            if (Object.prototype.hasOwnProperty.call(patchObj, "name")) {
                const current = (await impl.getDataset(rest));
                const currentName = current.name;
                const result = await impl.updateDataset(rest, patch);
                const resultObj = result;
                const newName = resultObj.name;
                // Only record a delta if the name actually changed
                if (currentName !== newName) {
                    touchDelta(state, "dataset", "dataset", { name: currentName }, { name: newName });
                }
                return result;
            }
            // Version-only patch (no name change) - no delta entry
            return impl.updateDataset(rest, patch);
        },
        async putInstance(rest, schema, key, instance, propertyRoles) {
            const state = openTx.get(locator);
            if (!state) {
                await impl.putInstance(rest, schema, key, instance, propertyRoles);
                return;
            }
            const existing = await impl.getInstance(rest, schema, key, propertyRoles);
            await impl.putInstance(rest, schema, key, instance, propertyRoles);
            touchDelta(state, schema, key, existing === null ? undefined : cloneUpgrade(existing), cloneUpgrade(instance));
        },
        async deleteInstance(rest, schema, key) {
            const state = openTx.get(locator);
            if (!state) {
                await impl.deleteInstance(rest, schema, key);
                return;
            }
            const resolvers = await getResolversFor();
            const schemaObj = resolvers.schemas.get(schema);
            const propertyRoles = schemaObj ? derivePropertyRoles(schemaObj) : {};
            const existing = await impl.getInstance(rest, schema, key, propertyRoles);
            await impl.deleteInstance(rest, schema, key);
            touchDelta(state, schema, key, existing === null ? undefined : cloneUpgrade(existing), undefined);
        },
    };
}
/**
 * Applies the before-state (`useBefore: true`) or the after-state
 * (`useBefore: false`) of a set of delta entries directly against `impl`.
 * Replays raw `putInstance`/`deleteInstance` calls, never the original
 * Command: replaying the Command could re-validate against a model that has
 * since moved on, or re-trigger side effects already accounted for in the
 * captured delta. Dataset changes (schema="dataset", key="dataset") go
 * through `updateDataset` with the name only: versions and timestamps are
 * bumped by the engine and always move forward. A rollback passes the
 * UNWRAPPED PersistenceInterface so the replay is not captured; `revert`
 * passes the delta-capturing wrapper so the revert joins its transaction's
 * delta.
 */
async function applyEntries(impl, rest, resolvers, entries, useBefore) {
    for (const entry of entries) {
        if (entry.schema === "dataset" && entry.key === "dataset") {
            // Dataset singleton: replay via updateDataset with just the name field
            // (versions/timestamps are bumped by the engine, not restored)
            const value = useBefore ? entry.before : entry.after;
            if (value !== undefined) {
                const valueObj = value;
                await impl.updateDataset(rest, { name: valueObj.name });
            }
            continue;
        }
        const value = useBefore ? entry.before : entry.after;
        if (value === undefined) {
            try {
                await impl.deleteInstance(rest, entry.schema, entry.key);
            }
            catch {
                // Already gone — nothing left to delete.
            }
        }
        else {
            const schemaObj = resolvers.schemas.get(entry.schema);
            await impl.putInstance(rest, entry.schema, entry.key, value, schemaObj ? derivePropertyRoles(schemaObj) : {});
        }
    }
}
const ZERO_VERSIONS = {
    model_major_version: 0,
    model_minor_version: 0,
    data_major_version: 0,
    data_minor_version: 0,
};
/** The dataset's four version numbers, all `0` when no dataset exists at `rest`. */
async function readVersions(impl, rest) {
    if (!(await impl.datasetExists(rest)))
        return { ...ZERO_VERSIONS };
    const info = (await impl.getDataset(rest));
    const num = (v) => (typeof v === "number" ? v : 0);
    return {
        model_major_version: num(info.model_major_version),
        model_minor_version: num(info.model_minor_version),
        data_major_version: num(info.data_major_version),
        data_minor_version: num(info.data_minor_version),
    };
}
const VERSION_FIELDS = ["model_major_version", "model_minor_version", "data_major_version", "data_minor_version"];
function sameVersions(a, b) {
    return VERSION_FIELDS.every((field) => a[field] === b[field]);
}
function asObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function deepFreeze(value) {
    if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value))
            deepFreeze(child);
    }
    return value;
}
const DELTA_FORMAT = 1;
/**
 * The opaque delta of a transaction: its net entries, and the versions the
 * dataset has once the transaction is finalized. An entry omits `before` for
 * an instance the transaction created and `after` for one it deleted, so the
 * delta survives a JSON round trip.
 */
function encodeDelta(entries, versions) {
    const encoded = entries.map((e) => {
        const entry = { schema: e.schema, key: e.key };
        if (e.before !== undefined)
            entry.before = cloneUpgrade(e.before);
        if (e.after !== undefined)
            entry.after = cloneUpgrade(e.after);
        return entry;
    });
    const delta = { format: DELTA_FORMAT, versions: { ...versions }, entries: encoded };
    return deepFreeze(delta);
}
/** Reads back what `encodeDelta` produced; anything else throws `invalid_delta`. The entries it returns are fresh copies. */
function decodeDelta(delta) {
    const invalid = () => modelError("invalid_delta", "the value is not a delta returned by prepareTransaction");
    const obj = asObject(delta);
    const versionsObj = obj ? asObject(obj.versions) : null;
    if (!obj || obj.format !== DELTA_FORMAT || !versionsObj || !Array.isArray(obj.entries))
        throw invalid();
    const versions = { ...ZERO_VERSIONS };
    for (const field of VERSION_FIELDS) {
        const n = versionsObj[field];
        if (typeof n !== "number")
            throw invalid();
        versions[field] = n;
    }
    const entries = [];
    for (const raw of obj.entries) {
        const e = asObject(raw);
        if (!e || typeof e.schema !== "string" || typeof e.key !== "string")
            throw invalid();
        const hasBefore = e.before !== undefined;
        const hasAfter = e.after !== undefined;
        if (!hasBefore && !hasAfter)
            throw invalid();
        if ((hasBefore && !asObject(e.before)) || (hasAfter && !asObject(e.after)))
            throw invalid();
        entries.push({
            schema: e.schema,
            key: e.key,
            before: hasBefore ? cloneUpgrade(e.before) : undefined,
            after: hasAfter ? cloneUpgrade(e.after) : undefined,
        });
    }
    return { versions, entries };
}
/**
 * Creates an `ApiSession`. Caching: the first call against a given
 * `locator`, through any method below, loads and keeps that locator's
 * `Resolvers` for the life of the session; every later call against the same
 * `locator`, through this same session, reuses them — including a
 * `ScriptSession` this session opens later, or a `runCommand`/`runScript`
 * call made in between two of that `ScriptSession`'s `run()` calls. Each
 * entry carries the `model_major_version`/`model_minor_version` pair it was
 * loaded under, and every call that uses the model compares it with the
 * dataset's current pair first, reloading when they differ: a model change
 * made by another session, caller or upgrade is seen by the next call, at the
 * cost of one dataset read. `invalidate` drops an entry at once for a caller
 * that makes the change itself.
 *
 * The cache is a `Map<locator, Promise<CachedModel>>` rather than a map of
 * plain values so that two calls against the same locator
 * arriving before the first `loadResolvers` has resolved still share the one
 * in-flight load instead of racing to start a second.
 *
 * Every method below that touches storage or transaction state runs through
 * `serialize`, the per-locator queue of the spec's "SESSION QUEUE": each such
 * call waits for any earlier one against the same locator to settle before
 * it starts, and a failed call does not stop the queue. This covers a caller
 * that does not await one call before making the next, `invalidate`'s
 * unawaited rollback, and the session's own `queryDataset`/`dumpDataset`/
 * `deleteDataset`, which would otherwise read or act on an intermediate
 * state.
 */
function createApiSessionIn(scope) {
    const resolversCache = new Map();
    const openTx = new Map();
    const pending = new Map();
    async function modelVersionsOf(impl, rest) {
        const info = (await impl.getDataset(rest));
        return `${info.model_major_version}.${info.model_minor_version}`;
    }
    // The versions are read before the model, so a change landing in between
    // leaves the entry stamped with the older pair and the next call reloads it.
    async function loadModel(impl, rest) {
        const modelVersions = await modelVersionsOf(impl, rest);
        return { modelVersions, resolvers: await loadResolvers(impl, rest) };
    }
    async function getResolvers(impl, rest, locator) {
        let cached = resolversCache.get(locator);
        if (!cached) {
            cached = loadModel(impl, rest);
            resolversCache.set(locator, cached);
        }
        return (await cached).resolvers;
    }
    /**
     * Drops `locator`'s cached model when the dataset's model versions are no
     * longer the pair it was loaded under, so a change made by another session,
     * caller or upgrade is seen by this call. Called once at the start of each
     * call that uses the model; a locator never cached costs nothing.
     */
    async function revalidateModel(impl, rest, locator) {
        const cached = resolversCache.get(locator);
        if (!cached)
            return;
        let loadedUnder;
        try {
            loadedUnder = (await cached).modelVersions;
        }
        catch {
            if (resolversCache.get(locator) === cached)
                resolversCache.delete(locator);
            return;
        }
        if ((await modelVersionsOf(impl, rest)) !== loadedUnder && resolversCache.get(locator) === cached)
            resolversCache.delete(locator);
    }
    function serialize(locator, fn) {
        const prior = pending.get(locator) ?? Promise.resolve();
        const run = prior.then(fn);
        pending.set(locator, run.then(() => undefined, () => undefined));
        return run;
    }
    async function requireDataset(impl, rest, locator) {
        if (!(await impl.datasetExists(rest)))
            throw modelError("dataset_not_found", `no dataset at "${locator}"`);
    }
    function requireTransactionCapability(impl, locator) {
        if (impl.supportsTransactions !== true) {
            throw modelError("transactions_not_supported", `"${locator}"'s persistent format does not support transactions`);
        }
    }
    function requireOpenTransaction(locator, transactionId) {
        const state = openTx.get(locator);
        if (!state)
            throw modelError("no_transaction_in_progress", `no transaction is open on "${locator}"`);
        if (state.id !== transactionId) {
            throw modelError("transaction_id_mismatch", `"${transactionId}" is not the currently open transaction on "${locator}"`);
        }
        return state;
    }
    /**
     * Runs `fn` under the format's write lock, unless an open transaction on
     * `locator` already holds it: the lock is taken once at the outermost
     * `beginTransaction` and covers every command run inside the transaction.
     */
    function withWriteLock(locator, impl, rest, fn) {
        if (openTx.has(locator))
            return fn();
        return withLock(impl, rest, fn);
    }
    /** Releases the lock a transaction took at its outermost begin, once, whichever way the transaction ends. */
    async function releaseTransactionLock(state) {
        const release = state.release;
        state.release = undefined;
        if (release)
            await release();
    }
    /** Throws `transaction_prepared` when `locator`'s open transaction is prepared — shared by every entry point a prepared transaction refuses. */
    function refuseIfPrepared(locator) {
        if (openTx.get(locator)?.prepared) {
            throw modelError("transaction_prepared", `the transaction open on "${locator}" is already prepared`);
        }
    }
    /**
     * Undoes every change an abandoned or rolled-back transaction made,
     * against the unwrapped store, and restores the versions and `updated_at`
     * recorded at its outermost begin (the spec's "Nesting").
     */
    async function rollbackState(locator, impl, rest, state) {
        const resolvers = await getResolvers(impl, rest, locator);
        await applyEntries(impl, rest, resolvers, [...state.delta.values()], true);
        await impl.updateDataset(rest, state.versionsAtBegin);
    }
    /**
     * Writes the reconciled instances of a module upgrade through `target` (the
     * delta-capturing wrapper inside a transaction), records `updated_at`, and
     * bumps `data_minor_version` when there is one.
     */
    async function writeReconciled(target, impl, rest, changes) {
        for (const change of changes) {
            await target.putInstance(rest, change.schema.name, change.key, change.instance, derivePropertyRoles(change.schema));
        }
        await impl.updateDataset(rest, { updated_at: new Date().toISOString() });
        if (changes.length > 0)
            await bumpVersion(impl, rest, "data_minor_version");
    }
    async function addModule(locator, manifests) {
        const { impl, rest } = resolveImpl(scope, locator);
        const validated = manifests.map(validateModuleManifest);
        for (const manifest of validated) {
            if (isLocalModule(manifest.name)) {
                throw modelError("constraint_violation", `"${manifest.name}" is a local module: it is added with setLocalModule`);
            }
        }
        const added = await serialize(locator, async () => {
            await requireDataset(impl, rest, locator);
            if (openTx.has(locator)) {
                throw modelError("transaction_open", `"${locator}" has an open transaction: no module can be added`);
            }
            const entries = await readModuleEntries(impl, rest);
            const missing = [];
            for (const manifest of validated) {
                const entry = entries.find((e) => e.module === manifest.name);
                if (!entry) {
                    missing.push(manifest);
                }
                else if (entry.version !== manifest.version || entry.digest !== (await moduleDigest(manifest))) {
                    throw modelError("duplicate_name", `"${locator}" already embeds another "${manifest.name}" (${entry.version}): a module it uses changes with upgradeModule`);
                }
            }
            if (missing.length === 0)
                return [];
            const before = await readModuleManifests(impl, rest, entries);
            const after = [...before, ...missing];
            // the new set of modules must build before anything is written
            buildDatasetModel(after);
            return withWriteLock(locator, impl, rest, async () => {
                await writeModules(impl, rest, after);
                resolversCache.delete(locator);
                await bumpVersion(impl, rest, "model_minor_version");
                await impl.updateDataset(rest, { updated_at: new Date().toISOString() });
                return missing.map((m) => m.name);
            });
        });
        if (added.length > 0)
            notifyObservable(scope, locator, { kind: "reset" });
        return added;
    }
    async function upgradeModule(locator, manifest, options = {}) {
        const { impl, rest } = resolveImpl(scope, locator);
        const installed = validateModuleManifest(manifest);
        const key = installed.name;
        if (isLocalModule(key)) {
            throw modelError("constraint_violation", `"${key}" is a local module: it changes with setLocalModule, not by a model upgrade`);
        }
        const plan = await serialize(locator, async () => {
            await requireDataset(impl, rest, locator);
            refuseIfPrepared(locator);
            const entries = await readModuleEntries(impl, rest);
            const entry = entries.find((e) => e.module === key);
            if (!entry)
                throw modelError("key_not_found", `"${locator}" does not use the module "${key}"`);
            const order = compareVersions(installed.version, entry.version);
            if (order < 0) {
                throw modelError("constraint_violation", `"${locator}" embeds "${key}" ${entry.version}, newer than ${installed.version}: a module is never downgraded`);
            }
            if (order === 0 && (await moduleDigest(installed)) === entry.digest) {
                throw modelError("constraint_violation", `"${locator}" already embeds "${key}" ${entry.version}, with the same digest`);
            }
            const before = await readModuleManifests(impl, rest, entries);
            const after = before.map((m) => (m.name === key ? installed : m));
            // the new set of modules must build before anything is written
            const models = { before: buildDatasetModel(before), after: buildDatasetModel(after) };
            const resolversBefore = await getResolvers(impl, rest, locator);
            return { from: entry.version, before, after, models, resolversBefore, steps: order === 0 ? [] : migrationsBetween(installed, entry.version) };
        });
        const { from, before, after, models, resolversBefore, steps } = plan;
        const where = `upgrading "${key}" of "${locator}" from ${from} to ${installed.version}`;
        const done = (migrations, changed, delta) => {
            notifyObservable(scope, locator, { kind: "reset" });
            return { module: key, from, to: installed.version, migrations, changed, delta };
        };
        if (impl.supportsTransactions !== true) {
            if (steps.length > 0) {
                throw modelError("transactions_not_supported", `${where}: the upgrade runs migrations, and the format of "${locator}" does not support transactions`);
            }
            const changed = await serialize(locator, () => withWriteLock(locator, impl, rest, async () => {
                const changes = await reconcileModuleInstances(impl, rest, models.before, models.after, key, where);
                await writeModules(impl, rest, after);
                resolversCache.delete(locator);
                await writeReconciled(impl, impl, rest, changes);
                return changes.length > 0;
            }));
            return done([], changed, null);
        }
        const outermost = !openTx.has(locator);
        const tx = await session.beginTransaction(locator, `upgrade ${key} to ${installed.version}`);
        try {
            await serialize(locator, async () => {
                await writeModules(impl, rest, after);
                resolversCache.delete(locator);
            });
            const ran = [];
            const renames = new Map();
            for (const step of steps) {
                const handled = options.migrate ? await options.migrate(step) : false;
                if (!handled) {
                    const renamed = await serialize(locator, () => 
                    // the wrapper resolves the roles of a deleted instance under the embedded schemas: a renamed schema is gone from the installed ones
                    applyDeclaredMigration(wrapForDeltaCapture(impl, locator, openTx, async () => resolversBefore), rest, locator, installed.namespace, step, models));
                    if (renamed)
                        renames.set(renamed.from, renamed.to);
                }
                ran.push(step.to);
            }
            const touched = await serialize(locator, async () => {
                const changes = await reconcileModuleInstances(impl, rest, models.before, models.after, key, where, renames);
                const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
                await writeReconciled(deltaImpl, impl, rest, changes);
                // every instance, not only those written: the new version can bring a rule the stored data breaks
                const violations = await evaluateRules(impl, rest, await getResolvers(impl, rest, locator), "all");
                if (violations.length > 0)
                    throw ruleViolationError(violations, `the upgrade of "${key}" to ${installed.version}`);
                return changes.length > 0;
            });
            if (!outermost) {
                await session.commitTransaction(locator, tx);
                return done(ran, touched || ran.length > 0, null);
            }
            const prepared = await session.prepareTransaction(locator, tx);
            await session.commitTransaction(locator, tx);
            return done(ran, prepared.changed, prepared.delta);
        }
        catch (error) {
            await serialize(locator, async () => {
                await writeModules(impl, rest, before);
                resolversCache.delete(locator);
            });
            if (openTx.get(locator)?.id === tx)
                await session.rollbackTransaction(locator, tx);
            throw error;
        }
    }
    /**
     * The prepare phase proper, reached only at depth one: computes everything
     * the finalize phase needs that can still fail — the observable delta, the
     * transaction's delta and the versions the dataset will have — and marks
     * the transaction prepared. The commands' writes have already reached
     * storage as each ran, so there is nothing left to write here.
     */
    async function prepare(locator, impl, rest, state) {
        const entries = [...state.delta.values()];
        let observableDelta = [];
        if (entries.length > 0) {
            const resolvers = await getResolvers(impl, rest, locator);
            // the declared rules hold at the end of the transaction, and prepare stays read-only
            const violations = await evaluateRules(impl, rest, resolvers, entries);
            if (violations.length > 0)
                throw ruleViolationError(violations);
            observableDelta = await filterObservableDelta(entries, resolvers, impl, rest);
        }
        const versions = await readVersions(impl, rest);
        const result = { changed: entries.length > 0, delta: encodeDelta(entries, versions), versions: { ...versions } };
        state.prepared = { observableDelta, result };
        return result;
    }
    const session = {
        runCommand(locator, command) {
            return serialize(locator, async () => {
                refuseIfPrepared(locator);
                const { impl, rest } = resolveImpl(scope, locator);
                return withWriteLock(locator, impl, rest, async () => {
                    await revalidateModel(impl, rest, locator);
                    const resolvers = await getResolvers(impl, rest, locator);
                    const resolved = resolveCommandForm(command);
                    const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
                    // inside a transaction the rules wait for its prepare phase; outside, the command is a transaction of its own
                    const result = openTx.has(locator)
                        ? await runCommandEngine(deltaImpl, rest, resolved, resolvers)
                        : await runChecked(impl, rest, locator, resolvers, (checked) => runCommandEngine(checked, rest, resolved, resolvers));
                    if (resolved.kind !== "query" && !isModelSchema(resolved.schema) && !isNoopDatasetRename(resolved, result))
                        await bumpVersion(impl, rest, "data_minor_version");
                    return result;
                });
            });
        },
        datasetModel(locator) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                return loadDatasetModel(impl, rest);
            });
        },
        deleteImpact(locator, schema, filters) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                return deleteImpactEngine(impl, rest, await getResolvers(impl, rest, locator), schema, filters);
            });
        },
        runScript(locator, script) {
            return serialize(locator, async () => {
                refuseIfPrepared(locator);
                const { impl, rest } = resolveImpl(scope, locator);
                const resolvedCommands = script.commands.map((c) => resolveCommandForm(c));
                return withWriteLock(locator, impl, rest, async () => {
                    await revalidateModel(impl, rest, locator);
                    const resolvedScript = { commands: resolvedCommands };
                    const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
                    const lookup = () => getResolvers(impl, rest, locator);
                    const result = openTx.has(locator)
                        ? await runScriptEngine(deltaImpl, rest, resolvedScript, lookup)
                        : await runChecked(impl, rest, locator, await lookup(), (checked) => runScriptEngine(checked, rest, resolvedScript, lookup));
                    if (resolvedCommands.some((c) => c.kind !== "query" && !isModelSchema(c.schema)))
                        await bumpVersion(impl, rest, "data_minor_version");
                    return result;
                });
            });
        },
        async createScriptSession(locator) {
            refuseIfPrepared(locator);
            const { impl, rest } = resolveImpl(scope, locator);
            const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
            // outside a transaction each run is a transaction of its own, written through the capture of that run
            let current = deltaImpl;
            const through = new Proxy(deltaImpl, {
                get: (_target, name) => {
                    const value = Reflect.get(current, name);
                    return typeof value === "function" ? value.bind(current) : value;
                },
            });
            const session = await createScriptSessionEngine(through, rest, () => getResolvers(impl, rest, locator));
            return {
                variables: session.variables,
                run(scriptCommand) {
                    return serialize(locator, async () => {
                        refuseIfPrepared(locator);
                        return withWriteLock(locator, impl, rest, async () => {
                            await revalidateModel(impl, rest, locator);
                            const result = openTx.has(locator)
                                ? await session.run(scriptCommand)
                                : await runChecked(impl, rest, locator, await getResolvers(impl, rest, locator), async (checked) => {
                                    current = checked;
                                    try {
                                        return await session.run(scriptCommand);
                                    }
                                    finally {
                                        current = deltaImpl;
                                    }
                                });
                            if (scriptCommand.kind !== "query" && !isModelSchema(scriptCommand.schema) && !isNoopDatasetRename(scriptCommand, result))
                                await bumpVersion(impl, rest, "data_minor_version");
                            return result;
                        });
                    });
                },
            };
        },
        invalidate(locator) {
            resolversCache.delete(locator);
            const state = openTx.get(locator);
            openTx.delete(locator);
            if (!state)
                return;
            void serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                try {
                    await rollbackState(locator, impl, rest, state);
                }
                finally {
                    await releaseTransactionLock(state);
                }
            }).catch(() => {
                // Best-effort: this transaction is already abandoned from the
                // caller's point of view (no id left to act on it with) — nothing
                // else to do with a failure reverting it.
            });
        },
        async supportsTransactions(locator) {
            const { impl, rest } = resolveImpl(scope, locator);
            await requireDataset(impl, rest, locator);
            return impl.supportsTransactions === true;
        },
        beginTransaction(locator, label) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                await requireDataset(impl, rest, locator);
                requireTransactionCapability(impl, locator);
                const existing = openTx.get(locator);
                if (existing) {
                    refuseIfPrepared(locator);
                    existing.depth += 1;
                    return existing.id;
                }
                const id = newTransactionId();
                // The lock is taken before the versions are read, so `versionsAtBegin`
                // is what no other writer can change until this transaction ends.
                const release = impl.lock ? await impl.lock(rest) : undefined;
                try {
                    const info = (await impl.getDataset(rest));
                    const versionsAtBegin = {
                        model_major_version: info.model_major_version,
                        model_minor_version: info.model_minor_version,
                        data_major_version: info.data_major_version,
                        data_minor_version: info.data_minor_version,
                        updated_at: info.updated_at,
                    };
                    openTx.set(locator, { id, depth: 1, label, delta: new Map(), versionsAtBegin, release });
                }
                catch (error) {
                    await release?.();
                    throw error;
                }
                return id;
            });
        },
        prepareTransaction(locator, transactionId) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                await requireDataset(impl, rest, locator);
                requireTransactionCapability(impl, locator);
                const state = requireOpenTransaction(locator, transactionId);
                refuseIfPrepared(locator);
                if (state.depth > 1) {
                    throw modelError("transaction_not_outermost", `the transaction open on "${locator}" is nested ${state.depth} deep`);
                }
                return prepare(locator, impl, rest, state);
            });
        },
        commitTransaction(locator, transactionId) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                // A prepared transaction's finalize cannot fail: no storage I/O
                // from here on, only the caller-error checks below.
                if (!openTx.get(locator)?.prepared)
                    await requireDataset(impl, rest, locator);
                requireTransactionCapability(impl, locator);
                const state = requireOpenTransaction(locator, transactionId);
                if (!state.prepared) {
                    if (state.depth > 1) {
                        state.depth -= 1; // a nested commit — only the outermost one finalizes
                        return;
                    }
                    await prepare(locator, impl, rest, state);
                }
                const prepared = state.prepared;
                state.depth = 0;
                openTx.delete(locator);
                try {
                    await releaseTransactionLock(state);
                }
                finally {
                    if (prepared.observableDelta.length > 0) {
                        notifyObservable(scope, locator, { kind: "delta", changes: prepared.observableDelta });
                    }
                }
            });
        },
        rollbackTransaction(locator, transactionId) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                await requireDataset(impl, rest, locator);
                requireTransactionCapability(impl, locator);
                const state = requireOpenTransaction(locator, transactionId);
                // "Called at any depth ... discards the whole thing regardless of
                // nesting" — every transactionId handed out for it (they're all the
                // same id) becomes invalid the moment the open transaction is gone.
                // A prepared transaction rolls back the same way.
                openTx.delete(locator);
                try {
                    await rollbackState(locator, impl, rest, state);
                }
                finally {
                    await releaseTransactionLock(state);
                }
            });
        },
        revert(locator, delta) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                await requireDataset(impl, rest, locator);
                requireTransactionCapability(impl, locator);
                if (!openTx.has(locator))
                    throw modelError("no_transaction_in_progress", `no transaction is open on "${locator}"`);
                refuseIfPrepared(locator);
                const { versions, entries } = decodeDelta(delta);
                if (!sameVersions(await readVersions(impl, rest), versions)) {
                    throw modelError("stale_delta", `the dataset at "${locator}" is not in the state the delta expects`);
                }
                if (entries.length === 0)
                    return;
                await revalidateModel(impl, rest, locator);
                const resolvers = await getResolvers(impl, rest, locator);
                const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
                await applyEntries(deltaImpl, rest, resolvers, entries, true);
                await bumpVersion(impl, rest, "data_minor_version");
            });
        },
        // Inside these three methods, `queryDataset`/`dumpDataset`/`deleteDataset`
        // name the module-level free functions: a method of an object literal
        // creates no binding of its own name.
        queryDataset(locator) {
            return serialize(locator, () => queryDatasetIn(scope, locator));
        },
        dumpDataset(locator, format) {
            return serialize(locator, () => dumpDatasetIn(scope, locator, format));
        },
        deleteDataset(locator) {
            return serialize(locator, async () => {
                const { impl, rest } = resolveImpl(scope, locator);
                const state = openTx.get(locator);
                openTx.delete(locator);
                if (state) {
                    try {
                        await rollbackState(locator, impl, rest, state);
                    }
                    finally {
                        await releaseTransactionLock(state);
                    }
                }
                resolversCache.delete(locator);
                return deleteDatasetIn(scope, locator);
            });
        },
        upgradeModule,
        addModule,
    };
    return session;
}
function engineOf(scope) {
    return Object.freeze({
        formats: Object.freeze([...scope.formats.values()]),
        initDataset: (locator, name, options) => initDatasetIn(scope, locator, name, options),
        queryDataset: (locator) => queryDatasetIn(scope, locator),
        bumpMajorVersions: (locator, bumpModel, bumpData) => bumpMajorVersionsIn(scope, locator, bumpModel, bumpData),
        deleteDataset: (locator) => deleteDatasetIn(scope, locator),
        dumpDataset: (locator, format) => dumpDatasetIn(scope, locator, format),
        restoreDataset: (locator, dump, format) => restoreDatasetIn(scope, locator, dump, format),
        setLocalModule: (locator, manifest) => setLocalModuleIn(scope, locator, manifest),
        checkImport: (locator, importedLocator) => checkImportIn(scope, locator, importedLocator),
        createImport: (locator, importedLocator) => createImportIn(scope, locator, importedLocator),
        removeImport: (locator, importKey) => removeImportIn(scope, locator, importKey),
        refreshImport: (locator, importKey) => refreshImportIn(scope, locator, importKey),
        createUpgradeLocator: (locator) => createUpgradeLocatorIn(scope, locator),
        queryUpgradeLocator: (upgradeLocator) => queryUpgradeLocatorIn(scope, upgradeLocator),
        checkUpgrade: (locator, upgradeLocator) => checkUpgradeIn(scope, locator, upgradeLocator),
        upgradeDataset: (locator, upgradeLocator) => upgradeDatasetIn(scope, locator, upgradeLocator),
        runCommand: (locator, command) => runCommandIn(scope, locator, command),
        runScript: (locator, script) => runScriptIn(scope, locator, script),
        createScriptSession: (locator) => createScriptSessionIn(scope, locator),
        createApiSession: () => createApiSessionIn(scope),
        subscribeObservable: (locator, listener) => subscribeObservableIn(scope, locator, listener),
    });
}
/**
 * Creates an engine with its own formats, given here and fixed for its life.
 * Fails with `duplicate_name` when two formats have one name. See
 * `docs/formats.md`.
 */
export function createEngine(options = {}) {
    return engineOf(newScope(options.formats ?? []));
}
/**
 * The free functions: the engine of the global scope, whose formats
 * `registerPersistentFormat` registers. Each is documented on its
 * implementation above (`initDatasetIn` for `initDataset`, and so on).
 */
export const { initDataset, queryDataset, bumpMajorVersions, deleteDataset, dumpDataset, restoreDataset, setLocalModule, checkImport, createImport, removeImport, refreshImport, createUpgradeLocator, queryUpgradeLocator, checkUpgrade, upgradeDataset, runCommand, runScript, createScriptSession, createApiSession, subscribeObservable, } = engineOf(GLOBAL_SCOPE);
//# sourceMappingURL=api.js.map