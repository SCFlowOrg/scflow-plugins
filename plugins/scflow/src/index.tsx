/**
 * scflow — business plugin of the supply chain flow model. Schemas come from
 * `@scfloworg/module-scflow-core` (+ graph schemas from scflow-graph-core); tables are
 * generated (`bun run gen:tables scflow --document scflow-model --include packages/scflow-graph-core/module.yaml`) and fed by
 * core-plugin's generic tableRows and row.create/update/delete. The graph view
 * is wired in graph.ts.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { GRAPH_MODULE, SCFLOW_MODULE, convertLegacyDump, type ConvertibleModule } from "scflow-graph-core";
import { addFacetColumns, columnsByDocument } from "document-runtime-core/facets";
import uiManifest from "../ui.json";
import { graphImportFollowUp, withGraphFollowUp, type DeclaredAction } from "./actions";
import { defaultOrientation, defineScflowSettings } from "./settings";
import { registerGraph } from "./graph";
import { activeGraphViewKey } from "./graphViews";
import { registerDocs } from "./docs";
import { registerNotes } from "./notes";
import { registerOverrideType } from "./override";
import { registerDomainIconType, useDomainIconCells } from "./domainIcon";
import { registerContextBadgeType } from "./contextBadge";
import { setReact } from "../../_runtime/react";

const DOC_TYPE = "scflow-model";
/** Graph records edited through graph actions only: their generic CRUD actions are not offered to the AI. */
const PRESENTATION_SCHEMAS = ["flow_graph", "graph_lane", "graph_node", "graph_edge", "graph_annotation"];
let disposeGraph: (() => void) | undefined;
let disposeNotes: (() => void) | undefined;
let disposeImport: (() => void) | undefined;

const AI_GUIDELINES = [
  "Use the scflow_* action tools for every change. Business actions (create_actor, create_flow, define_process, ...) resolve references by name, fill defaults, keep the model consistent and add new entities to the graph; prefer them over the generic create_/update_/delete_<schema> actions, which take ids.",
  "An actor always has a type (actor_type). Create the actor_type first when it does not exist. The name of an actor, an item, a route, a transformation or a location is plain text; the name of a type or a scope is a map by language.",
  "Names are unique among siblings: two actors of one parent (or of one scope when they have no parent) cannot share a name, nor can two transformations of one actor, while the same name under two parents is fine. A name cannot contain `/`. Refer to an entity by its name, as short as it stays unambiguous, or `Lyon / Line 1` when two share it; a flow and a conversion have no name: a flow is identified by its source, destination, item and route, a conversion by its actor, from_item and to_item.",
  "A route (an instance, with ordered stops, a schedule and lead times) belongs to a route type (the category: road, sea, air, rail, EDI...). Create the route type first when it does not exist, then create_route, add_route_stop and set_flow_route.",
  "A flow type says what a flow means (delivery, return, disposal, order...), with a flow domain and a direction: forward (default, from suppliers to customers), same-level (between peers) or reverse (returns, recalls, disposal, empty packaging). Create it with create_flow_type, then pass it as the type of scflow_create_flow. The graph draws the flows of one type between two actors as one edge, and lays reverse flows out backwards.",
  "When you create an actor and the user gave no scope, scflow_create_actor applies its actor_type's default_scope.",
  "A flow links a source actor to a destination actor, has no domain field and carries at most one optional item. The two actors' types must share a domain; when an item is supplied, its domain must be supported by both. Several distinct flows may link the same actors.",
  "Create one flow per requested connection, not one per shared domain. A flow between a parent actor and a child actor must carry an item, in either direction. Pass item directly to scflow_create_flow; item_on_flow no longer exists.",
  "Graph schemas (flow_graph, graph_node, graph_edge, graph_lane) are presentation: each new graph view starts empty. New scopes, actors and flows are added to the active graph automatically, never to every graph. New scopes appear as lanes below existing scopes without overlap. Newly held items appear inside their actor when it is displayed in the active graph. Never create graph_lane, graph_node or graph_edge yourself.",
  "To change how the graph looks, use the graph action tools: graph_style_actor_type / style_item_type / style_transformation_type (node color, icon, shape), graph_style_scope (lane color, group, position in the group, counted from 1) / graph_rename_lane_group, graph_place_lane (lane position and size), graph_set_lane_orientation (vertical lanes are columns, horizontal lanes are rows; read it as lane_orientation of flow_graph with describe_dataset, where graph_lane gives each lane's x, y, width and height), graph_format_edge (routing and bend of the edge drawing a flow; edge colors and line styles belong to flow types, route types and tags), graph_set_graph_orientation (flow direction), graph_move_node, graph_resize_node (node width/height), graph_show_note_annotation (offset, width, text align) / hide_note_annotation. Never edit graph records any other way.",
  "Write the name of a type or a scope in English and French when you can ({ en, fr }); the other names are plain text.",
];

