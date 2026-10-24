/**
 * core-plugin — the MCL foundation every business plugin depends on.
 *
 * Bridges `core-plugin-core` (datasets, schemas, transactions, filtered
 * MclAccess) to the `documents` plugin. No UI of its own.
 */
import type { PluginContext, PluginDefinition, TableDataProvider, TableRow } from "@app/kernel/plugin-api";
import { createCoreRuntime, type CorePluginApi } from "@scfloworg/core-plugin-core";
import "./api";
import { setReact } from "../../_runtime/react";
import { registerRelationType } from "./relation";
import { registerLocalizedTypes } from "./localized";
import { registerEnumSetType } from "./enumSet";
import { registerTagSetType } from "./tagSet";
import { registerProperties, type SchemaInput } from "./properties";
import { registerChildTables } from "./children";

/**
 * Generic table source for every business plugin: `"rows": { "ref":
 * "core-plugin:tableRows" }`. The schema name arrives with the view context
 * (`context.viewId`, by convention the view id IS the schema name) and the
 * document through `context.params.docId`.
 */
function createTableRows(runtime: ReturnType<typeof createCoreRuntime>): TableDataProvider {
  const docIdFrom = (source: Record<string, unknown> | undefined): string | null => {
    const params = (source?.params ?? source) as Record<string, unknown> | undefined;
    const docId = params?.docId;
    return typeof docId === "string" && runtime.isOpen(docId) ? docId : null;
  };
  return {
    async getRows(request, context) {
      const schema = context?.viewId;
      const docId = docIdFrom(context as Record<string, unknown> | undefined);
      if (typeof schema !== "string" || !schema || !docId) return { rows: [], total: 0 };
      const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema });
      const all = [...result.after] as TableRow[];
      const sort = request.sort;
      if (sort) {
        const dir = sort.direction === "desc" ? -1 : 1;
        all.sort((a, b) => {
          const va = (a as Record<string, unknown>)[sort.key];
          const vb = (b as Record<string, unknown>)[sort.key];
          return va === vb ? 0 : va === undefined || va === null ? 1 : vb === undefined || vb === null ? -1 : va < vb ? -dir : dir;
        });
      }
      return { rows: all.slice(request.offset, request.offset + request.limit), total: all.length };
    },
    subscribe: (listener) => runtime.onChange(null, () => listener()),
  };
}

type JsonObjectSchema = {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required?: readonly string[];
  additionalProperties?: boolean;
};
const FRAMEWORK_TYPES = new Set(["string", "number", "boolean", "array", "object"]);

/**
 * The framework validates one JSON type per parameter. Union parameters
 * (`anyOf`, e.g. "string or language map") would always be refused, so they
 * leave the declared properties (extra parameters are then allowed), stay
 * required when they were, and are described in a note for the AI. The model
 * action validates them itself.
 */
export function toFrameworkParameters(schema: JsonObjectSchema): { schema: JsonObjectSchema; note: string } {
  const properties: JsonObjectSchema["properties"] = {};
  const notes: string[] = [];
  for (const [name, prop] of Object.entries(schema.properties ?? {})) {
    if (typeof prop.type === "string" && FRAMEWORK_TYPES.has(prop.type)) properties[name] = prop;
    else notes.push(`- ${name}: ${String(prop.description ?? "")} (${unionLabel(prop)})`);
  }
  if (notes.length === 0) return { schema, note: "" };
  const { additionalProperties: _drop, ...rest } = schema;
  return { schema: { ...rest, properties }, note: `Other parameters:\n${notes.join("\n")}` };
}
function unionLabel(prop: Record<string, unknown>): string {
  const variants = Array.isArray(prop.anyOf) ? (prop.anyOf as Record<string, unknown>[]) : [];
  return variants.map((v) => (v.type === "object" ? "map of language to string, e.g. {en, fr}" : String(v.type))).join(" or ") || "any";
}

