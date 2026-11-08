/**
 * Schema-driven CRUD for every registered business schema.
 *
 * core-plugin is the only place that writes raw MCL for user edits. Every
 * table cell, property field, child-table row and AI call goes through a model
 * action, so business rules live in one place:
 *
 * - Internal record actions (`core-plugin/create_record`, `update_record`,
 *   `delete_records`) hold the generic MCL writes. They are registered on the
 *   runtime only, never shown to the AI.
 * - For each schema, `<plugin>/create_<schema>`, `<plugin>/update_<schema>` and
 *   `<plugin>/delete_<schema>` are synthesized from the schema definition and
 *   exposed to the framework (UI and AI), unless the business plugin
 *   registered an explicit action with the same id: the explicit action wins.
 * - Edits route to the explicit domain action when it accepts the edited
 *   property (target = its first required parameter; `display_name` maps to a
 *   `name` parameter), otherwise to the generic record action.
 */
import type { ActionParametersSchema } from "@app/kernel/plugin-api";
import type { ModelActionDefinition } from "@scfloworg/core";
import { missingExtensionDefaults } from "../../../scripts/schema-properties";
import { facetPatch } from "document-runtime-core/facets";

type Row = Record<string, unknown>;
type Param = ActionParametersSchema["properties"][string];

export interface CrudSchemaDef {
  name: string;
  description?: string;
  singleton?: boolean;
  properties?: Row[];
}

export const RECORD_ACTIONS = {
  create: "core-plugin/create_record",
  update: "core-plugin/update_record",
  delete: "core-plugin/delete_records",
} as const;

export type CrudOp = "create" | "update" | "delete";

/** What the CRUD layer needs from the schema registry and the runtime. */
export interface CrudDeps {
  schemaDef(name: string): CrudSchemaDef | undefined;
  /** Plugin that registered the schema, or undefined. */
  ownerOf(schema: string): string | undefined;
  createInput(schema: string, values: Row | undefined): Row;
  enumOf(type: string): string[] | undefined;
  isLocalizedType(type: string): boolean;
  /** Whether `type` names a registered schema (a relation). */
  isSchema(type: string): boolean;
  /** Base scalar of a scalar type (`string`, `number`, `integer`, `boolean`), if known. */
  baseOf(type: string): string | undefined;
  /** Explicit (business) model action by id. */
  explicitAction(id: string): ModelActionDefinition | undefined;
  runModelAction(docId: string, actionId: string, params: Row): Promise<unknown>;
}

export const crudActionId = (plugin: string, op: CrudOp, schema: string) => `${plugin}/${op}_${schema}`;

/** Generic MCL writes, run as model actions (one undo step, joined by an open transaction). */
export function recordActions(schemaDef: (name: string) => CrudSchemaDef | undefined, createInput: CrudDeps["createInput"]): ModelActionDefinition[] {
  const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false }) as never;
  return [
    {
      id: RECORD_ACTIONS.create,
      title: "Create a record",
      description: "Creates one instance of a schema; omitted properties take their defaults.",
      parameters: obj({ schema: { type: "string" }, values: { type: "object" } }, ["schema"]),
      async execute(access, locator, params) {
        const p = params as { schema: string; values?: Row };
        const { after } = await access.runCommand(locator, { kind: "create", schema: p.schema, input: createInput(p.schema, p.values) } as never);
        return after[0];
      },
    },
    {
      id: RECORD_ACTIONS.update,
      title: "Edit a record",
      description: "Patches the given properties of one instance.",
      parameters: obj({ schema: { type: "string" }, id: { type: "string" }, patch: { type: "object" } }, ["schema", "id", "patch"]),
      async execute(access, locator, params) {
        const p = params as { schema: string; id: string; patch: Row };
        const found = await access.runCommand(locator, { kind: "query", schema: p.schema, filters: { id: p.id } } as never);
        const row = found.after[0] as Row | undefined;
        if (!row) throw new Error(`${p.schema} "${p.id}" does not exist`);
        // Old files may predate an extension: complete its missing defaults in the same edit.
        const defaults = missingExtensionDefaults(schemaDef(p.schema) as never, row);
        const { after } = await access.runCommand(locator, { kind: "update", schema: p.schema, filters: { id: p.id }, input: { ...defaults, ...p.patch } } as never);
        return after[0];
      },
    },
    {
      id: RECORD_ACTIONS.delete,
      title: "Delete records",
      description: "Deletes instances of a schema by id.",
      parameters: obj({ schema: { type: "string" }, ids: { type: "array", items: { type: "string" } } }, ["schema", "ids"]),
      async execute(access, locator, params) {
        const p = params as { schema: string; ids: string[] };
        if (p.ids.length === 0) return { deleted: 0 };
        await access.runCommand(locator, { kind: "delete", schema: p.schema, filters: { or: p.ids.map((id) => ({ id })) } } as never);
        return { deleted: p.ids.length };
      },
    },
  ];
}

