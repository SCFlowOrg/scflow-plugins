/**
 * core-plugin — the MCL foundation every business plugin depends on.
 *
 * Bridges `core-plugin-core` (datasets, schemas, transactions, filtered
 * MclAccess) to the `documents` plugin. No UI of its own.
 */
import { stackSafeHistory } from "./history";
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
import { toFrameworkParameters, type JsonObjectSchema } from "./actionParams";
import { createCrudWriter, recordActions, synthesizeSchemaActions, type CrudWriter } from "./crud";
import type { ModelActionDefinition } from "@scfloworg/core";

/** Plugins whose schemas are already in the built-in model of each runtime. */
const registeredSchemaPlugins = new WeakMap<object, Set<string>>();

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
    const writerRef: { current: CrudWriter | null } = { current: null };
    const properties = registerProperties(ctx, runtime, docs.model, writerRef);
    const children = registerChildTables(ctx, runtime, { tableRows: createTableRows(runtime) }, properties, writerRef);

    /** Document of a framework action call: the selection document first, then the active one. */
    const docOf = (context: { docId?: string }) =>
      [context.docId, docs.model.get().activeDocId].find((d): d is string => typeof d === "string" && runtime.isOpen(d));

    // ---- Schema-driven CRUD: every user edit is a model action (crud.ts). ----
    /** schema -> plugin that registered it. */
    const schemaOwners = new Map<string, string>();
    /** Schemas whose synthesized CRUD actions stay internal (not offered to UIs and the AI). */
    const crudHidden = new Set<string>();
    /** Explicit business actions by id; they shadow synthesized ones. */
    const explicit = new Map<string, ModelActionDefinition>();
    /** Ids of synthesized actions already offered to the framework. */
    const exposed = new Set<string>();
    runtime.registerModelActions(recordActions(properties.schemaDef, properties.createInput));
    /** Shows a refused edit to the user: event log plus a modal error box when interactive. */
    const reportRefusal = (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[core-plugin] edit refused", error);
      const services = ctx.getServices();
      void services.notifications.notify("Change refused", message);
      void services.dialogs?.choose({ title: "Change refused", message, choices: [{ id: "ok", label: "OK" }] });
    };
    /** Wraps a writer method so every UI edit path (properties, tables, child lists) reports refusals, then rethrows. */
    const reporting = <A extends unknown[], R>(fn: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
      try {
        return await fn(...args);
      } catch (error) {
        reportRefusal(error);
        throw error;
      }
    };
    const baseWriter = createCrudWriter({
      schemaDef: properties.schemaDef,
      ownerOf: (schema) => schemaOwners.get(schema),
      createInput: properties.createInput,
      enumOf: properties.enumOf,
      isLocalizedType: properties.isLocalizedType,
      isSchema: (type) => properties.schemaDef(type) !== undefined,
      baseOf: properties.baseOf,
      explicitAction: (id) => explicit.get(id),
      runModelAction: (docId, actionId, params) => runtime.runModelAction(docId, actionId, params),
    });
    writerRef.current = {
      ...baseWriter,
      setProperty: reporting(baseWriter.setProperty),
      createRow: reporting(baseWriter.createRow),
      deleteRows: reporting(baseWriter.deleteRows),
    };
    const writer = writerRef.current;

    /** Offer synthesized actions for schemas without an explicit action of the same id. */
    let exposeTimer: ReturnType<typeof setTimeout> | undefined;
    const exposeCrud = () => {
      exposeTimer = undefined;
      const bases = new Set<string>();
      for (const [schema] of schemaOwners) {
        const ext = (properties.schemaDef(schema) as { extends?: unknown } | undefined)?.extends;
        for (const b of Array.isArray(ext) ? ext : [ext]) if (typeof b === "string") bases.add(b);
      }
      for (const [schema, owner] of schemaOwners) {
        const def = properties.schemaDef(schema);
        if (!def || crudHidden.has(schema)) continue;
        const deps = {
          enumOf: properties.enumOf,
          isLocalizedType: properties.isLocalizedType,
          isSchema: (type: string) => properties.schemaDef(type) !== undefined,
          baseOf: properties.baseOf,
          createInput: properties.createInput,
          isAbstract: (name: string) => bases.has(name),
        };
        for (const synth of synthesizeSchemaActions(owner, def, deps)) {
          if (explicit.has(synth.id) || exposed.has(synth.id)) continue;
          exposed.add(synth.id);
          ctx.actions.register({
            id: synth.id,
            title: synth.title,
            description: synth.description,
            parameters: synth.parameters,
            kind: "action",
            run: async (params, context) => {
              const docId = docOf(context);
              if (!docId) throw new Error(`Action ${synth.id} needs an open document`);
              const record = synth.toRecord((params ?? {}) as Record<string, unknown>);
              return runtime.runModelAction(docId, record.action, record.params);
            },
          });
        }
      }
    };
    // Deferred: business plugins register their explicit actions right after their schemas.
    const scheduleExpose = () => {
      if (exposeTimer === undefined) exposeTimer = setTimeout(exposeCrud, 0);
    };

    /** Runs an edit; the writer already reported a refusal, so only rethrow to roll back. */
    const guarded = async (work: () => Promise<unknown>) => {
      await work();
    };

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
      return docId && schema ? { docId, schema } : null;
    };

    ctx.registerHandler<RowPayload>("core-plugin/row.create", async ({ payload }) => {
      const t = resolve(payload);
      if (t) await guarded(() => writer.createRow(t.docId, t.schema, payload?.values));
    });
    ctx.registerHandler<RowPayload>("core-plugin/row.update", async ({ payload }) => {
      const t = resolve(payload);
      if (!t || !payload?.rowId || !payload.key) return;
      await guarded(() => writer.setProperty(t.docId, t.schema, payload.rowId!, payload.key!, payload.value));
    });
    ctx.registerHandler<RowPayload>("core-plugin/row.delete", async ({ payload }) => {
      const t = resolve(payload);
      const ids = payload?.rowIds ?? [];
      if (!t || ids.length === 0) return;
      await guarded(() => writer.deleteRows(t.docId, t.schema, ids));
    });

    const api: CorePluginApi = {
      mcl: runtime.mcl,
      locatorOf: runtime.locatorOf,
      isOpen: runtime.isOpen,
      onChange: runtime.onChange,
      registerModelActions(actions) {
        runtime.registerModelActions(actions);
        for (const action of actions) explicit.set(action.id, action);
        // Bridge each model action to the framework registry so UIs and the AI can run it.
        // The framework owns the transaction; runModelAction joins it.
        for (const action of actions) {
          const adapted = toFrameworkParameters(action.parameters as unknown as JsonObjectSchema);
          ctx.actions.register({
            id: action.id,
            title: action.title,
            description: adapted.note ? `${action.description}\n${adapted.note}` : action.description,
            parameters: adapted.schema as never,
            // "read" actions run outside any transaction and need no AI approval.
            kind: action.kind ?? "action",
            run: async (params, context) => {
              // Selection document first, then the active document (AI calls often have no selection).
              const docId = docOf(context);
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
      // Extension (not yet in CorePluginApi): `options.crudHidden` lists schemas whose
      // synthesized CRUD actions stay internal, e.g. presentation records with their own actions.
      async registerSchemas(pluginId, schemas, options?: { crudHidden?: string[] }) {
        // The shared built-in model outlives a business plugin: when the plugin is
        // disabled then enabled again, its schemas are already there and creating
        // them twice fails ("scalar type ... already exists"). Register once.
        const registered = registeredSchemaPlugins.get(runtime) ?? registeredSchemaPlugins.set(runtime, new Set()).get(runtime)!;
        if (!registered.has(pluginId)) {
          await runtime.registerSchemas(pluginId, schemas);
          registered.add(pluginId);
        }
        properties.trackSchemas(pluginId, schemas as unknown as SchemaInput);
        const input = schemas as unknown as SchemaInput;
        const list = ((Array.isArray(input) ? input : input.schemas) ?? []) as Record<string, unknown>[];
        children.track(list);
        for (const s of list) if (typeof s.name === "string") schemaOwners.set(s.name, pluginId);
        for (const name of options?.crudHidden ?? []) crudHidden.add(name);
        scheduleExpose();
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
          history: stackSafeHistory(runtime),
        });
      },
    };

    ctx.provideApi(api);
  },
};

export default plugin;
