/**
 * core-plugin — the MCL foundation every business plugin depends on.
 *
 * Bridges `core-plugin-core` (datasets, schemas, transactions, filtered
 * MclAccess) to the `documents` plugin. No UI of its own.
 */
import type { PluginContext, PluginDefinition, TableDataProvider, TableRow } from "@app/kernel/plugin-api";
import { createCoreRuntime, type CorePluginApi } from "core-plugin-core";
import "./api";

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
    const docs = ctx.useApi("documents");
    if (!docs) throw new Error("core-plugin needs the documents plugin");

    const runtime = createCoreRuntime();
    await runtime.init();

    ctx.ui.define({ tables: { tableRows: createTableRows(runtime) } });

    const api: CorePluginApi = {
      mcl: runtime.mcl,
      locatorOf: runtime.locatorOf,
      isOpen: runtime.isOpen,
      onChange: runtime.onChange,
      registerSchemas: runtime.registerSchemas,
      registerDocumentType(type) {
        return docs.registerDocumentType({
          id: type.id,
          title: type.title,
          extensions: type.extensions ?? ["json"],
          defaultExtension: type.defaultExtension,
          defaultViews: type.defaultViews,
          async create(docId) {
            const locator = await runtime.createDocument(docId);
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
