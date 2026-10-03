/**
 * core-sample — a minimal business plugin on top of core-plugin: one schema,
 * one document type, one table view. All logic lives in `core-sample-core`
 * and receives the MclAccess by injection.
 */
import type { PluginContext, PluginDefinition, TableDataProvider } from "@app/kernel/plugin-api";
import { SAMPLE_SCHEMAS, addTask, listTasks, removeTasks, updateTask, type SampleTask } from "core-sample-core";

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

    const docIdFrom = (source: Record<string, unknown> | undefined): string | null => {
      const params = (source?.params ?? source) as Record<string, unknown> | undefined;
      const docId = params?.docId;
      return typeof docId === "string" && core.isOpen(docId) ? docId : null;
    };

    const rows: TableDataProvider = {
      async getRows(request, context) {
        const docId = docIdFrom(context);
        if (!docId) return { rows: [], total: 0 };
        const all = await listTasks(core.mcl, core.locatorOf(docId));
        return { rows: all.slice(request.offset, request.offset + request.limit) as never, total: all.length };
      },
      subscribe: (listener) => core.onChange(null, () => listener()),
    };

    ctx.ui.define({ tables: { taskRows: rows } });
    await ctx.ui.load("ui.json");

    core.registerDocumentType({
      id: DOC_TYPE,
      title: ctx.i18n.key("document.tasks"),
      async onCreate(_docId, mcl, locator) {
        await addTask(mcl, locator, { title: ctx.i18n.t("task.first") });
      },
    });

    type Payload = Record<string, unknown> & { docId?: string };
    const target = (payload: Payload | undefined) => {
      const docId = docIdFrom(payload) ?? docIdFrom(payload?.context as Record<string, unknown>);
      return docId ? core.locatorOf(docId) : null;
    };

    ctx.registerHandler<Payload & { values?: Partial<SampleTask> }>("core-sample/task.add", async ({ payload }) => {
      const locator = target(payload);
      if (locator) await addTask(core.mcl, locator, payload?.values ?? {});
    });

    ctx.registerHandler<Payload & { rowId?: string; key?: string; value?: unknown }>(
      "core-sample/task.update",
      async ({ payload }) => {
        const locator = target(payload);
        if (!locator || !payload?.rowId || !payload.key) return;
        await updateTask(core.mcl, locator, payload.rowId, { [payload.key]: payload.value });
      },
    );

    ctx.registerHandler<Payload & { rowIds?: string[] }>("core-sample/task.remove", async ({ payload }) => {
      const locator = target(payload);
      if (locator) await removeTasks(core.mcl, locator, payload?.rowIds ?? []);
    });
  },
};

export default plugin;
