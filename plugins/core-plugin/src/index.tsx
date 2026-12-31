/**
 * core-plugin — the MCL foundation every business plugin depends on.
 *
 * Bridges `document-runtime-core` (an environment, a workspace, transactions,
 * filtered MclAccess) to the `documents` plugin. No UI of its own.
 */
import type { PluginContext, PluginDefinition, TableDataProvider, TableRow } from "@app/kernel/plugin-api";
import { createDocumentRuntime, qualifyingAccess, type CorePluginApi, type DocsCatalogHost, type DocumentRuntime, type SkillCatalogHost, type StateProviderHost } from "document-runtime-core";
import "./api";
import { setReact } from "../../_runtime/react";
import { registerRelationType } from "./relation";
import { registerLanguageCommand } from "./languages";
import { registerSpreadsheet } from "./spreadsheet";
import uiManifest from "../ui.json";
import { registerLocalizedTypes } from "./localized";
import { registerEnumSetType } from "./enumSet";
import { registerTagSetType } from "./tagSet";
import { registerProperties, type SchemaInput } from "./properties";
import { registerChildTables } from "./children";
import { documentStateProvider } from "./traceState";
import { createTableWriter, type TableWriter } from "./tableWriter";
import { refusalMessage } from "./refusal";

/**
 * Generic table source for every business plugin: `"rows": { "ref":
 * "core-plugin:tableRows" }`. The schema name arrives with the view context
 * (`context.viewId`, by convention the view id IS the schema name) and the
 * document through `context.params.docId`.
 */
function createTableRows(runtime: DocumentRuntime): TableDataProvider {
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
      const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: runtime.qualify(schema) });
      const all = (result.after as Record<string, unknown>[]).map(runtime.flattenFacets) as TableRow[];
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

type ExplicitAction = { id: string; parameters?: unknown };
type Row = Record<string, unknown>;

/** A manifest as the short-named tables and forms read it: names of dependencies lose their namespace. */
function localNames(manifest: { schemas?: Row[]; scalar_types?: Row[] }): { schemas: Row[]; scalar_types: Row[] } {
  const short = (name: unknown) => (typeof name === "string" && !name.startsWith("{") ? name.slice(name.lastIndexOf(".") + 1) : name);
  return {
    scalar_types: manifest.scalar_types ?? [],
    schemas: (manifest.schemas ?? []).map((schema) => ({
      ...schema,
      ...(schema.extends ? { extends: short(schema.extends) } : {}),
      properties: ((schema.properties ?? []) as Row[]).map((property) => ({ ...property, type: short(property.type) })),
    })),
  };
}

