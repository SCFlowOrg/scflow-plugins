/**
 * core-plugin — the MCL foundation every business plugin depends on.
 *
 * Bridges `core-plugin-core` (datasets, schemas, transactions, filtered
 * MclAccess) to the `documents` plugin. No UI of its own.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { createCoreRuntime, type CorePluginApi } from "core-plugin-core";
import "./api";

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
