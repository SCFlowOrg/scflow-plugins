/**
 * scflow — business plugin of the supply chain flow model. Schemas come from
 * `@scfloworg/module-scflow-core` (+ graph schemas from scflow-graph-core); tables are
 * generated (`bun run gen:tables scflow --document scflow-model --include packages/scflow-graph-core/module.yaml`) and fed by
 * core-plugin's generic tableRows and row.create/update/delete. The graph view
 * is wired in graph.ts.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { GRAPH_MODULE, SCFLOW_MODULE, convertLegacyDump, matchesNodeMetrics, type ConvertibleModule } from "scflow-graph-core";
import { addFacetColumns, columnsByDocument } from "document-runtime-core/facets";
import uiManifest from "../ui.json";
import { followsGraph, graphImportFollowUp, withGraphFollowUp, type DeclaredAction } from "./actions";
import { defaultOrientation, defineScflowSettings } from "./settings";
import { registerGraph } from "./graph";
import { createFold, foldPanels } from "./panelFold";
import { contextProvider } from "./assistant";
import { trackNetworkGraph } from "./graphViews";
import { registerDocs } from "./docs";
import { registerNotes } from "./notes";
import { registerTags } from "./tags";
import { registerOverrideType } from "./override";
import { registerDomainIconType, useDomainIconCells } from "./domainIcon";
import { registerDomainType, useDomainCells } from "./domains";
import { registerContextBadgeType } from "./contextBadge";
import { registerProductViewType } from "./productViewType";
import { registerDeclarationButtonType } from "./declarationButtonType";
import { setReact } from "../../_runtime/react";

const DOC_TYPE = "scflow-model";
/** Graph records edited through graph actions only: their generic CRUD actions are not offered to the AI. */
const PRESENTATION_SCHEMAS = [
  "flow_graph", "graph_product", "graph_lane", "graph_node", "graph_edge", "graph_annotation", "tag_node_style", "tag_edge_style",
  "graph_node_style", "graph_item_style", "graph_transformation_style", "graph_flow_style", "graph_route_style", "graph_lane_style", "graph_scope_type_style",
];
let disposeGraph: (() => void) | undefined;
let disposeNotes: (() => void) | undefined;
let disposeTags: (() => void) | undefined;
let disposeImport: (() => void) | undefined;

const AI_GUIDELINES = [
  // The rules of the model are the guidelines of its modules: only what depends on the application is here.
  "Use the scflow_* action tools for every change. The business actions also add new entities to the graph.",
  "The graph draws the flows of one type between two actors as one edge, and lays reverse flows out backwards.",
  "The lane selected on the graph is the scope of the actors you create, as a scope the request names is.",
  "Give every actor type and item type you create an icon, with graph/style_actor_type and graph/style_item_type in the same actions_batch. Draw an actor type you create as its icon alone (shape none). Make the types precise enough for the icons to tell actors and items apart: an item type says what the item is (component, product, order, forecast, notice, invoice, payment, cash), never only its flow domain (not one type for every document), and two of them do not share an icon when the icon list allows it. Keep the icon and the shape a type already has unless the user asks to change them.",
  "In an answer in French, use the words of the glossary: scope is périmètre (a lane too: never write lane), held item is item détenu, stop is arrêt, balance is bilan.",
  "A graph draws a transformation with a single input or a single output as edges from each input to each output, joined at a junction, and one with several on both sides as a node. graph/set_transformation_node shows one as a node in a graph; do it only when the request asks.",
  // The principles of graphs, stated here only: each graph action documents what it does.
  "A graph shows the business model; it is not a drawing tool. You set its meaning, its reading and its content, and place actors in cells, never in coordinates: positions come from the user's hand or from the placement algorithm.",
  "What has a business meaning goes first into the model: a scope for a lane, a flow type with its direction for what a flow means (a reverse type for returns or disposal, laid out backwards), a tag for what is flagged. A graph action never changes the business model; graph/style_scope writes the color of a scope in its graph facet, and the lane group of the scope in a graph on its lane. An actor changes lane only when its scope changes (scflow/update_actor).",
  "Meaning is the look of types and tags, the same in every graph: graph/style_actor_type, style_item_type, style_transformation_type, style_flow_type, style_route_type, style_tag and style_scope. No single node or edge has a look of its own.",
  "Reading is a setting of one graph: graph/set_graph_orientation, set_lane_orientation, set_edge_labels, set_main_domain, set_domains (the flow domains shown) and set_grid. Content is what it shows: graph/show, hide, show_note_annotation and hide_note_annotation, and add_product and remove_product on the graph of a product.",
  "A graph reads in the order of the story the user tells: set it left-to-right when the story starts upstream, at the suppliers, and right-to-left when it starts downstream, at the customers; keep its direction when the request tells no story.",
  "New scopes, actors, flows, transformations and held items join the last selected graph of the network by themselves, never every network graph, even while a graph of an actor, route or product is active; the graph of an actor or route follows what it holds. A new graph view starts empty, and graph/show adds to it. Graph records are never created or edited otherwise.",
  "To lay a graph out again, run graph/arrange: the columns follow the flows. Give cells only for what the flows and scopes cannot say, such as \"A above B\" (same column, a smaller row for A) or the layout of an image.",
  "Read a graph with graph/describe_graph before changing how it reads and to check the result. Without `graph`, it and the graph actions take the document's graph; when it lists other_graphs, pass `graph` to both, and ask which graph the user means if the request does not say.",
  "Begin each turn with current_context: the graph the user looks at is the default for what you read and create, never a limit. On the graph of an actor or of a route, hold items and create transformations in it unless the request names another. On the graph of a route, a new flow travels on that route.",
  "Say in your answer where you created what you created: the scope of an actor, the actor or route of what it holds.",
];