const isList = (p: Row) => p.is_array === true || p.is_set === true;

/** JSON Schema of one schema property, as the framework accepts it (one type per parameter). */
export function propertyParam(p: Row, deps: Pick<CrudDeps, "enumOf" | "isLocalizedType" | "isSchema" | "baseOf">): Param {
  const type = String(p.type ?? "");
  const own = typeof p.description === "string" ? p.description : "";
  const scalar = (): Param => {
    if (deps.isLocalizedType(type)) return { type: "object", description: "Map of language to text, e.g. { en, fr }." };
    const values = deps.enumOf(type);
    if (values?.length) return { type: "string", enum: values };
    if (deps.isSchema(type)) return { type: "string", description: `Id of a ${type}.` };
    const base = deps.baseOf(type);
    if (base === "boolean") return { type: "boolean" };
    if (base === "number" || base === "integer") return { type: "number" };
    return { type: "string" };
  };
  const item = scalar();
  if (isList(p)) {
    const { description, ...items } = item;
    return { type: "array", items: items as Row, description: [own, description].filter(Boolean).join(" ") || undefined };
  }
  return { ...item, description: [own, item.description].filter(Boolean).join(" ") || undefined };
}

/** Writable properties of a schema (the id and hidden fields excluded). */
function writable(def: CrudSchemaDef): Row[] {
  return (def.properties ?? []).filter((p) => p.name !== "id" && p.extension !== true && p.ui_access !== "hidden" && p.ui_access !== "read_only");
}

