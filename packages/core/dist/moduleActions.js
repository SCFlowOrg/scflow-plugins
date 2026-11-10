import { resolveCommandForm } from "./command.js";
import { modelError } from "./errors.js";
import { facetOfProperty, facetTargetOf, namespaceOfName, qualifiedNamespacesOf } from "./facets.js";
import { findProperty, isEmbedded, keyPropertyName } from "./schema.js";
import { resolveType } from "./schemaProcessing.js";
/** The JSON Schema of a value of a scalar type. */
function scalarSchema(resolved, prop) {
    const schema = { type: resolved.base };
    const values = { ...resolved.constraints, ...prop.constraints }.enum;
    if (Array.isArray(values))
        schema.enum = values;
    return schema;
}
/** The value of a `default_value`, or `undefined` when it holds a placeholder, which the engine resolves. */
function defaultOf(prop, resolved) {
    const raw = prop.default_value;
    if (raw === null || prop.constraints.is_array === true)
        return undefined;
    if (typeof raw !== "string")
        return raw;
    if (raw.includes("${"))
        return undefined;
    if (resolved.base === "number" || resolved.base === "integer")
        return Number(raw);
    if (resolved.base === "boolean")
        return raw === "true";
    return raw;
}
/** Whether `prop` is a property of `schema` itself, as authored: neither generated nor brought by a facet. */
function isAuthoredProperty(prop) {
    return (prop.constraints.__generated !== true &&
        facetOfProperty(prop) === undefined &&
        !prop.name.includes("."));
}
/** The parameter of `prop` in a create, or in an update, where a value that is not mandatory can be cleared. */
function parameterOf(prop, ctx, forUpdate) {
    const resolved = resolveType(prop.type, ctx);
    const clearable = forUpdate && prop.constraints.mandatory !== true && prop.constraints.is_array !== true;
    const description = typeof prop.constraints.description === "string" ? { description: prop.constraints.description } : {};
    if (resolved.kind === "relation") {
        return { type: clearable ? ["string", "null"] : "string", ref: prop.type, ...description };
    }
    if (resolved.kind === "map") {
        // an update takes the map operations of a command as well as a whole map
        const values = forUpdate ? {} : { additionalProperties: scalarSchema(resolved.value, prop) };
        return { type: "object", ...values, ...description };
    }
    const value = scalarSchema(resolved, prop);
    if (prop.constraints.is_array === true)
        return { type: "array", items: value, ...description };
    if (clearable) {
        value.type = [resolved.base, "null"];
        if (Array.isArray(value.enum))
            value.enum = [...value.enum, null];
    }
    if (!forUpdate) {
        const fallback = defaultOf(prop, resolved);
        if (fallback !== undefined)
            value.default = fallback;
    }
    return { ...value, ...description };
}
function objectSchema(properties, required) {
    return { type: "object", properties, required, additionalProperties: false };
}
/** The label of a schema name for people: `order_line` gives `order line`. */
const label = (short) => short.replace(/_/g, " ");
/** What `crud` offers for `operation`: `generated`, the default, `none` or an action id. */
function crudOf(schema, operation) {
    const crud = schema.constraints.crud;
    return crud?.[operation] ?? "generated";
}
/**
 * The actions generated for the schemas of `module` in the dataset model
 * `model`: create, update and delete under the namespace of the module, and the
 * update and read of a facet. See Generated actions in
 * `docs/spec/meta-model.md`. A signature never holds the properties of a facet.
 */
export function generatedActions(model, module) {
    const ctx = model.set.context();
    const actions = [];
    for (const short of module.schemas.keys()) {
        const name = `${module.namespace}.${short}`;
        const schema = model.schemas.get(name);
        if (!schema || schema.constraints.abstract === true || isEmbedded(schema))
            continue;
        const target = facetTargetOf(schema);
        if (target !== undefined)
            actions.push(...facetActions(model, module, short, name, schema, target, ctx));
        else
            actions.push(...schemaActions(module, short, name, schema, ctx));
    }
    return actions;
}
/**
 * The ids of the actions generated for the schemas of `module`, without a
 * dataset: the same ids as `generatedActions` gives, which a skill may name in
 * its `uses` (see Skill in `docs/spec/meta-model.md`). The schemas of a module
 * set are those of a dataset model less the properties of facets and the
 * generated inverse relations, which no signature holds.
 */
