/**
 * scflow — business plugin of the supply chain flow model. Schemas come from
 * `@scfloworg/scflow-core` (+ graph schemas from scflow-graph-core); tables are
 * generated (`bun run gen:tables scflow --document scflow-model --include packages/scflow-graph-core/schemas.yaml`) and fed by
 * core-plugin's generic tableRows and row.create/update/delete. The graph view
 * is wired in graph.ts.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS } from "scflow-graph-core";
import { registerGraph } from "./graph";

const DOC_TYPE = "scflow-model";

const plugin: PluginDefinition = {
  id: "scflow",
  name: "SCFLOW model",
  version: "0.1.0",
  description: "Supply chain flow model stored as an MCL document.",
  dependsOn: ["core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("scflow needs core-plugin");

    await core.registerSchemas("scflow", {
      scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
      schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
    } as never);
    registerGraph(ctx, core);
    await ctx.ui.load("ui.json");

    core.registerDocumentType({
      id: DOC_TYPE,
      title: ctx.i18n.key("document.model"),
      schemaOwner: "scflow",
    } as never);

    ctx.registerHandler("scflow/new", () => {
      ctx.emit("documents/document.new", { typeId: DOC_TYPE });
    });
  },
};

export default plugin;