/** Synthesized framework actions for one schema; `run` receives the document id. */
export function synthesizeSchemaActions(
  plugin: string,
  def: CrudSchemaDef,
  deps: Pick<CrudDeps, "enumOf" | "isLocalizedType" | "isSchema" | "baseOf" | "createInput"> & {
    /** True for abstract bases extended by other schemas (e.g. `annotable`): no actions for them. */
    isAbstract?: (name: string) => boolean;
  },
): { op: CrudOp; id: string; title: string; description: string; parameters: ActionParametersSchema; toRecord(params: Row): { action: string; params: Row } }[] {
  if (deps.isAbstract?.(def.name)) return [];
  const props = writable(def);
  if (props.length === 0) return [];
  const label = def.name.replace(/_/g, " ");
  const about = def.description ? ` (${def.description})` : "";
  const params = (list: Row[]) => Object.fromEntries(list.map((p) => [String(p.name), propertyParam(p, deps)]));
  const seeded = deps.createInput(def.name, undefined);
  // Mandatory fields are always asked for (a seeded enum would silently pick a value);
  // non-empty lists and maps only when no default fills them.
  const required = props
    .filter((p) => p.default_value === undefined)
    .filter((p) =>
      p.mandatory === true ||
      (typeof p.min_length === "number" && p.min_length > 0 && (deps.isLocalizedType(String(p.type ?? "")) || seeded[String(p.name)] === undefined)),
    )
    .map((p) => String(p.name));
  const updatable = props.filter((p) => p.constant !== true);
  const out: ReturnType<typeof synthesizeSchemaActions> = [];
  if (!def.singleton) {
    out.push({
      op: "create",
      id: crudActionId(plugin, "create", def.name),
      title: `Create a ${label}`,
      description: `Creates one ${label}${about} and returns it with its id. Omitted properties take their defaults.`,
      parameters: { type: "object", properties: params(props), required, additionalProperties: false },
      toRecord: (values) => ({ action: RECORD_ACTIONS.create, params: { schema: def.name, values } }),
    });
  }
  if (updatable.length > 0) {
    out.push({
      op: "update",
      id: crudActionId(plugin, "update", def.name),
      title: `Update a ${label}`,
      description: `Changes the given properties of one ${label}${about}; the others are kept.`,
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: `Id of the ${label} to update.` }, ...params(updatable) },
        required: ["id"],
        additionalProperties: false,
      },
      toRecord: ({ id, ...patch }) => {
        if (Object.keys(patch).length === 0) throw new Error(`${crudActionId(plugin, "update", def.name)}: give at least one property to change besides "id"`);
        return { action: RECORD_ACTIONS.update, params: { schema: def.name, id, patch } };
      },
    });
  }
  if (!def.singleton) {
    out.push({
      op: "delete",
      id: crudActionId(plugin, "delete", def.name),
      title: `Delete a ${label}`,
      description: `Deletes one ${label}. Refused while mandatory relations of other instances still reference it.`,
      parameters: { type: "object", properties: { id: { type: "string", description: `Id of the ${label} to delete.` } }, required: ["id"], additionalProperties: false },
      toRecord: ({ id }) => ({ action: RECORD_ACTIONS.delete, params: { schema: def.name, ids: [id] } }),
    });
  }
  return out;
}

/** The parameter of an explicit action that receives `key`, if it declares one. */
function explicitParamFor(action: ModelActionDefinition, key: string): string | undefined {
  const props = (action.parameters as { properties?: Row }).properties ?? {};
  if (key in props) return key;
  return undefined;
}
const targetParam = (action: ModelActionDefinition) => (action.parameters as { required?: readonly string[] }).required?.[0];

/** UI edit routing: explicit domain action when it covers the edit, else the generic record action. */
export function createCrudWriter(deps: CrudDeps) {
  const explicitFor = (op: CrudOp, schema: string) => {
    const owner = deps.ownerOf(schema);
    return owner ? deps.explicitAction(crudActionId(owner, op, schema)) : undefined;
  };
  return {
    async setProperty(docId: string, schema: string, id: string, key: string, value: unknown): Promise<void> {
      const action = explicitFor("update", schema);
      const target = action && targetParam(action);
      const param = action && explicitParamFor(action, key);
      if (action && target && param && target !== param) {
        await deps.runModelAction(docId, action.id, { [target]: id, [param]: value });
        return;
      }
      await deps.runModelAction(docId, RECORD_ACTIONS.update, { schema, id, patch: facetPatch(key, value) });
    },
    async createRow(docId: string, schema: string, values: Row | undefined): Promise<unknown> {
      return deps.runModelAction(docId, RECORD_ACTIONS.create, { schema, values: values ?? {} });
    },
    async deleteRows(docId: string, schema: string, ids: string[]): Promise<void> {
      const action = explicitFor("delete", schema);
      const target = action && targetParam(action);
      if (action && target) {
        for (const id of ids) await deps.runModelAction(docId, action.id, { [target]: id });
        return;
      }
      await deps.runModelAction(docId, RECORD_ACTIONS.delete, { schema, ids });
    },
  };
}

export type CrudWriter = ReturnType<typeof createCrudWriter>;