const plugin: PluginDefinition = {
  id: "core-plugin",
  name: "Core (MCL documents)",
  version: "0.1.7",
  description: "One MCL dataset per document, shared schemas, undo / redo, MclAccess.",
  dependsOn: ["documents"],

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    const docs = ctx.useApi("documents");
    if (!docs) throw new Error("core-plugin needs the documents plugin");

    const documents = createDocumentRuntime();
    // The generic tables and forms name a schema by the short name of its view.
    const runtime: DocumentRuntime = { ...documents, mcl: qualifyingAccess(documents.mcl, documents.qualify) };

    registerRelationType(ctx, runtime, () => docs.model.get().activeDocId);
    registerLocalizedTypes(ctx, runtime, () => docs.model.get().activeDocId);
    registerLanguageCommand(ctx, runtime, () => docs.model.get().activeDocId);
    registerSpreadsheet(ctx, runtime, () => docs.model.get().activeDocId, (docId) => docs.model.get().activeViewKey?.[docId]);
    ctx.ui.apply(uiManifest as never);
    registerEnumSetType(ctx);
    registerTagSetType(ctx, runtime, () => docs.model.get().activeDocId);
    const writerRef: { current: TableWriter | null } = { current: null };
    const properties = registerProperties(ctx, runtime, docs.model, writerRef);
    const children = registerChildTables(ctx, runtime, { tableRows: createTableRows(runtime) }, properties, writerRef);

    /** Document of a framework action call: the selection document first, then the active one. */
    const docOf = (context: { docId?: string }) =>
      [context.docId, docs.model.get().activeDocId].find((d): d is string => typeof d === "string" && runtime.isOpen(d));

    /** Schemas whose generated actions stay out of the AI tools: presentation records with their own actions. */
    const crudHidden = new Set<string>();
    /** Ids of the actions already offered to the framework. */
    const exposed = new Set<string>();
    /** Offers the actions of the modules; the target document is resolved at each call. */
    const exposeActions = async () => {
      const generated = (id: string) => [...crudHidden].some((name) => id.endsWith(`/create_${name}`) || id.endsWith(`/update_${name}`) || id.endsWith(`/delete_${name}`));
      for (const action of await runtime.actionsOfModules()) {
        if (exposed.has(action.id)) continue;
        exposed.add(action.id);
        ctx.actions.register({
          ...(action as never as object),
          ...(generated(action.id) ? { exposure: "hidden" } : {}),
          id: action.id,
          run: async (params: Record<string, unknown> | undefined, context: { docId?: string }) => {
            const docId = docOf(context);
            try {
              if (!docId) throw new Error(`Action ${action.id} needs an open document`);
              return await runtime.runStep(docId, action.id, params ?? {});
            } catch (error) {
              // Full error in the browser console: chat cards may truncate it.
              console.error(`[core-plugin] action ${action.id} failed`, { params, docId, error });
              throw error;
            }
          },
        } as never);
      }
    };
    /** The `ai` plugins that take the skills of the modules, with the removal of each catalogue. */
    const skillHosts = new Map<SkillCatalogHost, () => void>();
    /** Hands the skills of the installed modules to `host`; registering again replaces the catalogue. */
    const offerSkillsTo = (host: SkillCatalogHost) => {
      try {
        skillHosts.set(host, host.registerSkillCatalog(ctx.pluginId, { skills: runtime.skills(), load: runtime.loadSkill }));
      } catch (error) {
        // A duplicate id or an id of another plugin: the actions stay offered without the skills.
        console.error("[core-plugin] the skills of the modules were refused", error);
      }
    };
    const removeSkills = (host: SkillCatalogHost) => {
      skillHosts.get(host)?.();
      skillHosts.delete(host);
    };
    // The documentation of the installed modules joins the catalogue of the application (F1, assistants).
    const removeDocsSource = ctx.docs.registerSource(runtime.docsSource);
    /** The `ai` plugins that take the documentation catalogue, with the removal of each. */
    const docsHosts = new Map<DocsCatalogHost, () => void>();
    const removeDocs = (host: DocsCatalogHost) => {
      docsHosts.get(host)?.();
      docsHosts.delete(host);
    };
    /** The `ai` plugins that record the documents in their traces, with the removal of each. */
    const stateHosts = new Map<object, () => void>();
    const removeState = (host: object) => {
      stateHosts.get(host)?.();
      stateHosts.delete(host);
    };
    ctx.on<{ id?: string }>("plugins/deactivated", (event) => {
      if (event.payload?.id !== ctx.pluginId) return;
      for (const host of [...skillHosts.keys()]) removeSkills(host);
      for (const host of [...docsHosts.keys()]) removeDocs(host);
      removeDocsSource();
      for (const host of [...stateHosts.keys()]) removeState(host);
    });

    /** Shows a refused edit to the user: event log plus a modal error box when interactive. */
    const reportRefusal = (error: unknown) => {
      const message = refusalMessage(error);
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
    // Values set at creation only, by `schema.key`, with the reason a change is refused.
    const frozen = new Map<string, string>();
    const baseWriter = createTableWriter(runtime, frozen);
    writerRef.current = {
      ...baseWriter,
      setProperty: reporting(baseWriter.setProperty),
      createRow: reporting(baseWriter.createRow),
      deleteRows: reporting(baseWriter.deleteRows),
    };
    const writer = writerRef.current;

    /** An environment keeps one version of a module: closing the documents, with their offer to save, then restarting. */
    const offerRestart = async () => {
      const dialogs = ctx.getServices().dialogs;
      const answer = await dialogs?.choose({
        title: "Restart to update",
        message: "A plugin brings a new version of its model. Open documents are closed, with an offer to save them, and each is aligned when it is opened again.",
        choices: [{ id: "restart", label: "Close and restart" }, { id: "later", label: "Later", variant: "outline" }],
      });
      if (answer !== "restart") return;
      for (const document of docs.model.get().documents) {
        if (runtime.isOpen(document.id)) ctx.emit("documents/document.close", { docId: document.id });
      }
      const waitUntilClosed = () => {
        if (docs.model.get().documents.some((document) => runtime.isOpen(document.id))) return;
        stop();
        location.reload();
      };
      const stop = docs.model.subscribe(waitUntilClosed);
      waitUntilClosed();
    };

    /** What opening found, told to the user; a major upgrade offers a copy of the file as it was. */
    const reportOpening = async (docId: string, data: unknown, text?: string) => {
      const report = runtime.openingReport(docId);
      const services = ctx.getServices();
      if (report.violations.length > 0 || report.refusal) {
        const lines = report.violations.slice(0, 10).map((entry) => entry.message ?? `${entry.schema} ${entry.key}: ${entry.rule}`);
        const more = report.violations.length > 10 ? [`and ${report.violations.length - 10} more`] : [];
        await services.dialogs?.choose({
          title: "Opened read only",
          message: ["This document cannot be edited with the installed model:", ...lines, ...more, ...(report.refusal ? [report.refusal] : [])].join("\n"),
          choices: [{ id: "ok", label: "OK" }],
        });
      } else if (runtime.isReadOnly(docId)) {
        void services.notifications.notify("Opened read only", "A module of this document is missing, or newer than the installed one.");
      }
      if (report.major.length > 0) {
        const answer = await services.dialogs?.choose({
          title: "Model upgraded",
          message: report.major.map((entry) => `${entry.module}: ${entry.from} to ${entry.to}`).join("\n"),
          choices: [{ id: "copy", label: "Save a copy of the previous file" }, { id: "skip", label: "Continue", variant: "outline" }],
        });
        if (answer === "copy") await services.files.saveTextFile(text ?? JSON.stringify(data, null, 2), { suggestedName: "previous-version.json" });
      }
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
      selectedRows: properties.selectedRows,
      locatorOf: runtime.locatorOf,
      isOpen: runtime.isOpen,
      onChange: runtime.onChange,
      registerModelActions(actions) {
        runtime.registerHostActions(actions);
      },
      registerImportFollowUp: runtime.registerImportFollowUp,
      hasImportFollowUp: runtime.hasImportFollowUp,
      suggestsImportFollowUp: runtime.suggestsImportFollowUp,
      runOutsideHistory: runtime.runOutsideHistory,
      getModelActions: () => runtime.getHostActions(),
      freezeProperty: (schema, key, reason) => void frozen.set(`${schema}.${key}`, reason),
      isReadOnly: runtime.isReadOnly,
      modulesOf: runtime.modulesOf,
      guidelines: runtime.guidelines,
      languagesOf: runtime.languagesOf,
      setLanguages: runtime.setLanguages,
      ensureModule: runtime.ensureModule,
      installedManifests: runtime.installedManifests,
      convertibleManifests: runtime.convertibleManifests,
      runModelAction: (docId, actionId, params) => runtime.runModelAction(docId, actionId, params),
      async installModules(pluginId, modules, options) {
        try {
          runtime.installModules(modules);
        } catch (error) {
          // Another version of an installed module: an environment keeps one for its life.
          console.warn("[core-plugin] a module changed", error);
          void offerRestart();
          return;
        }
        const manifests = modules.map((module) => localNames(module.manifest as never));
        const schemas = manifests.flatMap((manifest) => manifest.schemas).filter((schema) => !schema.facet_of);
        const input = { scalar_types: manifests.flatMap((manifest) => manifest.scalar_types), schemas } as unknown as SchemaInput;
        properties.trackSchemas(pluginId, input);
        children.track(schemas as never);
        for (const name of options?.crudHidden ?? []) crudHidden.add(name);
        runtime.excludeFromSpreadsheets(options?.notExported ?? []);
        await exposeActions();
        // After the actions: a skill is offered only when every action it uses is.
        for (const host of skillHosts.keys()) offerSkillsTo(host);
        // The installed modules gave their topics: the merged catalogue lists the sources again.
        await (await ctx.docs.catalogue()).refresh();
      },
      offerDocs(host) {
        removeDocs(host);
        try {
          docsHosts.set(host, host.registerDocsCatalog(ctx.pluginId, () => ctx.docs.catalogue()));
        } catch (error) {
          // Another plugin already hands the catalogue: one host at a time.
          console.error("[core-plugin] the documentation catalogue was refused", error);
        }
        return () => removeDocs(host);
      },
      offerState<P>(host: StateProviderHost<P>) {
        removeState(host);
        try {
          const provider = documentStateProvider(ctx, documents, () => docs.model.get()) as P;
          const off = host.registerStateProvider?.(ctx.pluginId, provider);
          if (off) stateHosts.set(host, off);
        } catch (error) {
          // An older application, or the id is taken: traces then hold no state.
          console.error("[core-plugin] the state provider was refused", error);
        }
        return () => removeState(host);
      },
      offerSkills(host) {
        offerSkillsTo(host);
        return () => removeSkills(host);
      },
      registerDocumentType(type) {
        return docs.registerDocumentType({
          id: type.id,
          title: type.title,
          extensions: type.extensions ?? ["json"],
          defaultExtension: type.defaultExtension,
          defaultViews: type.defaultViews,
          async create(docId) {
            const locator = await runtime.createDocument(docId, type.modules, { type: type.id, title: "", languages: [ctx.i18n.locale] });
            await type.onCreate?.(docId, runtime.mcl, locator);
          },
          load: async (docId, data, text) => {
            await runtime.loadDocument(docId, data, { type: type.id, title: "" });
            void reportOpening(docId, data, text);
          },
          save: (docId) => runtime.saveDocument(docId),
          sections: ["modules", "model", "data"],
          ...(type.convertData ? { convertData: type.convertData } : {}),
          dispose: (docId) => runtime.disposeDocument(docId),
          history: runtime.history as never,
        });
      },
    };

    ctx.provideApi(api);
  },
};

export default plugin;