export function generatedActionIds(module) {
    const ids = [];
    const namespace = module.namespace;
    for (const [short, schema] of module.schemas) {
        if (schema.constraints.abstract === true || isEmbedded(schema))
            continue;
        if (facetTargetOf(schema) !== undefined) {
            if (crudOf(schema, "update") === "generated" && updatableProperties(schema, null).length > 0)
                ids.push(`${namespace}/update_${short}`);
            ids.push(`${namespace}/get_${short}`);
            continue;
        }
        const singleton = schema.constraints.singleton === true;
        if (!singleton && crudOf(schema, "create") === "generated")
            ids.push(`${namespace}/create_${short}`);
        if (crudOf(schema, "update") === "generated" &&
            schema.constraints.constant !== true &&
            updatableProperties(schema, keyPropertyName(schema)).length > 0)
            ids.push(`${namespace}/update_${short}`);
        if (!singleton && crudOf(schema, "delete") === "generated")
            ids.push(`${namespace}/delete_${short}`);
    }
    return ids;
}
const firstOf = (result) => result.after[0] ?? null;
/** The parameter `id` of an action on an instance of `schema`, and its filter. */
function targetOf(model) {
    return {
        parameter: { type: "string", ref: model.schema, description: `the ${label(model.schema)} to act on` },
        filter: (id) => ({ [model.key]: id }),
    };
}
function updatableProperties(schema, key) {
    return schema.properties.filter((p) => isAuthoredProperty(p) && p.name !== key && p.constraints.constant !== true && p.constraints.updated_by === undefined);
}
function schemaActions(module, short, name, schema, ctx) {
    const actions = [];
    const namespace = module.namespace;
    const key = keyPropertyName(schema);
    const target = targetOf({ schema: name, key });
    const base = { description: schema.description, writes: [name] };
    const singleton = schema.constraints.singleton === true;
    if (!singleton && crudOf(schema, "create") === "generated") {
        const properties = {};
        const required = [];
        for (const prop of schema.properties.filter(isAuthoredProperty)) {
            properties[prop.name] = parameterOf(prop, ctx, false);
            if ((prop.constraints.mandatory === true || prop.name === key) && prop.default_value === null)
                required.push(prop.name);
        }
        actions.push({
            ...base,
            id: `${namespace}/create_${short}`,
            title: `Create ${label(short)}`,
            kind: "action",
            destructive: false,
            parameters: objectSchema(properties, required),
            run: async (params, context) => firstOf(await context.runCommand(context.locator, { create: name, input: [params] })),
        });
    }
    const updatable = updatableProperties(schema, key);
    if (crudOf(schema, "update") === "generated" && schema.constraints.constant !== true && updatable.length > 0) {
        const properties = { id: target.parameter };
        for (const prop of updatable)
            properties[prop.name] = parameterOf(prop, ctx, true);
        actions.push({
            ...base,
            id: `${namespace}/update_${short}`,
            title: `Update ${label(short)}`,
            kind: "action",
            destructive: false,
            parameters: objectSchema(properties, ["id"]),
            async run({ id, ...input }, context) {
                return firstOf(await context.runCommand(context.locator, { update: name, filters: target.filter(id), input: [input] }));
            },
        });
    }
    if (!singleton && crudOf(schema, "delete") === "generated") {
        actions.push({
            ...base,
            id: `${namespace}/delete_${short}`,
            title: `Delete ${label(short)}`,
            kind: "action",
            destructive: true,
            parameters: objectSchema({ id: target.parameter, cascade: { type: "boolean", default: false, description: "also remove what needs a confirmation" } }, ["id"]),
            async run({ id, cascade }, context) {
                const command = { delete: name, filters: target.filter(id), ...(cascade === true ? { cascade: true } : {}) };
                return context.runCommand(context.locator, command);
            },
        });
    }
    return actions;
}
function facetActions(model, module, short, name, facet, targetName, ctx) {
    const actions = [];
    const namespace = module.namespace;
    const targetSchema = model.schemas.get(targetName);
    const target = targetOf({ schema: targetName, key: keyPropertyName(targetSchema) });
    const updatable = updatableProperties(facet, null);
    if (crudOf(facet, "update") === "generated" && updatable.length > 0) {
        const properties = { id: target.parameter };
        for (const prop of updatable)
            properties[prop.name] = parameterOf(prop, ctx, true);
        actions.push({
            id: `${namespace}/update_${short}`,
            title: `Update ${label(short)}`,
            description: facet.description,
            kind: "action",
            destructive: false,
            parameters: objectSchema(properties, ["id"]),
            writes: [name],
            async run({ id, ...values }, context) {
                const input = { [namespace]: values };
                const result = await context.runCommand(context.locator, { update: targetName, filters: target.filter(id), input: [input] });
                return (firstOf(result)?.[namespace] ?? {});
            },
        });
    }
    actions.push({
        id: `${namespace}/get_${short}`,
        title: `Read ${label(short)}`,
        description: facet.description,
        kind: "read",
        destructive: false,
        parameters: objectSchema({ id: target.parameter }, ["id"]),
        writes: [],
        async run({ id }, context) {
            const result = await context.runCommand(context.locator, { query: targetName, filters: target.filter(id) });
            return (firstOf(result)?.[namespace] ?? {});
        },
    });
    return actions;
}
/** Whether `value` is a mapping. */
function isMapping(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
/**
 * Refuses, with `write_not_declared`, a command of an action of module
 * `moduleKey` that writes outside `writes`, the canonical names of the schemas
 * it declares. A `create` and a `delete` write the schema of the command; an
 * `update` writes it when it sets one of its own properties, and writes a facet
 * for each property of that facet it sets. A query writes nothing, and a schema
 * that does not resolve is left for the command to refuse.
 */
export function checkActionWrite(model, moduleKey, writes, raw) {
    const command = resolveCommandForm(raw);
    if (command.kind === "query")
        return;
    const refuse = (what) => {
        throw modelError("write_not_declared", `an action of "${moduleKey}" writes ${what}, outside its writes`);
    };
    let name;
    try {
        name = model.set.resolveSchema(command.schema, moduleKey)?.key;
    }
    catch {
        refuse(`"${command.schema}"`);
    }
    if (name === undefined) {
        // a name of the model itself, not of a module, is a write the action does not declare
        if (model.schemas.has(command.schema))
            name = command.schema;
        else
            return;
    }
    const schema = model.schemas.get(name);
    if (command.kind !== "update") {
        if (!writes.has(name))
            refuse(`"${name}"`);
        if (command.kind === "delete" || !schema)
            return;
    }
    if (!schema)
        return refuse(`"${name}"`);
    const namespaces = qualifiedNamespacesOf(schema);
    const entries = Array.isArray(command.input) ? command.input : [command.input];
    for (const item of entries) {
        if (!isMapping(item))
            continue;
        for (const [key, value] of Object.entries(item)) {
            const namespace = namespaces.includes(key) ? key : namespaceOfName(key);
            if (namespace === undefined || !namespaces.includes(namespace)) {
                if (!writes.has(name))
                    refuse(`"${key}" of "${name}"`);
                continue;
            }
            const names = key === namespace && isMapping(value) ? Object.keys(value).map((n) => `${namespace}.${n}`) : [key];
            for (const qualified of names) {
                const prop = findProperty(schema, qualified);
                const facet = prop ? facetOfProperty(prop) : undefined;
                if (prop && (facet === undefined || !writes.has(facet)))
                    refuse(`"${qualified}" of "${name}"`);
            }
        }
    }
}
/**
 * The resolver of `ref` values on a dataset of model `model`: the key of the
 * instance whose id is the value, and the keys of the instances whose
 * `display_name` is the value, in any language. `query` runs a command on the
 * dataset. A schema that does not resolve has no instance.
 */
export function createRefResolver(model, query) {
    return async (name, value) => {
        const schema = model.schemas.get(name);
        if (!schema)
            return { id: null, names: [] };
        const key = keyPropertyName(schema);
        let id = null;
        const names = [];
        for (const instance of (await query({ query: name })).after) {
            const instanceKey = instance[key];
            if (instanceKey === value)
                id = instanceKey;
            const label = instance.display_name;
            if (label === value || (isMapping(label) && Object.values(label).includes(value)))
                names.push(instanceKey);
        }
        return { id, names };
    };
}
/**
 * The canonical form of the `ref` values of `parameters`, as written in module
 * `moduleKey`: a short name becomes the qualified one, so one resolver serves
 * every module. A `ref` that names no schema throws `constraint_violation`.
 */
export function canonicalParameters(model, moduleKey, id, parameters) {
    const parsed = typeof parameters === "string" ? (tryParse(parameters) ?? parameters) : parameters;
    const walk = (value) => {
        if (Array.isArray(value))
            return value.map(walk);
        if (!isMapping(value))
            return value;
        const copy = {};
        for (const [key, inner] of Object.entries(value)) {
            if (key === "ref" && typeof inner === "string") {
                const resolved = model.set.resolveSchema(inner, moduleKey);
                if (!resolved)
                    throw modelError("constraint_violation", `action "${id}": "ref" names "${inner}", which is no schema`);
                copy[key] = resolved.key;
            }
            else
                copy[key] = walk(inner);
        }
        return copy;
    };
    return walk(parsed);
}
function tryParse(text) {
    try {
        return JSON.parse(text);
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=moduleActions.js.map