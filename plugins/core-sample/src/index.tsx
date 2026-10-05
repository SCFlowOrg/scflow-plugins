/**
 * core-sample — a minimal business plugin on top of core-plugin: one schema,
 * one document type, one table view. All logic lives in `core-sample-core`
 * and receives the MclAccess by injection.
 *
 * The table is fully declarative: rows come from core-plugin's generic
 * "core-plugin:tableRows" ref (the view id in ui.json is the schema name)
 * and CRUD goes through core-plugin's generic row.create/update/delete
 * handlers — no handler code here.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { SAMPLE_SCHEMAS, addTask } from "core-sample-core";

const DOC_TYPE = "sample-tasks";

const plugin: PluginDefinition = {
  id: "core-sample",
  name: "Core sample (tasks)",
  version: "0.1.0",
  description: "Sample business plugin: a task list stored as an MCL document.",
  dependsOn: ["core-plugin"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("core-sample needs core-plugin");

    await core.registerSchemas("core-sample", SAMPLE_SCHEMAS);
    await ctx.ui.load("ui.json");

    core.registerDocumentType({
      id: DOC_TYPE,
      title: ctx.i18n.key("document.tasks"),
      async onCreate(_docId, mcl, locator) {
        await addTask(mcl, locator, { title: ctx.i18n.t("task.first") });
      },
    });
  },
};

export default plugin;