const plugin: PluginDefinition = {
  id: "scflow",
  name: "SCFLOW model",
  version: "0.1.1",
  description: "Supply chain flow model stored as an MCL document.",
  dependsOn: ["core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    defineScflowSettings(ctx);
    registerDocs(ctx);
    registerOverrideType(ctx);
    registerDomainIconType(ctx);
    registerContextBadgeType(ctx);
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("scflow needs core-plugin");

    await core.installModules("scflow", [SCFLOW_MODULE, GRAPH_MODULE], { crudHidden: PRESENTATION_SCHEMAS, notExported: ["scflow:graph"] });
    const convertible = (await core.convertibleManifests()) as readonly ConvertibleModule[];
    const manifests = (await core.installedManifests()).map((entry) => entry.manifest as never);
    const facets = columnsByDocument(useDomainIconCells(addFacetColumns(uiManifest, manifests)), manifests, {
      modulesOf: core.modulesOf,
      subscribe: (listener) => core.onChange(null, () => listener()),
    });
    disposeGraph = registerGraph(ctx, core, facets.values);
    const docs = ctx.useApi("documents");
    const installed = await core.installedManifests();
    const business = installed.flatMap((entry) => (entry.manifest.actions ?? []) as unknown as DeclaredAction[]).filter((action) => action.id.startsWith("scflow/"));
    const graphName = ctx.i18n.t("graph.default");
    const viewKeyOf = (locator: string) => {
      const doc = docs?.model.get().documents.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
      return doc ? activeGraphViewKey(docs, doc.id, ctx.views) : undefined;
    };
    core.registerModelActions([...withGraphFollowUp(business, graphName, defaultOrientation, viewKeyOf), ] as never);
    disposeImport = core.registerImportFollowUp(graphImportFollowUp({ graphName, orientation: defaultOrientation, viewKeyOf }));
    ctx.ui.apply(facets.ui);
    disposeNotes = registerNotes(ctx, core);

    core.registerDocumentType({
      id: DOC_TYPE,
      title: ctx.i18n.key("document.model"),
      modules: ["scflow:core", "scflow:graph"],
      convertData(data) {
        const { sections, dropped } = convertLegacyDump(data, convertible);
        if (dropped.length > 0) {
          const list = dropped.map((entry) => `${entry.schema}${entry.property ? `.${entry.property}` : ""} (${entry.count})`).join(", ");
          void ctx.getServices().notifications.notify(ctx.i18n.t("document.converted"), list);
        }
        return sections;
      },
    });

    // Domain guidelines for the optional AI model assistant (loaded before or after us).
    // An event, not useApi: scflow must not depend on the assistant.
    const addGuidelines = () => {
      ctx.emit("ai-assistant/guidelines.add", { docTypeId: DOC_TYPE, guidelines: AI_GUIDELINES });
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
    disposeImport?.();
    disposeImport = undefined;
  },
};

export default plugin;