const plugin: PluginDefinition = {
  id: "scflow",
  name: "SCFLOW model",
  version: "0.1.5",
  description: "Supply chain flow model stored as an MCL document.",
  dependsOn: ["core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    setReact(ctx.react);
    defineScflowSettings(ctx);
    registerDocs(ctx);
    registerOverrideType(ctx);
    registerDomainIconType(ctx);
    registerDomainType(ctx);
    registerContextBadgeType(ctx);
    registerProductViewType(ctx);
    registerDeclarationButtonType(ctx);
    const core = ctx.useApi("core-plugin");
    if (!core) throw new Error("scflow needs core-plugin");
    core.freezeProperty("item_type", "domain", "The domain of an item type is set when it is created: delete the type and create one of the other domain.");

    await core.installModules("scflow", [SCFLOW_MODULE, GRAPH_MODULE], { crudHidden: PRESENTATION_SCHEMAS, notExported: ["scflow:graph"] });
    const convertible = (await core.convertibleManifests()) as readonly ConvertibleModule[];
    const manifests = (await core.installedManifests()).map((entry) => entry.manifest as never);
    const facets = columnsByDocument(useDomainCells(useDomainIconCells(addFacetColumns(uiManifest, manifests))), manifests, {
      modulesOf: core.modulesOf,
      subscribe: (listener) => core.onChange(null, () => listener()),
    });
    const fold = createFold();
    const panels = foldPanels(ctx, facets.ui, fold, core.selectedRows, facets.values);
    disposeGraph = registerGraph(ctx, core, { ...facets.values, ...panels.values });
    const docs = ctx.useApi("documents");
    const installed = await core.installedManifests();
    const business = installed.flatMap((entry) => (entry.manifest.actions ?? []) as unknown as DeclaredAction[]).filter(followsGraph);
    const graphName = ctx.i18n.t("graph.default");
    const networkViewKey = trackNetworkGraph(docs, ctx.views);
    const viewKeyOf = (locator: string) => {
      const doc = docs?.model.get().documents.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
      return doc ? networkViewKey(doc.id) : undefined;
    };
    // The package places with a standard node and a gap of its own: they must be the framework's.
    // `nodeSize` comes with the framework after 0.2.18: an older shell gives none and nothing is checked.
    const frameworkNode = (ctx.graphs as { nodeSize?: { width: number; height: number; gap: number } }).nodeSize;
    if (frameworkNode && !matchesNodeMetrics(frameworkNode)) console.warn("[scflow] node size and gap differ from the framework's", frameworkNode);
    // Deferred: the batch that says it is not saved yet.
    const showInside = (locator: string, actorId: string) => {
      const doc = docs?.model.get().documents.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
      if (doc) setTimeout(() => ctx.emit("scflow/graph.follow", { docId: doc.id, actorId }, { origin: "ui" }), 0);
    };
    core.registerModelActions([...withGraphFollowUp(business, graphName, defaultOrientation, viewKeyOf, showInside), ] as never);
    disposeImport = core.registerImportFollowUp(graphImportFollowUp({
      graphName,
      orientation: defaultOrientation,
      viewKeyOf,
      onPlaceFailed: (error) => {
        console.warn("[scflow] import not placed", error);
        ctx.emit("shell/status.set", { text: ctx.i18n.t("import.notPlaced") });
      },
    }));
    ctx.ui.apply(panels.ui);
    disposeNotes = registerNotes(ctx, core);
    disposeTags = registerTags(ctx, core);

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
      ctx.emit("ai-assistant/context.add", { docTypeId: DOC_TYPE, provider: contextProvider(ctx, core, docs) });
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
    disposeTags?.();
    disposeTags = undefined;
    disposeImport?.();
    disposeImport = undefined;
  },
};

export default plugin;
