/**
 * scflow — business plugin of the supply chain flow model. Schemas come from
 * `@scfloworg/scflow-core` (+ graph schemas from scflow-graph-core); tables are
 * generated (`bun run gen:tables scflow --document scflow-model --include packages/scflow-graph-core/schemas.yaml`) and fed by
 * core-plugin's generic tableRows and row.create/update/delete. The graph view
 * is wired in graph.ts.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { addCreatedToGraph, applyDefaultScopes, ensureGraph, findGraph, GRAPH_ACTIONS, GRAPH_SCHEMAS, snapshotModel, type ModelSnapshot } from "scflow-graph-core";
import { withGraphFollowUp } from "./actions";
import { registerGraph } from "./graph";
import { registerNotes } from "./notes";
import { registerOverrideType } from "./override";
import { setReact } from "../../_runtime/react";

const DOC_TYPE = "scflow-model";
let disposeGraph: (() => void) | undefined;
let disposeNotes: (() => void) | undefined;

const AI_GUIDELINES = [
  "Prefer the scflow_* action tools (create_actor, connect_actors, define_process, ...) over apply_script: they resolve references by name, fill defaults and keep the model consistent. Use apply_script only for what no action covers.",
  "An actor always has a type (actor_type); by default its display_name is the display_name of its type. Create the actor_type first when it does not exist.",
  "The scope of an actor is NOT filled automatically by a script. When you create an actor and the user gave no scope, read its actor_type's default_scope (describe_dataset or a query) and, if it is set, put scope: <that scope id> explicitly in the actor's create input. Only tell the user an actor is in a scope when the script sets it.",
  "A flow links a source actor to a destination actor and has one flow domain; the two actors' types must share that domain. Several flows may link the same two actors, even with the same domain.",
  "When the user asks for flows between actors without a domain, create one flow per domain their types have in common.",
  "Graph schemas (flow_graph, graph_node, graph_edge, graph_lane) are presentation: new scopes, actors and flows are added to the graph automatically. New scopes appear as lanes below existing scopes without overlap. Newly held items appear inside their actor when it is displayed in the graph. Never create graph_lane, graph_node or graph_edge yourself.",
  "To change how the graph looks, use the graph action tools: scflow_style_actor_type / style_item_type / style_transformation_type (node color, icon, shape), scflow_style_scope (lane color), scflow_format_edge (edge color, line style, routing), scflow_set_graph_orientation, scflow_move_node, scflow_show_note_annotation / hide_note_annotation. Never edit graph records with apply_script.",
  "Write display_name in English and French when you can ({ en, fr }).",
];

const plugin: PluginDefinition = {
  id: "scflow",
  name: "SCFLOW model",
  version: "0.1.0",
  description: "Supply chain flow model stored as an MCL document.",
  dependsOn: ["core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    registerOverrideType(ctx);
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("scflow needs core-plugin");

    await core.registerSchemas("scflow", {
      scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
      schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
    } as never);
    disposeGraph = registerGraph(ctx, core);
    core.registerModelActions([...withGraphFollowUp(ACTIONS, ctx.i18n.t("graph.default")), ...GRAPH_ACTIONS]);
    await ctx.ui.load("ui.json");
    disposeNotes = registerNotes(ctx, core);

    core.registerDocumentType({
      id: DOC_TYPE,
      title: ctx.i18n.key("document.model"),
      schemaOwner: "scflow",
    } as never);

    // Domain guidelines for the optional AI model assistant (loaded before or after us).
    // An event, not useApi: scflow must not depend on the assistant.
    const addGuidelines = () => {
      ctx.emit("ai-assistant/guidelines.add", { docTypeId: DOC_TYPE, guidelines: AI_GUIDELINES });
      // New scopes, actors, flows and held items share the same graph follow-up.
      ctx.emit("ai-assistant/hook.add", {
        docTypeId: DOC_TYPE,
        before: (locator: string) => snapshotModel(core.mcl, locator),
        after: async (locator: string, _docId: string, before: ModelSnapshot) => {
          await applyDefaultScopes(core.mcl, locator, before);
          let graphId = await findGraph(core.mcl, locator);
          if (!graphId) {
            const after = await snapshotModel(core.mcl, locator);
            if ([...after.scopes].some((id) => !before.scopes.has(id))) {
              graphId = await ensureGraph(core.mcl, locator, ctx.i18n.t("graph.default"));
            }
          }
          if (graphId) await addCreatedToGraph(core.mcl, locator, graphId, before);
        },
      });
    };
    addGuidelines();
    ctx.on<{ id?: string }>("plugins/activated", (event) => {
      if (event.payload?.id === "ai-assistant") addGuidelines();
    });
  },
  dispose() {
    disposeGraph?.();
    disposeGraph = undefined;
    disposeNotes?.();
    disposeNotes = undefined;
  },
};

export default plugin;