const plugin: PluginDefinition = {
  id: "core-plugin",
  name: "Core (MCL documents)",
  version: "0.1.0",
  description: "One MCL dataset per document, shared schemas, undo / redo, MclAccess.",
  dependsOn: ["documents"],

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    const docs = ctx.useApi("documents");
    if (!docs) throw new Error("core-plugin needs the documents plugin");

    const runtime = createCoreRuntime();
    await runtime.init();

    registerRelationType(ctx, runtime, () => docs.model.get().activeDocId);
    registerLocalizedTypes(ctx);
    registerEnumSetType(ctx);
    registerTagSetType(ctx, runtime, () => docs.model.get().activeDocId);
    const properties = registerProperties(ctx, runtime, docs.model);
    const children = registerChildTables(ctx, runtime, { tableRows: createTableRows(runtime) }, properties);

    // Universal CRUD handlers for tables bound to "core-plugin:tableRows".
    // The schema is `payload.schema` or the view id carried by the context.
    type RowPayload = Record<string, unknown> & {
      schema?: string;
      context?: Record<string, unknown>;
      values?: Record<string, unknown>;
      rowId?: string;
      rowIds?: string[];
      key?: string;
      value?: unknown;
    };
    const resolve = (p: RowPayload | undefined) => {
      if (!p) return null;
      const c = p.context ?? {};
      const params = (c.params ?? {}) as Record<string, unknown>;
      const docId = [p.docId, params.docId, c.docId].find((d) => typeof d === "string" && runtime.isOpen(d)) as string | undefined;
      const schema = typeof p.schema === "string" ? p.schema : typeof c.viewId === "string" ? c.viewId : undefined;
      return docId && schema ? { locator: runtime.locatorOf(docId), schema } : null;
    };
    const run = (locator: string, command: unknown) => runtime.mcl.runCommand(locator, command as never);

    ctx.registerHandler<RowPayload>("core-plugin/row.create", async ({ payload }) => {
      const t = resolve(payload);
      if (t) await run(t.locator, { kind: "create", schema: t.schema, input: properties.createInput(t.schema, payload?.values as never) });
    });
    ctx.registerHandler<RowPayload>("core-plugin/row.update", async ({ payload }) => {
      const t = resolve(payload);
      if (!t || !payload?.rowId || !payload.key) return;
      await properties.updateProperty(t.locator, t.schema, payload.rowId, payload.key, payload.value);
    });
    ctx.registerHandler<RowPayload>("core-plugin/row.delete", async ({ payload }) => {
      const t = resolve(payload);
      const ids = payload?.rowIds ?? [];
      if (!t || ids.length === 0) return;
      await run(t.locator, { kind: "delete", schema: t.schema, filters: { or: ids.map((id) => ({ id })) } });
    });

    const api: CorePluginApi = {
      mcl: runtime.mcl,
      locatorOf: runtime.locatorOf,
      isOpen: runtime.isOpen,
      onChange: runtime.onChange,
      registerModelActions(actions) {
        runtime.registerModelActions(actions);
        // Bridge each model action to the framework registry so UIs and the AI can run it.
        // The framework owns the transaction; runModelAction joins it.
        for (const action of actions) {
          const adapted = toFrameworkParameters(action.parameters as unknown as JsonObjectSchema);
          ctx.actions.register({
            id: action.id,
            title: action.title,
            description: adapted.note ? `${action.description}\n${adapted.note}` : action.description,
            parameters: adapted.schema as never,
            run: async (params, context) => {
              // Selection document first, then the active document (AI calls often have no selection).
              const candidates = [context.docId, docs.model.get().activeDocId];
              const docId = candidates.find((d): d is string => typeof d === "string" && runtime.isOpen(d));
              try {
                if (!docId) throw new Error(`Action ${action.id} needs an open document`);
                return await runtime.runModelAction(docId, action.id, params ?? {});
              } catch (error) {
                // Full error in the browser console: chat cards may truncate it.
                console.error(`[core-plugin] action ${action.id} failed`, { params, docId, error });
                throw error;
              }
            },
          });
        }
      },
      getModelActions: () => runtime.getModelActions(),
      runModelAction: (docId, actionId, params) => runtime.runModelAction(docId, actionId, params),
      async registerSchemas(pluginId, schemas) {
        await runtime.registerSchemas(pluginId, schemas);
        properties.trackSchemas(pluginId, schemas as unknown as SchemaInput);
        const input = schemas as unknown as SchemaInput;
        children.track(((Array.isArray(input) ? input : input.schemas) ?? []) as Record<string, unknown>[]);
      },
      registerDocumentType(type) {
        return docs.registerDocumentType({
          id: type.id,
          title: type.title,
          extensions: type.extensions ?? ["json"],
          defaultExtension: type.defaultExtension,
          defaultViews: type.defaultViews,
          async create(docId) {
            const locator = await runtime.createDocument(docId);
            // Extension field (not yet in CoreDocumentType): the plugin whose singletons are seeded.
            await properties.seedSingletons((type as { schemaOwner?: string }).schemaOwner, locator);
            await type.onCreate?.(docId, runtime.mcl, locator);
          },
          load: async (docId, data) => {
            await runtime.loadDocument(docId, data);
          },
          save: (docId) => runtime.saveDocument(docId),
          dispose: (docId) => runtime.disposeDocument(docId),
          history: runtime.history,
        });
      },
    };

    ctx.provideApi(api);
  },
};

export default plugin;
