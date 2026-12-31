/**
 * Graph view of a SCFLOW model: bindings (nodes from MCL, cached because the
 * shell reads bindings synchronously) and handlers (drop of actors from the
 * actor table, move, remove). Model logic lives in scflow-graph-core.
 */
import type { DialogService, DocumentsApi, GraphViewSnapshot, IconComponent, PluginContext, TransferDropPayload } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { projectAnnotations, executeModelAction, nodeTargetOf, edgeTargetOf, contentOfNodes, syncActorScope, type ContentEntities, type EntityPaletteSectionView, type GraphAnnotationView, paletteLists, paletteShows, type PaletteContext, type PaletteSchema, projectScopeTypePalette, createScopesFromTypes, scopeOfLane, createTypeFromPalette, createTagStyleFromPalette, deleteTagStyles, projectTagStylePalette, projectEntityPaletteSections, graphGridOf, NO_GRID, type GraphGridView, addRouteStops, routeStopActors, createRouteThroughActors, createRouteFromGroup, createEmptyRoute, createRouteType, linkDomains, setFlowsRoute, createFlowOnEdge, setEdgeFlowType, createItemsFromTypes, addItemsToActor, addTransformationsFromTypes, projectActorTypePalette, projectTypePalette, resolveContainer, addScopeLanes, applyLaneGeometries, createActorsFromTypes, createEdge, ensureGraph, findGraph, graphDirection, laneOrientationOf, toggleGraphDirection, placeActors, projectLanes, laneTitle, projectLegend, type GraphLegendSectionView, projectNodes, removeNodes, targetsFromGraph, targetsFromSelection, impactLines, inspectDelete, deleteTargets, type DeleteTarget, setLaneGroup, nameGroupsOfGesture, reindexGroupsByPosition, type FlowDirection, type GraphEdgeView, type GraphLaneView, type LaneGeometry, type PaletteNodeView, type GraphNodeView } from "scflow-graph-core";
import { drawnAs } from "scflow-graph-core";
import { highlight } from "./highlight";
import { defaultOrientation } from "./settings";
import { registerGraphTextEdit, entitySchemaOf, PALETTE_NAME_SCHEMA } from "./textEdit";
import { registerEdgeGroups, MISSING_ROUTE_SELECTION, FLOW_GROUP_SELECTION, ROUTE_VIEW_SELECTION, ROUTE_SELECTION } from "./edgeGroups";
import { activeGraphViewKey, graphViewKey, isNetworkView, registerGraphViews, registerDetailGraphs, registerDetailIcons, type DETAIL_ICONS } from "./graphViews";
import { registerProductViews } from "./productViews";
import { registerDeclarations, SOURCE_SELECTION, DEMAND_SELECTION } from "./declarations";
import { registerEdgeGeometry, EDGE_GEOMETRY_SELECTION } from "./edgeGeometry";
import { toShellBox, toShellEdge, toShellNode } from "./shellGraph";
import { registerGraphSections } from "./graphSections";
import { groupByTags, type TagBox, graphContext, graphDomains, modelDomains, actorMarks, projectShown, toggledDomains, lanesFilteredOut, lackingContent, FLOW_DOMAINS, flowSideAt, flowsOfEdge, flowsWithEnds, refId, viewKeyOfActor, productItemsOf, productLayoutOf, productViewOf, transformationDisplays, freeRevealed, type LineageView } from "scflow-graph-core";
import { graphRouteOf, pick, routeLinkOf, routeTypesForLink, viewKeyOfRoute } from "scflow-graph-core";

export const EDGE_SELECTION = "core-plugin:flow";
export const GRAPH_SELECTION = "core-plugin:flow_graph";
export const ACTOR_SELECTION = "core-plugin:actor";
/** The stops of the actors selected on the graph of a route; its context names those actors in `actorIds`. */
export const STOP_SELECTION = "core-plugin:route_stop";
/** The actors a selection stands for: those selected, and those of the stops selected. */
export const actorIdsOf = (entries: readonly { kind: string; ids: readonly string[]; context?: Record<string, unknown> | undefined }[]): string[] =>
  entries.flatMap((entry) => entry.kind === ACTOR_SELECTION ? [...entry.ids] : entry.kind === STOP_SELECTION ? (entry.context?.["actorIds"] as string[] | undefined) ?? [] : []);

export const ACTOR_KIND = "scflow/actor";
export const ACTOR_TYPE_KIND = "scflow/actor_type";
export const SCOPE_KIND = "scflow/scope";
export const SCOPE_TYPE_KIND = "scflow/scope_type";
export const ITEM_KIND = "scflow/item";
export const ITEM_TYPE_KIND = "scflow/item_type";
export const TRANSFORMATION_TYPE_KIND = "scflow/transformation_type";
export const ROUTE_TYPE_KIND = "scflow/route_type";
export const FLOW_TYPE_KIND = "scflow/flow_type";
export const ROUTE_KIND = "scflow/route";
/** Merged type palette: one kind, the node id carries the schema (`actor_type/<id>`). */
export const TYPE_KIND = "scflow/type";
export const HELD_ITEM_SELECTION = "core-plugin:held_item";
export const ITEM_SELECTION = "core-plugin:item";
export const TRANSFORMATION_SELECTION = "core-plugin:transformation";
export const TYPE_SELECTIONS = new Set(["core-plugin:actor_type", "core-plugin:item_type", "core-plugin:transformation_type", "core-plugin:flow_type", "core-plugin:route_type", "core-plugin:route", "core-plugin:scope", "core-plugin:scope_type", "core-plugin:tag_node_style", "core-plugin:tag_edge_style"]);
export const SCOPE_SELECTION = "core-plugin:scope";

type Payload = Record<string, unknown> & {
  docId?: string;
  context?: { tabId?: string; selectionScope?: string; params?: Record<string, unknown> };
  selectionScope?: string;
  nodeId?: string;
  nodeIds?: string[];
  position?: { x: number; y: number };
  tabId?: string;
  params?: Record<string, unknown>;
  nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  lanePositions?: Array<{ id: string; x: number; y: number }>;
  laneId?: string | null;
  parentId?: string | null;
  targetNodeId?: string;
  /** Edge under the drop point, when it is not over a node. */
  targetEdgeId?: string;
  layout?: {
    lanes?: Array<LaneGeometry & { groupId?: string | null }>;
    nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  };
  move?: {
    lanePositions?: Array<{ id: string; x: number; y: number }>;
    nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  };
};

export function registerGraph(ctx: PluginContext, core: CorePluginApi, facetValues: Record<string, unknown> = {}) {
  const docs = ctx.useApi("documents") as DocumentsApi | undefined;
  type LaneOrientation = "vertical" | "horizontal";
  // The lane orientation of each view, mirrored from its graph (the model holds it), keyed like
  // the other per-view caches: JSON [docId, viewKey].
  const laneOrientations = new Map<string, LaneOrientation>();
  // Documents saved before the model held it kept a horizontal mode in their "scflow-ui" section;
  // it moves to the graph when the view opens, and is saved again until then.
  const legacyLanes = new Map<string, LaneOrientation>();
  docs?.registerExtension({
    id: "scflow-ui",
    save: (doc) => {
      const lanes: Record<string, LaneOrientation> = {};
      for (const [key, value] of legacyLanes) {
        const parsed = JSON.parse(key) as unknown;
        if (Array.isArray(parsed) && parsed[0] === doc.id) lanes[String(parsed[1])] = value;
      }
      return Object.keys(lanes).length ? { laneOrientation: lanes } : undefined;
    },
    load: (doc, value) => {
      const lanes = (value as { laneOrientation?: Record<string, unknown> } | undefined)?.laneOrientation ?? {};
      for (const [viewKey, o] of Object.entries(lanes)) if (o === "horizontal") legacyLanes.set(JSON.stringify([doc.id, viewKey]), "horizontal");
      listeners.forEach((l) => l());
    },
    dispose: (docId) => {
      for (const map of [laneOrientations, legacyLanes]) {
        for (const key of [...map.keys()]) if (key.startsWith(JSON.stringify([docId]).slice(0, -1) + ",")) map.delete(key);
      }
    },
  });
  const offViews = registerGraphViews(ctx, core, docs);
  let offSections = () => {};
  const detailGraphs = registerDetailGraphs(ctx, docs);
  const paletteDocuments = new Map<string, string>();
  const paletteScope = (source: Payload | undefined) =>
    source?.context?.selectionScope ?? source?.selectionScope ?? "panel:scflow.type_palette";
  const docOf = (src: Payload | Record<string, unknown> | undefined): string | null => {
    const p = src as Payload | undefined;
    const params = (p?.context?.params ?? p?.params) as Record<string, unknown> | undefined;
    const id = [p?.docId, params?.docId, docs?.model.get().activeDocId].find((d) => typeof d === "string" && core.isOpen(d));
    return (id as string | undefined) ?? null;
  };
  // Per-view context actor, shown in the graph toolbar.
  const contextInfo = new Map<string, { actorId?: string; routeId?: string; itemIds?: string[]; label: string } | undefined>();
  // Views of the graph of a product: computed, so no gesture writes their content or their positions.
  const productKeys = new Set<string>();
  const isProduct = (source: unknown) => productKeys.has(keyOf(source));
  /** Which way each graph of a product looks, mirrored from its graph. */
  const productViewsOfGraphs = new Map<string, LineageView>();
  const productLayouts = new Map<string, "flow" | "bom">();
  /** The words of a marker of the graph of a product, in the locale of the interface. */
  const inLocale = (node: GraphNodeView): GraphNodeView => node.kind !== "boundary" || node.linkedActors || node.linkedRoutes ? node
    : { ...node, label: ctx.i18n.t(node.direction === "in" ? (node.missing ? "graph.missingSource" : "graph.source") : (node.missing ? "graph.missingDestination" : "graph.demand")) };
  const productViews = registerProductViews(ctx, core, docs);
  // Detail tabs are named after their actor once, unless the user renamed them.
  const titledViews = new Set<string>();
  ctx.on<{ docId: string; key: string }>("documents/view.created", ({ payload }) => void titledViews.delete(JSON.stringify([payload.docId, payload.key])));
  const iconDetailView = registerDetailIcons(ctx);
  const titleDetailView = (docId: string, viewKey: string, pageId: string | undefined, label: string, kind?: keyof typeof DETAIL_ICONS) => {
    const id = JSON.stringify([docId, viewKey]);
    const view = docs?.model.get().documents?.find((doc) => doc.id === docId)?.views?.find((v) => v.key === viewKey);
    // The graph of a view just created may not be its own yet (a deleted view left one under its key): name it later.
    const asked = view?.params?.["contextActor"] ?? view?.params?.["contextRoute"];
    if (asked && asked !== pageId) return;
    // The network has no kind, and no icon.
    if (view && kind) iconDetailView(docId, viewKey, kind);
    if (!label || titledViews.has(id)) return;
    titledViews.add(id);
    if (!view || view.title) return;
    // Deferred: refresh may run while a shell transaction is being published.
    setTimeout(() => ctx.emit("documents/view.rename", { docId, key: viewKey, value: label }, { origin: "ui" }), 0);
  };
  const graphContexts = new Map<string, { docId: string; viewKey?: string }>();
  const keyOf = (source: unknown): string => {
    const docId = docOf(source as Payload);
    if (!docId) return "";
    const viewKey = graphViewKey(source) ?? activeGraphViewKey(docs, docId, ctx.views);
    const key = viewKey ? JSON.stringify([docId, viewKey]) : docId;
    graphContexts.set(key, { docId, viewKey });
    return key;
  };
  const graphOf = (docId: string, source: unknown, create = false) => {
    const viewKey = graphViewKey(source) ?? activeGraphViewKey(docs, docId, ctx.views);
    keyOf(source);
    return create && !core.isReadOnly(docId)
      ? core.ensureModule(docId, "scflow:graph").then(() => ensureGraph(core.mcl, core.locatorOf(docId), ctx.i18n.t("graph.default"), defaultOrientation(), viewKey))
      : findGraph(core.mcl, core.locatorOf(docId), viewKey);
  };
  const clearStalePaletteSelections = () => {
    const activeDocId = docs?.model.get().activeDocId;
    for (const [scope, docId] of paletteDocuments) {
      if (!core.isOpen(docId) || (docs && activeDocId !== docId)) {
        ctx.selection.set(scope, null);
        paletteDocuments.delete(scope);
      }
    }
  };

  // ---- cache of projected nodes, per document, refreshed on every change ----
  const cache = new Map<string, GraphNodeView[]>();
  const edgeCache = new Map<string, GraphEdgeView[]>();
  /** The boxes of the grouping tags of each view; `cache` holds the nodes only, so a gesture never takes a box for one. */
  const boxCache = new Map<string, TagBox[]>();
  const boxOf = (source: unknown, id: string | undefined) => boxCache.get(keyOf(source))?.find((box) => box.id === id);
  /** The nodes a selection names, a box standing for its members. */
  const withMembers = (source: unknown, ids: readonly string[]) => [...new Set(ids.flatMap((id) => boxOf(source, id)?.memberIds ?? [id]))];
  /** By graph: the transformations that edges can draw, and whether it shows them as nodes. */
  const transformationForms = new Map<string, Map<string, boolean>>();
  const laneCache = new Map<string, GraphLaneView[]>();
  const annotationCache = new Map<string, GraphAnnotationView[]>();
  const actorTypePalette = new Map<string, PaletteNodeView[]>();
  const itemTypePalette = new Map<string, PaletteNodeView[]>();
  const transformationTypePalette = new Map<string, PaletteNodeView[]>();
  const flowTypePalette = new Map<string, PaletteNodeView[]>();
  const routeTypePalette = new Map<string, PaletteNodeView[]>();
  const scopeTypePalette = new Map<string, PaletteNodeView[]>();
  const tagNodeStylePalette = new Map<string, PaletteNodeView[]>();
  const tagEdgeStylePalette = new Map<string, PaletteNodeView[]>();
  // Entities palette: one section per type, item types first then actor types.
  const entitySections = new Map<string, EntityPaletteSectionView[]>();
  // What the palettes list when the graph of a view is the active one.
  const paletteContexts = new Map<string, PaletteContext>();
  const directions = new Map<string, FlowDirection>();
  // The domain buttons of each view: what the model has, and what its graph shows.
  const domainButtons = new Map<string, string[]>();
  // Notified after a refresh, so auto-layout notices orientation or edge depth edits.
  const layoutListeners = new Set<() => void>();
  const fitRequests = new Map<string, number>();
  // The detail graphs already projected once.
  const framed = new Set<string>();
  const listeners = new Set<() => void>();
  const loading = new Set<string>();
  // What each graph of an actor was last asked to add, so that what cannot be placed is not asked for again.
  const completed = new Map<string, string>();
  // Language each document was projected in: labels follow the current locale.
  const projectedLocale = new Map<string, string>();
  const legendCache = new Map<string, GraphLegendSectionView[]>();
  // The nodes and edges of the shell, built once per refresh: a read of the graph returns them as they are.
  const shellNodes = new Map<string, ReturnType<typeof toShellNode>[]>();
  /** The selected actors whose box can get content (`shown`), or shows some and can be closed. */
  const actorsWithContent = (source: Payload, shown: boolean): string[] => {
    const nodes = cache.get(keyOf(source)) ?? [];
    const selected = new Set(actorIdsOf(ctx.selection.getAll(source as never)));
    return nodes.flatMap((node) => {
      // The properties panel names the nodes of its selection; a toolbar command acts on the selected actors.
      const panelNodes = (source.context as Record<string, unknown> | undefined)?.["graphNodeIds"] as string[] | undefined;
      if (node.kind !== "actor" || !node.actorId || !(panelNodes ? panelNodes.includes(node.id) : selected.has(node.actorId))) return [];
      const open = nodes.some((other) => other.parentId === node.id);
      return (shown ? !open && node.hasContent : open) ? [node.actorId] : [];
    });
  };
  const shellEdges = new Map<string, ReturnType<typeof toShellEdge>[]>();
  const grids = new Map<string, GraphGridView>();
  const legendTitles = () => ({
    actorTypes: ctx.i18n.t("legend.actorTypes"), itemTypes: ctx.i18n.t("legend.itemTypes"), transformationTypes: ctx.i18n.t("legend.transformationTypes"),
    flowTypes: ctx.i18n.t("legend.flowTypes"), routeTypes: ctx.i18n.t("legend.routeTypes"), nodeTags: ctx.i18n.t("legend.nodeTags"), edgeTags: ctx.i18n.t("legend.edgeTags"),
  });
  /** One row of a model schema. */
  const rowOf = async (docId: string, schema: string, id: string) =>
    ((await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema, filters: { id } } as never)).after as Array<Record<string, unknown>>)[0];
  /** The flow domains of the type of a route. */
  const routeTypeDomains = async (docId: string, routeId: string): Promise<string[]> => {
    const typeId = refId((await rowOf(docId, "scflow.route", routeId))?.route_type);
    const type = typeId ? await rowOf(docId, "scflow.route_type", typeId) : undefined;
    return Array.isArray(type?.domains) ? (type.domains as string[]) : [];
  };
  /** The flow domains of the type of an actor. */
  const actorTypeDomains = async (docId: string, actorId: string): Promise<string[]> => {
    const rows = async (schema: string, id: string) => (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema, filters: { id } } as never)).after as Array<Record<string, unknown>>;
    const [actor] = await rows("scflow.actor", actorId);
    const typeId = refId(actor?.type);
    const [type] = typeId ? await rows("scflow.actor_type", typeId) : [];
    return Array.isArray(type?.domains) ? (type.domains as string[]) : [];
  };
  const refresh = async (docId: string) => {
    if (!core.isOpen(docId)) {
      clearStalePaletteSelections();
      cache.delete(docId);
      edgeCache.delete(docId);
      boxCache.delete(docId);
      for (const map of [shellNodes, shellEdges, grids]) for (const key of [...map.keys()]) if (graphContexts.get(key)?.docId === docId) map.delete(key);
      for (const key of [...framed]) if (graphContexts.get(key)?.docId === docId) framed.delete(key);
      legendCache.delete(docId);
      laneCache.delete(docId);
      annotationCache.delete(docId);
      actorTypePalette.delete(docId);
      itemTypePalette.delete(docId);
      transformationTypePalette.delete(docId);
      flowTypePalette.delete(docId);
      routeTypePalette.delete(docId);
      scopeTypePalette.delete(docId);
      tagNodeStylePalette.delete(docId);
      tagEdgeStylePalette.delete(docId);
      entitySections.delete(docId);
      directions.delete(docId);
      for (const key of [...domainButtons.keys()]) if (graphContexts.get(key)?.docId === docId) domainButtons.delete(key);
      return;
    }
    projectedLocale.set(docId, ctx.i18n.locale);
    const locator = core.locatorOf(docId);
    keyOf({ docId });
    for (const view of docs?.model.get().documents?.find((doc) => doc.id === docId)?.views ?? []) {
      if ((view.typeId === "graph" || view.typeId === "scflow:graph")) keyOf({ docId, params: { viewKey: view.key } });
    }
    for (const [key, view] of graphContexts) {
      if (view.docId !== docId) continue;
      const graphId = await findGraph(core.mcl, locator, view.viewKey);
      directions.set(key, graphId ? await graphDirection(core.mcl, locator, graphId) : defaultOrientation());
      const laneMode = graphId ? await laneOrientationOf(core.mcl, locator, graphId) : "vertical";
      laneOrientations.set(key, laneMode);
      if (graphId && legacyLanes.has(key) && laneMode === "vertical" && !core.isReadOnly(docId)) {
        // Deferred: refresh may run while a transaction is published. The geometry is already transposed.
        legacyLanes.delete(key);
        setTimeout(() => void core.runOutsideHistory(docId, "graph/set_lane_orientation", { graph: graphId, lane_orientation: "horizontal", transpose: false }).then(() => docs?.markDirty(docId)), 0);
      } else if (legacyLanes.has(key)) legacyLanes.delete(key);
      // A graph of an actor follows the model: it gets what the actor came to hold or transform since it was filled.
      const lacking = graphId && view.viewKey && !core.isReadOnly(docId) ? (await lackingContent(core.mcl, locator, graphId)).sort().join() : "";
      if (!lacking) completed.delete(key);
      else if (completed.get(key) !== lacking) {
        completed.set(key, lacking);
        // Deferred: the write waits for the end of the transaction this refresh may run in.
        setTimeout(() => void core.runOutsideHistory(docId, "graph/ensure_graph", { view_key: view.viewKey, name: ctx.i18n.t("graph.default"), complete: true })
          .then(() => refresh(docId))
          .catch((error) => console.error("[scflow] the graph could not be completed", error)), 0);
      }
      if (graphId && (await productItemsOf(core.mcl, locator, graphId)).length) {
        productKeys.add(key);
        productViewsOfGraphs.set(key, await productViewOf(core.mcl, locator, graphId));
        productLayouts.set(key, await productLayoutOf(core.mcl, locator, graphId));
      } else {
        productKeys.delete(key);
        productLayouts.delete(key);
        productViewsOfGraphs.delete(key);
      }
      const drawing = graphId ? await projectShown(core.mcl, locator, graphId, ctx.i18n.locale) : { nodes: [], edges: [] };
      const marks = graphId ? await actorMarks(core.mcl, locator, graphId, drawing.nodes, ctx.i18n.locale, drawing.edges) : { nodes: [], edges: [] };
      const nodes = [...drawing.nodes, ...marks.nodes];
      const ungrouped = [...drawing.edges, ...marks.edges];
      const grouped = graphId ? await groupByTags(core.mcl, locator, graphId, { nodes, edges: ungrouped }, ctx.i18n.locale) : { boxes: [], boxOf: new Map<string, string>(), edges: ungrouped };
      const edges = grouped.edges;
      domainButtons.set(key, graphId ? await graphDomains(core.mcl, locator, graphId) : [...FLOW_DOMAINS]);
      const legend = await projectLegend(core.mcl, locator, nodes, edges, ctx.i18n.locale, legendTitles());
      const grid = graphId ? await graphGridOf(core.mcl, locator, graphId) : NO_GRID;
      cache.set(key, nodes);
      boxCache.set(key, grouped.boxes);
      // A junction on an edge that was merged away has nothing to sit on.
      const drawnNodes = nodes.filter((node) => !node.junctionEdge || edges.some((edge) => edge.id === node.junctionEdge));
      shellNodes.set(key, [
        ...grouped.boxes.map(toShellBox),
        ...drawnNodes.map((node) => {
          const box = grouped.boxOf.get(node.id);
          return toShellNode(inLocale(box ? { ...node, parentId: box } : node));
        }),
      ]);
      edgeCache.set(key, edges);
      transformationForms.set(key, graphId ? await transformationDisplays(core.mcl, locator, graphId) : new Map());
      shellEdges.set(key, edges.map(toShellEdge));
      legendCache.set(key, legend);
      const previousGrid = grids.get(key);
      if (!previousGrid || previousGrid.enabled !== grid.enabled || previousGrid.visible !== grid.visible || previousGrid.cellSize !== grid.cellSize) grids.set(key, grid);
      const emptied = graphId ? await lanesFilteredOut(core.mcl, locator, graphId, drawing.nodes) : new Set<string>();
      laneCache.set(key, graphId ? (await projectLanes(core.mcl, locator, graphId, ctx.i18n.locale)).filter((lane) => !emptied.has(lane.id)) : []);
      annotationCache.set(key, graphId ? await projectAnnotations(core.mcl, locator, graphId, ctx.i18n.locale, { nodes, edges }) : []);
    }
    for (const [schema, source] of [
      ["actor_type", actorTypePalette], ["item_type", itemTypePalette], ["transformation_type", transformationTypePalette], ["flow_type", flowTypePalette], ["route_type", routeTypePalette], ["scope_type", scopeTypePalette],
      ["tag_node_style", tagNodeStylePalette], ["tag_edge_style", tagEdgeStylePalette],
    ] as const) {
      const previous = source.get(docId) ?? [];
      const next = schema === "actor_type"
        ? await projectActorTypePalette(core.mcl, locator, ctx.i18n.locale)
        : schema === "scope_type"
          ? await projectScopeTypePalette(core.mcl, locator, ctx.i18n.locale)
          : schema === "tag_node_style" || schema === "tag_edge_style"
            ? await projectTagStylePalette(core.mcl, locator, schema, ctx.i18n.locale)
          : await projectTypePalette(core.mcl, locator, schema, ctx.i18n.locale);
      const ids = new Set(next.map((node) => node.id));
      const removed = previous.filter((node) => !ids.has(node.id)).map((node) => node.id);
      source.set(docId, next);
      if (removed.length) ctx.selection.prune(`core-plugin:${schema}`, removed);
    }
    entitySections.set(docId, await projectEntityPaletteSections(core.mcl, locator, ctx.i18n.locale));
    await productViews.refresh(docId);
    const actorLabels = new Map((entitySections.get(docId) ?? []).filter((section) => section.schema === "actor").flatMap((section) => section.items.map((item) => [item.id, item.label] as const)));
    for (const [key, view] of graphContexts) {
      if (view.docId !== docId) continue;
      const graphId = await findGraph(core.mcl, locator, view.viewKey);
      const { actorId, routeId } = graphId ? await graphContext(core.mcl, locator, graphId) : { actorId: undefined, routeId: undefined };
      const itemIds = graphId ? await productItemsOf(core.mcl, locator, graphId) : [];
      if (graphId) {
        const type = actorId ? await actorTypeDomains(docId, actorId) : routeId ? await routeTypeDomains(docId, routeId) : undefined;
        paletteContexts.set(key, { kind: itemIds.length ? "product" : actorId ? "actor" : routeId ? "route" : "network", domains: await graphDomains(core.mcl, locator, graphId), ...(type ? { actorDomains: type } : {}) });
      } else paletteContexts.delete(key);
      // A detail graph gets its content after the shell has drawn it empty: it is framed then, once, so that a
      // later drop on a graph that was empty never zooms.
      if (graphId && !framed.has(key)) {
        framed.add(key);
        if (paletteContexts.get(key)?.kind !== "network" && cache.get(key)?.length) fitRequests.set(key, (fitRequests.get(key) ?? 0) + 1);
      }
      if (itemIds.length) {
        const name = productViews.nameOf(docId, itemIds);
        contextInfo.set(key, { itemIds, label: name });
        if (view.viewKey) titleDetailView(docId, view.viewKey, undefined, ctx.i18n.t("graph.productTitle").replace("{name}", name), "item");
        continue;
      }
      if (routeId) {
        const routeName = pick((await rowOf(docId, "scflow.route", routeId))?.name, ctx.i18n.locale) || ctx.i18n.t("typePalette.unnamed");
        contextInfo.set(key, { routeId, label: routeName });
        if (view.viewKey) titleDetailView(docId, view.viewKey, routeId, routeName, "route");
        continue;
      }
      const actorName = actorId ? actorLabels.get(actorId) || ctx.i18n.t("typePalette.unnamed") : "";
      contextInfo.set(key, actorId ? { actorId, label: actorName } : undefined);
      // The tab of the graph of an actor takes its name.
      if (view.viewKey) titleDetailView(docId, view.viewKey, actorId, actorName, actorId ? "actor" : undefined);
    }
    listeners.forEach((l) => l());
    // Direction and edge depths are now fresh: let flow-layout re-check its signature.
    layoutListeners.forEach((l) => l());
  };
  ctx.selection.subscribe(() => listeners.forEach((l) => l()));
  highlight.subscribe(() => listeners.forEach((l) => l()));
  // A refresh can race a shell transaction (reads refused while it is
  // prepared); retry so new nodes reach the cache and stay selectable.
  const refreshWithRetry = (docId: string, attempt = 0): void =>
    void refresh(docId).catch((e) => {
      if (attempt < 10) setTimeout(() => refreshWithRetry(docId, attempt + 1), 50 * (attempt + 1));
      else console.error(e);
    });
  core.onChange(null, (docId) => refreshWithRetry(docId));
  docs?.model.subscribe(() => {
    clearStalePaletteSelections();
    listeners.forEach((l) => l());
  });

  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const nodesOf = (context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    if (!docId) return [];
    const cached = cache.get(keyOf(context));
    const stale = !cached || projectedLocale.get(docId) !== ctx.i18n.locale;
    if (stale && !loading.has(docId)) {
      loading.add(docId);
      void refresh(docId).catch(() => refreshWithRetry(docId)).finally(() => loading.delete(docId));
    }
    return cached ?? [];
  };

  // Arrow icons for the direction toggle: the button shows the current flow
  // direction (right-pointing arrows for left-to-right, left-pointing for
  // right-to-left), registered so the shell can name them.
  const arrowIcon = (line: string, head: string) => {
    const Icon: IconComponent = ({ className }) =>
      ctx.h(
        "svg",
        { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", className },
        ctx.h("path", { d: line }),
        ctx.h("path", { d: head }),
      );
    return Icon;
  };
  const icons = {
    arrowRight: arrowIcon("M5 12h14", "m13 6 6 6-6 6"),
    arrowLeft: arrowIcon("M19 12H5", "m11 6-6 6 6 6"),
    lanesVertical: arrowIcon("M3 3h18v18H3z", "M9 3v18M15 3v18"),
    lanesHorizontal: arrowIcon("M3 3h18v18H3z", "M3 9h18M3 15h18"),
    edgeStraight: arrowIcon("M5 19 19 5", ""),
    edgeTaxi: arrowIcon("M4 19h8V5h8", ""),
    edgeCurved: arrowIcon("M4 19C4 8 20 16 20 5", ""),
    edgeAuto: arrowIcon("m6 19 6-14 6 14", "M8.5 14h7"),
    layoutBom: arrowIcon("M12 4v7M5 20v-9h14v9", ""),
    eyeOff: arrowIcon("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z", "M3 3l18 18"),
  };

  const toItem = (n: PaletteNodeView) => ({
    id: n.id,
    label: n.label || ctx.i18n.t("typePalette.unnamed"),
    color: n.style.color,
    shape: n.style.shape,
    icon: n.style.icon ? { name: n.style.icon, variant: n.style.iconVariant } : undefined,
  });
  /** The graph the palettes follow: none while the document has graphs and none of them is open. */
  const activeContext = (context: unknown): PaletteContext | undefined => {
    const docId = docOf(context as Record<string, unknown>);
    if (!docId) return undefined;
    if (ctx.views && !graphViewKey(context)) {
      const keys = new Set((docs?.model.get().documents?.find((doc) => doc.id === docId)?.views ?? []).map((view) => view.key));
      if (keys.size && !ctx.views.capture(docId).tabs.some((tab) => keys.has(String(tab.params?.["viewKey"])) && paletteContexts.has(JSON.stringify([docId, tab.params?.["viewKey"]])))) return undefined;
    }
    return paletteContexts.get(keyOf(context));
  };
  const paletteOf = (source: Map<string, PaletteNodeView[]>, schema: PaletteSchema, context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    if (!docId) return [];
    nodesOf(context);
    const active = activeContext(context);
    return (source.get(docId) ?? []).filter((node) => paletteShows(active, schema, node.domains)).map(toItem);
  };
  /** The entities the active graph can use, those it draws marked. */
  const entitiesOf = (docId: string, context: unknown) => {
    const active = activeContext(context);
    const key = keyOf(context);
    const drawn = new Set(!active ? [] : [
      ...(cache.get(key) ?? []).flatMap((node) => [node.kind === "actor" ? node.actorId : node.itemId]),
      ...(edgeCache.get(key) ?? []).map((edge) => edge.routeId),
      ...(laneCache.get(key) ?? []).map((lane) => lane.scopeId),
    ]);
    // Outside a graph of the network, actors and routes are not to drop but to open: all stay listed.
    const toOpen = (schema: PaletteSchema) => !!active && active.kind !== "network" && (schema === "actor" || schema === "route");
    return (entitySections.get(docId) ?? [])
      .filter((section) => toOpen(section.schema) || paletteShows(active, `${section.schema}_type` as PaletteSchema, section.domains))
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => toOpen(section.schema) || paletteShows(active, section.schema, item.domains))
          .map((item) => (drawn.has(item.id) ? { ...item, label: `${item.label} ✓` } : item)),
      }));
  };

  // The sections of the type palette, those the active graph has a use for.
  const TYPE_SECTIONS: Array<{ id: string; schema: PaletteSchema; title: string; addTitle: string; kind: string; source: Map<string, PaletteNodeView[]>; named?: boolean; emptyText?: string }> = [
    { id: "scope_types", schema: "scope_type", title: "typePalette.scopeTypes", addTitle: "typePalette.addScopeType", kind: SCOPE_TYPE_KIND, source: scopeTypePalette, named: true, emptyText: "typePalette.scopeTypesEmpty" },
    { id: "actor_types", schema: "actor_type", title: "typePalette.actors", addTitle: "typePalette.add", kind: ACTOR_TYPE_KIND, source: actorTypePalette, named: true },
    { id: "item_types", schema: "item_type", title: "typePalette.items", addTitle: "typePalette.add", kind: ITEM_TYPE_KIND, source: itemTypePalette, named: true },
    { id: "transformation_types", schema: "transformation_type", title: "typePalette.transformations", addTitle: "typePalette.add", kind: TRANSFORMATION_TYPE_KIND, source: transformationTypePalette, named: true },
    { id: "flow_types", schema: "flow_type", title: "typePalette.flowTypes", addTitle: "typePalette.add", kind: FLOW_TYPE_KIND, source: flowTypePalette, named: true },
    { id: "route_types", schema: "route_type", title: "typePalette.routeTypes", addTitle: "typePalette.add", kind: ROUTE_TYPE_KIND, source: routeTypePalette, named: true },
    { id: "tag_node_styles", schema: "tag_node_style", title: "typePalette.tagNodeStyles", addTitle: "typePalette.addTagStyle", kind: "scflow/tag_node_style", source: tagNodeStylePalette },
    { id: "tag_edge_styles", schema: "tag_edge_style", title: "typePalette.tagEdgeStyles", addTitle: "typePalette.addTagStyle", kind: "scflow/tag_edge_style", source: tagEdgeStylePalette },
  ];
  const typeSectionsMemo = new Map<string, { key: string; value: unknown[] }>();
  const typeSections = (context: unknown) => {
    if (!docOf(context as Record<string, unknown>)) return EMPTY_SECTIONS;
    const active = activeContext(context);
    // The item types in one section per domain, whose "+" creates a type of that domain.
    const domains = FLOW_DOMAINS.filter((domain) => !active || (active.domains.includes(domain) && (!active.actorDomains?.length || active.actorDomains.includes(domain))));
    const listed = TYPE_SECTIONS.filter((section) => paletteLists(active, section.schema)).flatMap((section) => section.schema !== "item_type"
      ? [{ section, id: section.id, title: ctx.i18n.t(section.title), items: paletteOf(section.source, section.schema, context) }]
      : domains.map((domain) => {
          const own = new Set((section.source.get(docOf(context as Record<string, unknown>)!) ?? []).filter((node) => node.domains?.[0] === domain).map((node) => node.id));
          return { section, id: `${section.id}:${domain}`, title: ctx.i18n.t("typePalette.itemsOf").replace("{domain}", ctx.i18n.t(`flow_domain.${domain}`)), items: paletteOf(section.source, section.schema, context).filter((item) => own.has(item.id)) };
        }));
    const next = listed.map(({ section, id, title, items }) => ({
      id,
      title,
      addTitle: ctx.i18n.t(section.addTitle),
      translate: false,
      items,
      transfer: { export: { kind: section.kind } },
      selectEvent: "scflow/palette.select",
      addEvent: "scflow/palette.add",
      ...(section.named ? { textEvent: "scflow/palette.text" } : {}),
      ...(section.emptyText ? { emptyText: ctx.i18n.t(section.emptyText) } : {}),
    }));
    // The same reference while the content is unchanged, or React loops forever.
    const key = JSON.stringify(next);
    const memoId = keyOf(context);
    const previous = typeSectionsMemo.get(memoId);
    if (previous && previous.key === key) return previous.value;
    typeSectionsMemo.set(memoId, { key, value: next });
    return next;
  };

  const EMPTY_SECTIONS: unknown[] = [];
  const EMPTY_SHELL: never[] = [];
  const sectionsMemo = new Map<string, { key: string; value: unknown[] }>();

  // Grouped edges and routes: their panel sections and handlers, bound with the rest below.
  const groups = registerEdgeGroups(ctx, core, {
    docOf: (source) => docOf(source as Payload),
    keyOf,
    edgesOf: (key) => edgeCache.get(key) ?? [],
    nodesOf: (key) => cache.get(key) ?? [],
    graphOf: (docId, source) => graphOf(docId, source),
    refresh: (docId) => refresh(docId),
    subscribe,
    notify: () => listeners.forEach((l) => l()),
  });

  /** The rows of the property forms, an item with the domain its type gives it. */
  const itemRows: CorePluginApi["selectedRows"] = {
    subscribe: (listener) => {
      const offRows = core.selectedRows.subscribe(listener);
      const offGraph = subscribe(listener);
      return () => { offRows(); offGraph(); };
    },
    get: (context) => {
      const selection = (context as { selection?: { context?: { docId?: string; schema?: string } } } | undefined)?.selection;
      const rows = core.selectedRows.get(context);
      if (!selection?.context?.schema?.endsWith("item")) return rows;
      const types = itemTypePalette.get(selection.context.docId ?? "") ?? [];
      return rows.map((row) => ({ ...row, domain: types.find((type) => type.id === refId(row["type"]))?.domains?.[0] ?? "" }));
    },
  };

  // Sources and demands of held items: their panels and handlers, bound with the rest below.
  const declarations = registerDeclarations(ctx, core, {
    docOf: (source) => docOf(source as Payload),
    subscribe,
    notify: () => listeners.forEach((l) => l()),
  });

  // Geometry of the selected edges: its property form and handler, bound with the rest below.
  const geometry = registerEdgeGeometry(ctx, core, {
    docOf: (source) => docOf(source as Payload),
    keyOf,
    edgesOf: (key) => edgeCache.get(key) ?? [],
    graphOf: (docId, source) => graphOf(docId, source),
    refresh: (docId) => refresh(docId),
    subscribe,
    // The graph of a product is computed: its edges take no geometry.
    shapes: (source) => paletteContexts.get(keyOf(source))?.kind !== "product",
  });

  /** A domain button: pressed when the graph shows the domain. */
  const domainState = (domain: string) => ({
    subscribe,
    get: (context: unknown) => {
      const docId = docOf(context as Record<string, unknown>);
      const shown = docId ? domainButtons.get(keyOf(context)) : undefined;
      if (!shown) return { visible: false };
      const checked = shown.includes(domain);
      // The last domain shown cannot be turned off.
      const last = checked && shown.length === 1;
      return { visible: true, checked, enabled: !last && !core.isReadOnly(docId!) };
    },
  });

  /** What kind of graph a toolbar stands over; a graph not prepared yet is one of the network. */
  const kindOf = (context: unknown) => paletteContexts.get(keyOf(context))?.kind ?? "network";
  /** A command that the toolbar of some kinds of graph only has. */
  const onKinds = (kinds: ReadonlyArray<PaletteContext["kind"]>) => ({ subscribe, get: (context: unknown) => ({ visible: kinds.includes(kindOf(context)) }) });
  /** The nodes and lanes a removal from the graph of the network would take. */
  const removableOf = (context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    const entries = ctx.selection.getAll(context as never).filter((entry) => entry.context?.docId === docId);
    const nodeIds = [...new Set(entries.flatMap((entry) => (Array.isArray(entry.context?.graphNodeIds) ? entry.context.graphNodeIds as string[] : [])))];
    const known = new Set((cache.get(keyOf(context)) ?? []).map((node) => node.id));
    const scopes = new Set(entries.filter((entry) => entry.kind === SCOPE_SELECTION).flatMap((entry) => entry.ids));
    return {
      nodeIds: nodeIds.filter((id) => known.has(id)),
      laneIds: (laneCache.get(keyOf(context)) ?? []).filter((lane) => lane.scopeId && scopes.has(lane.scopeId)).map((lane) => lane.id),
    };
  };

  /** The nodes selected in the tab a toolbar stands over. */
  const pickedNodeIds = (context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    const known = new Set((cache.get(keyOf(context)) ?? []).filter((node) => node.kind !== "junction").map((node) => node.id));
    return [...new Set(ctx.selection.getAll(context as never).filter((entry) => entry.context?.docId === docId)
      .flatMap((entry) => (Array.isArray(entry.context?.graphNodeIds) ? entry.context.graphNodeIds as string[] : [])))]
      .filter((id) => known.has(id));
  };
  const arrangeState = (least: number) => ({
    subscribe,
    get: (context: unknown) => ({ visible: kindOf(context) !== "product", enabled: pickedNodeIds(context).length >= least }),
  });
  /** The selected transformations edges can draw, each with whether the graph shows it as a node. */
  const pickedTransformations = (context: unknown): Array<[string, boolean]> => {
    const forms = transformationForms.get(keyOf(context));
    const ids = ctx.selection.getAll(context as never).filter((entry) => entry.kind === TRANSFORMATION_SELECTION).flatMap((entry) => entry.ids);
    return [...new Set(ids)].flatMap((id) => (forms?.has(id) ? [[id, forms.get(id)!] as [string, boolean]] : []));
  };

  /** The bill of materials button of the graph of a product, pressed while it shows it. */
  const layoutBomState = {
    subscribe,
    get: (context: unknown) => (kindOf(context) === "product"
      ? { visible: true, checked: productLayouts.get(keyOf(context)) === "bom" }
      : { visible: false }),
  };

  ctx.ui.define({
    icons,
    tables: { ...groups.tables },
    states: {
      ...(groups.states as unknown as Record<string, never>),
      ...geometry.states,
      actorGraphState: onKinds(["actor", "route"]),
      productGraphState: onKinds(["product"]),
      layoutBomState,
      // The last product of a graph cannot be removed.
      removeProductState: {
        subscribe,
        get: (context: unknown) => ({ visible: kindOf(context) === "product", enabled: (contextInfo.get(keyOf(context))?.itemIds?.length ?? 0) > 1 }),
      },
      removeFromGraphState: {
        subscribe,
        get: (context: unknown) => {
          const { nodeIds, laneIds } = removableOf(context);
          return { visible: kindOf(context) === "network", enabled: nodeIds.length + laneIds.length > 0 };
        },
      },
      laneOrientationState: {
        subscribe,
        get: (context: unknown) => ({ visible: kindOf(context) === "network", icon: (docOf(context as Record<string, unknown>) ? laneOrientations.get(keyOf(context)) : undefined) === "horizontal" ? icons.lanesHorizontal : icons.lanesVertical }),
      },
      ...Object.fromEntries(FLOW_DOMAINS.map((domain) => [`domain${domain[0]!.toUpperCase()}${domain.slice(1)}State`, domainState(domain)])),
      // One button: it shows while a selected actor is closed, and hides once all of them are open.
      toggleContentState: {
        subscribe,
        get: (context: unknown) => {
          if (kindOf(context) === "actor" || kindOf(context) === "route") return { visible: false };
          if (actorsWithContent(context as Payload, true).length) return { visible: true, enabled: true, title: ctx.i18n.key("graph.showContent") };
          if (actorsWithContent(context as Payload, false).length) return { visible: true, enabled: true, icon: icons.eyeOff, title: ctx.i18n.key("graph.hideContent") };
          return { visible: true, enabled: false };
        },
      },
      // The graph of a product is computed: its nodes are not aligned by hand.
      alignState: arrangeState(2),
      spaceState: arrangeState(3),
      transformationNodeState: {
        subscribe,
        get: (context: unknown) => {
          const shown = pickedTransformations(context);
          return { visible: true, enabled: shown.length > 0 && !core.isReadOnly(docOf(context as Record<string, unknown>) ?? ""), checked: shown.length > 0 && shown.every(([, asNode]) => asNode) };
        },
      },
      graphOpenState: {
        subscribe,
        get: (context: unknown) => ({ enabled: !!productToOpenOf(context) || actorIdsOf(ctx.selection.getAll(context as never)).length > 0 || ctx.selection.getAll(context as never).some((e) => e.kind === ROUTE_SELECTION) }),
      },
      orientationState: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          const direction = docId ? directions.get(keyOf(context)) ?? "left-to-right" : "left-to-right";
          return { icon: direction === "right-to-left" ? icons.arrowLeft : icons.arrowRight };
        },
      },
    },
    payloads: { graphTarget: (context: unknown) => context },
    values: {
      ...(facetValues as Record<string, never>),
      ...(groups.values as unknown as Record<string, never>),
      ...(declarations.values as unknown as Record<string, never>),
      paletteSelectedIds: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Payload);
          const entries = ctx.selection.getAll(paletteScope(context as Payload));
          return entries.filter((e) => TYPE_SELECTIONS.has(e.kind) && e.context?.docId === docId).flatMap((e) => e.ids);
        },
      },
      paletteNodes: { subscribe, get: (context: unknown) => paletteOf(actorTypePalette, "actor_type", context) },
      itemTypePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(itemTypePalette, "item_type", context) },
      transformationTypePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(transformationTypePalette, "transformation_type", context) },
      flowTypePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(flowTypePalette, "flow_type", context) },
      routeTypePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(routeTypePalette, "route_type", context) },
      graphGrid: {
        subscribe,
        get: (context: unknown) => (docOf(context as Record<string, unknown>) ? grids.get(keyOf(context)) ?? NO_GRID : NO_GRID),
      },
      ...(geometry.values as unknown as Record<string, never>),
      scopeTypePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(scopeTypePalette, "scope_type", context) },
      tagNodeStylePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(tagNodeStylePalette, "tag_node_style", context) },
      itemRows,
      entityPaletteSections: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return EMPTY_SECTIONS;
          nodesOf(context);
          const next = entitiesOf(docId, context).map((section) => ({
            id: section.id,
            title: section.title,
            translate: false,
            items: section.items.map(toItem),
            transfer: { export: { kind: { actor: ACTOR_KIND, item: ITEM_KIND, route: ROUTE_KIND, scope: SCOPE_KIND }[section.schema] } },
            selectEvent: "scflow/palette.select",
            textEvent: "scflow/palette.text",
            // A scope has no graph of its own to open.
            ...(section.schema === "scope" ? {} : { openEvent: "scflow/palette.open" }),
          }));
          // The shell re-renders when the returned reference changes: return the
          // previous array while the content is unchanged, or React loops forever.
          const key = JSON.stringify(next);
          const memoId = keyOf(context);
          const previous = sectionsMemo.get(memoId);
          if (previous && previous.key === key) return previous.value;
          sectionsMemo.set(memoId, { key, value: next });
          return next;
        },
      },
      // Flat entity lists: the shell palette does not take reactive sections
      // yet, so the per-type projection is flattened until it does.
      actorPaletteNodes: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return entitiesOf(docId, context).filter((s) => s.schema === "actor").flatMap((s) => s.items).map(toItem);
        },
      },
      itemPaletteNodes: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return entitiesOf(docId, context).filter((s) => s.schema === "item").flatMap((s) => s.items).map(toItem);
        },
      },
      tagEdgeStylePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(tagEdgeStylePalette, "tag_edge_style", context) },
      typePaletteSections: { subscribe, get: typeSections },
      graphLegend: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return (legendCache.get(keyOf(context)) ?? []).map((section) => ({ ...section, translate: false }));
        },
      },
      graphLaneOrientation: {
        subscribe,
        get: (context: unknown) => (docOf(context as Record<string, unknown>) ? laneOrientations.get(keyOf(context)) ?? "vertical" : "vertical"),
      },
      graphFit: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          return docId ? fitRequests.get(keyOf(context)) ?? 0 : 0;
        },
      },
      graphAnnotations: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return (annotationCache.get(keyOf(context)) ?? []).map((a) => ({
            id: a.id, text: a.text, target: a.target, offset: a.offset, width: a.width, align: a.align, style: "callout",
            payload: { noteId: a.noteId },
          }));
        },
      },
      // Only the graph of the network says it is empty; a detail graph shows nothing.
      graphEmptyText: { subscribe, get: (context: unknown) => (kindOf(context) === "network" ? ctx.i18n.key("graph.empty") : "") },
      graphSelectedIds: {
        subscribe,
        get: (context: unknown) => {
          // Compound selections (item + held_item, flow + graph_edge): highlight from every entry.
          const out = new Set<string>();
          const all = ctx.selection.getAll(context as never);
          // Edges tapped in the graph: highlight exactly those views, never every
          // edge of their flow, so a single tapped edge keeps its bend/curve handle
          // (the graph shows handles only on a single selected edge).
          const tapped = all.flatMap((s) => Array.isArray(s.context?.graphEdgeIds) ? s.context.graphEdgeIds as string[] : []);
          tapped.forEach((id) => out.add(id));
          for (const selection of all) {
            if (selection.kind === EDGE_GEOMETRY_SELECTION) { if (!tapped.length) selection.ids.forEach((id) => out.add(id)); continue; }
            if (selection.kind === EDGE_SELECTION) {
              if (tapped.length) continue;
              const docId = docOf(context as Record<string, unknown>);
              const flows = new Set(selection.ids);
              for (const edge of docId ? edgeCache.get(keyOf(context)) ?? [] : []) {
                if (edge.flowId && flows.has(edge.flowId)) out.add(edge.id);
                // A flow drawn inside a group highlights the group.
                if (edge.kind === "flow_group" && edge.flowIds?.some((f) => flows.has(f))) out.add(edge.id);
              }
              continue;
            }
            if (selection.kind === ROUTE_SELECTION) {
              if (tapped.length) continue;
              const routes = new Set(selection.ids);
              const docId = docOf(context as Record<string, unknown>);
              for (const edge of docId ? edgeCache.get(keyOf(context)) ?? [] : []) if (edge.kind === "route_leg" && (edge.routeIds ?? [edge.routeId ?? ""]).some((id) => routes.has(id))) out.add(edge.id);
              continue;
            }
            // A transformation selected elsewhere than on its edges highlights them all.
            if (selection.kind === TRANSFORMATION_SELECTION && !tapped.length) {
              const docId = docOf(context as Record<string, unknown>);
              for (const edge of docId ? edgeCache.get(keyOf(context)) ?? [] : []) if (edge.transformationId && selection.ids.includes(edge.transformationId)) out.add(edge.id);
            }
            const ids = new Set(selection.kind === STOP_SELECTION ? actorIdsOf([selection]) : selection.ids);
            const graphNodeIds = selection.context?.graphNodeIds;
            const pickedNodes = Array.isArray(graphNodeIds) ? new Set(graphNodeIds) : undefined;
            for (const n of nodesOf(context)) {
              if (pickedNodes && !pickedNodes.has(n.id)) continue;
              if (selection.kind === HELD_ITEM_SELECTION && n.heldItemId && ids.has(n.heldItemId)) out.add(n.id);
              if (selection.kind === TRANSFORMATION_SELECTION && n.transformationId && ids.has(n.transformationId)) out.add(n.id);
              if ((selection.kind === ACTOR_SELECTION || selection.kind === STOP_SELECTION) && n.actorId && ids.has(n.actorId)) out.add(n.id);
              if (selection.kind === (n.direction === "in" ? SOURCE_SELECTION : DEMAND_SELECTION) && n.declarationId && ids.has(n.declarationId)) out.add(n.id);
            }
          }
          const lit = highlight.get();
          if (lit && lit.docId === docOf(context as Record<string, unknown>)) {
            for (const entity of lit.ids) for (const id of drawnAs(entity, nodesOf(context), edgeCache.get(keyOf(context)) ?? [])) out.add(id);
          }
          return [...out];
        },
      },
    },
    graphNodes: {
      graphNodes: {
        subscribe,
        get: (context: unknown) => {
          nodesOf(context);
          return shellNodes.get(keyOf(context)) ?? EMPTY_SHELL;
        },
      },
    },
    graphLanes: {
      graphLanes: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return (laneCache.get(keyOf(context)) ?? []).map((l) => ({
            id: l.id,
            title: laneTitle(l),
            x: l.x,
            y: l.y,
            width: l.width,
            height: l.height,
            color: l.color,
            group: l.group ? { id: l.group } : undefined,
            payload: { scopeId: l.scopeId },
          }));
        },
      },
    },
    graphEdges: {
      graphEdges: {
        subscribe,
        get: (context: unknown) => {
          if (!docOf(context as Record<string, unknown>)) return EMPTY_SHELL;
          nodesOf(context);
          return shellEdges.get(keyOf(context)) ?? EMPTY_SHELL;
        },
      },
    },
  } as never);

  const offLayout = ctx.graphs.provide("flow-layout", "scflow:graph", {
    // A detail graph has no lane: the layout would move nothing there.
    applies: (context: unknown) => kindOf(context) === "network",
    direction: (view: GraphViewSnapshot) => {
      const docId = docOf({ params: view.params });
      return docId ? directions.get(keyOf(view)) ?? "left-to-right" : "left-to-right";
    },
    edgeDepth: (view: GraphViewSnapshot, edgeId: string) => {
      const docId = docOf({ params: view.params });
      return docId ? edgeCache.get(keyOf(view))?.find((edge) => edge.id === edgeId)?.depth : undefined;
    },
    subscribe: (listener: () => void) => {
      layoutListeners.add(listener);
      return () => void layoutListeners.delete(listener);
    },
  });

  // ---- handlers -------------------------------------------------------------
  // Every gesture on a graph runs an action of scflow:graph, in the transaction of the gesture.
  const graphAction = (docId: string, id: string, params: Record<string, unknown>) => executeModelAction(core.mcl, core.locatorOf(docId), id, params);
  /** Writes the geometry the shell gave to nodes, each named by what it shows. */
  const placeNodes = async (docId: string, graphId: string, moves: Array<{ id: string; position: { x: number; y: number }; size?: { width: number; height: number } }>) => {
    const nodes = await projectNodes(core.mcl, core.locatorOf(docId), graphId, ctx.i18n.locale);
    for (const move of moves) {
      const node = nodes.find((n) => n.id === move.id);
      const target = node ? nodeTargetOf(node, nodes) : undefined;
      if (target) await graphAction(docId, "graph/place_node", { graph: graphId, ...target, x: move.position.x, y: move.position.y, ...move.size });
    }
  };
  /** The actor a command "Open" shows: the actor selected. */
  const actorToOpenOf = (payload: Payload): string | undefined =>
    (payload as { actorId?: string }).actorId ?? actorIdsOf(ctx.selection.getAll(payload as never))[0];
  /** The product a command "Open" shows: that of the held items selected, when they hold one item and nothing else is to open. */
  const productToOpenOf = (source: unknown): string | undefined => {
    const entries = ctx.selection.getAll(source as never);
    if (actorIdsOf(entries).length) return undefined;
    const ids = entries.find((entry) => entry.kind === HELD_ITEM_SELECTION)?.context?.["itemIds"];
    return Array.isArray(ids) && ids.length === 1 ? String(ids[0]) : undefined;
  };
  // "Hide content" and "Show content": the level of detail of one graph, one undo step each.
  const setContent = async (payload: Payload, shown: boolean) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId)) return;
    const actors = actorsWithContent(payload, shown);
    const graphId = actors.length ? await graphOf(docId, payload) : null;
    if (!graphId) return;
    await graphAction(docId, "graph/set_actor_content", { graph: graphId, actors, shown });
    await refresh(docId);
  };
  ctx.registerHandler<Payload>("scflow/graph.content.hide", async ({ payload }) => setContent(payload, false));
  ctx.registerHandler<Payload>("scflow/graph.content.show", async ({ payload }) => setContent(payload, true));
  ctx.registerHandler<Payload>("scflow/graph.content.toggle", async ({ payload }) => setContent(payload, actorsWithContent(payload, true).length > 0));

  // Double-click on a node: an actor opens its graph, a held item the graph of its item. The shell then leaves the
  // text editor to the plugin, which asks for it on any other node.
  ctx.registerHandler<Payload>("scflow/graph.node.open", async ({ payload }) => {
    const docId = docOf(payload);
    const nodeId = payload?.nodeId;
    if (!docId || !nodeId || boxOf(payload, nodeId)) return;
    const find = () => cache.get(keyOf(payload))?.find((node) => node.id === nodeId);
    if (!find()) await refresh(docId).catch(() => undefined);
    const node = find();
    if (node?.kind === "actor" && node.actorId) ctx.emit("scflow/graph.open", { ...payload, actorId: node.actorId });
    else if (node?.kind === "held_item" && node.itemId) ctx.emit("scflow/graph.open", { ...payload, itemId: node.itemId });
    else ctx.emit("shell/graph.editText", { id: nodeId, tabId: payload.context?.tabId ?? payload.tabId });
  });

  // Double-click on an edge: the leg of a route opens the graph of its route.
  ctx.registerHandler<Payload & { edgeId?: string }>("scflow/graph.edge.open", async ({ payload }) => {
    const docId = docOf(payload);
    const edgeId = payload?.edgeId;
    if (!docId || !edgeId) return;
    const find = () => edgeCache.get(keyOf(payload))?.find((edge) => edge.id === edgeId);
    if (!find()) await refresh(docId).catch(() => undefined);
    const edge = find();
    if (edge?.kind === "route_leg" && edge.routeId && (edge.routeIds?.length ?? 1) === 1) ctx.emit("scflow/graph.open", { ...payload, routeId: edge.routeId });
  });

  // A tab opens only on this command. The first opening makes the graph of the actor, with its view; the next ones
  // give the focus to the same tab.
  ctx.registerHandler<Payload>("scflow/graph.open", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !docs) return;
    // A payload that names an actor, a route or an item wins over what is selected.
    const named = payload as { actorId?: string; routeId?: string; itemId?: string };
    const picked = ctx.selection.getAll(payload as never);
    const routeId = named.routeId ?? (named.actorId || named.itemId || actorIdsOf(picked).length ? undefined : picked.find((entry) => entry.kind === ROUTE_SELECTION)?.ids[0]);
    const itemId = named.actorId || routeId ? undefined : named.itemId ?? productToOpenOf(payload);
    if (itemId) {
      // The graph of a product: the view that names it, else a new one, as from the list of graphs.
      const view = docs.model.get().documents.find((doc) => doc.id === docId)?.views?.find((entry) => entry.params?.["itemId"] === itemId);
      if (view || !core.isReadOnly(docId)) detailGraphs.open(docId, { itemId }, payload.context?.tabId ?? payload.tabId, view?.key);
      return;
    }
    const actorId = routeId ? undefined : actorToOpenOf(payload);
    if (!actorId && !routeId) return;
    const existing = routeId
      ? await viewKeyOfRoute(core.mcl, core.locatorOf(docId), routeId)
      : await viewKeyOfActor(core.mcl, core.locatorOf(docId), actorId!);
    const views = docs.model.get().documents.find((doc) => doc.id === docId)?.views ?? [];
    // A graph already there gets what its actor holds and it lacks; a new one gets the content when it is made.
    if (existing && !core.isReadOnly(docId)) {
      // Not awaited: the write waits for the end of the transaction this handler runs in.
      setTimeout(() => void core.runOutsideHistory(docId, "graph/ensure_graph", { view_key: existing, name: ctx.i18n.t("graph.default"), complete: true })
        .then(() => refresh(docId))
        .catch((error) => console.error("[scflow] the graph could not be completed", error)), 0);
    }
    detailGraphs.open(docId, routeId ? { routeId } : actorId!, payload.context?.tabId ?? payload.tabId, views.some((view) => view.key === existing) ? existing : undefined);
  });
  // What an assistant added inside an actor is shown on the graph of that actor, and the network stays the graph in
  // use, so the next request starts from it. A user working on another kind of graph is left there.
  ctx.registerHandler<{ docId: string; actorId: string }>("scflow/graph.follow", async ({ payload: { docId, actorId } }) => {
    if (!docs || core.isReadOnly(docId)) return;
    const views = docs.model.get().documents.find((doc) => doc.id === docId)?.views ?? [];
    const activeKey = activeGraphViewKey(docs, docId, ctx.views);
    const active = views.find((view) => view.key === activeKey);
    const source = ctx.views.capture(docId).tabs.find((tab) => tab.params?.viewKey === activeKey);
    if (!active || !isNetworkView(active) || !source) return;
    // A refused batch leaves no actor.
    const actors = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "scflow.actor" } as never)).after as { id?: unknown }[];
    if (!actors.some((actor) => actor.id === actorId)) return;
    const existing = await viewKeyOfActor(core.mcl, core.locatorOf(docId), actorId);
    if (existing) {
      // Not awaited: the write waits for the end of the transaction this handler runs in.
      setTimeout(() => void core.runOutsideHistory(docId, "graph/ensure_graph", { view_key: existing, name: ctx.i18n.t("graph.default"), complete: true })
        .then(() => refresh(docId))
        .catch((error) => console.error("[scflow] the graph could not be completed", error)), 0);
    }
    detailGraphs.open(docId, actorId, source.id, views.some((view) => view.key === existing) ? existing : undefined,
      () => ctx.emit("documents/view.open", { docId, key: activeKey }));
  });
  const badgeMemo = new Map<string, { label: string; scoped: boolean }>();
  const disposeContextBadge = ctx.place({
    id: "graphContextBadge",
    toolbar: "view:scflow:graph",
    group: "shown",
    order: 5,
    widget: {
      valueType: "scflow:graph_context",
      commitOn: "change",
      event: "scflow/graph.contextInfo",
      label: ctx.i18n.key("graph.contextAll"),
      value: {
        subscribe,
        get: (context: unknown) => {
          // Same reference while unchanged, or the shell re-renders forever.
          const key = keyOf(context);
          const info = contextInfo.get(key);
          const label = info ? ctx.i18n.t("graph.contextOf").replace("{name}", info.label) : ctx.i18n.t("graph.contextAll");
          const previous = badgeMemo.get(key);
          if (previous && previous.label === label && previous.scoped === !!info) return previous;
          const next = { label, scoped: !!info };
          badgeMemo.set(key, next);
          return next;
        },
      },
    },
  });

  // The graph of a product only: which way it looks.
  const disposeProductView = ctx.place({
    id: "graphProductView",
    toolbar: "view:scflow:graph",
    group: "shown",
    order: 7,
    widget: {
      valueType: "scflow:product_view",
      commitOn: "change",
      event: "scflow/graph.productView",
      label: ctx.i18n.key("graph.productView"),
      // Empty on any other graph: the list then draws nothing.
      value: { subscribe, get: (context: unknown) => productViewsOfGraphs.get(keyOf(context)) ?? "" },
    },
  });
  ctx.registerHandler<Payload & { value?: string }>("scflow/graph.productView", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId) || !isProduct(payload)) return;
    const graphId = await graphOf(docId, payload);
    const view = payload?.value;
    if (!graphId || !view || view === productViewsOfGraphs.get(keyOf(payload))) return;
    await core.runModelAction(docId, "graph/set_product_view", { graph: graphId, product_view: view });
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  });

  ctx.registerHandler<Payload>("scflow/graph.product.layout.toggle", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId) || !isProduct(payload)) return;
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    const layout = productLayouts.get(keyOf(payload)) === "bom" ? "flow" : "bom";
    await core.runModelAction(docId, "graph/set_product_layout", { graph: graphId, product_layout: layout });
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  });

  /** Selects what a detail graph shows the inside of; false on a graph of the network. */
  const selectContext = (payload: Payload): boolean => {
    const docId = docOf(payload);
    const info = contextInfo.get(keyOf(payload));
    if (!docId || !info) return false;
    ctx.selection.set(payload as never, info.itemIds
      ? { kind: ITEM_SELECTION, ids: info.itemIds, context: { docId, schema: "scflow.item" } }
      : info.routeId ? { kind: ROUTE_SELECTION, ids: [info.routeId], context: { docId, schema: "scflow.route", fromGraph: true } }
        : { kind: ACTOR_SELECTION, ids: [info.actorId!], context: { docId, schema: "scflow.actor" } });
    return true;
  };

  // Context badge: selects the context object so its properties show.
  ctx.registerHandler<Payload>("scflow/graph.contextInfo", ({ payload }) => void selectContext(payload));

  ctx.registerHandler<Payload>("scflow/graph.fitAll", ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    listeners.forEach((listener) => listener());
  });

  ctx.registerHandler<Payload>("scflow/graph.orientation", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload, true);
    if (!graphId) return;
    await toggleGraphDirection(core.mcl, locator, graphId);
    // The graph of a route keeps its positions: they are computed again for the new direction.
    if (await graphRouteOf(core.mcl, locator, graphId)) {
      await core.runModelAction(docId, "graph/arrange", { graph: graphId });
      fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    }
    await refresh(docId);
  });

  for (const mode of ["align", "space"] as const) {
    ctx.registerHandler<Payload>(`scflow/graph.${mode}`, ({ payload }) => {
      const docId = docOf(payload);
      if (!docId || core.isReadOnly(docId) || isProduct(payload)) return;
      // The shell gives the positions back through `positionsEvent`, in one undo step.
      ctx.graphs.arrange(payload as never, pickedNodeIds(payload), mode);
    });
  }

  /** Shows transformations as nodes in the graph of the payload, or as edges again. */
  const setTransformationNodes = async (payload: Payload, ids: string[], asNode: boolean) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId)) return;
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    for (const transformation of ids) await core.runModelAction(docId, "graph/set_transformation_node", { graph: graphId, transformation, as_node: asNode });
    await refresh(docId);
    // Selected again by what draws them now: the edges or the node selected before are gone.
    const tabId = payload.context?.tabId ?? payload.tabId;
    const wanted = new Set(ids);
    const graphNodeIds = (cache.get(keyOf(payload)) ?? []).filter((node) => node.transformationId && wanted.has(node.transformationId)).map((node) => node.id);
    const graphEdgeIds = (edgeCache.get(keyOf(payload)) ?? []).filter((edge) => edge.transformationId && wanted.has(edge.transformationId)).map((edge) => edge.id);
    const params = { docId, viewKey: graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views) };
    ctx.selection.set({ tabId, context: { tabId } } as never, { kind: TRANSFORMATION_SELECTION, ids, context: {
      docId, schema: "scflow.transformation", tabId, params, ...(graphNodeIds.length ? { graphNodeIds } : { graphEdgeIds }),
    } });
  };
  ctx.registerHandler<Payload>("scflow/graph.transformation.node", async ({ payload }) => {
    const picked = pickedTransformations(payload);
    if (picked.length) await setTransformationNodes(payload, picked.map(([id]) => id), !picked.every(([, asNode]) => asNode));
  });
  // The inputs and outputs of a transformation, edited in its properties: a move is an action of its own.
  ctx.registerHandler<Payload & { rowId?: string; key?: string; value?: unknown }>("scflow/transformation.line.set", async ({ payload }) => {
    const docId = ctx.selection.currentAll.get().find((entry) => entry.kind === TRANSFORMATION_SELECTION)?.context?.docId;
    if (typeof docId !== "string" || core.isReadOnly(docId) || !payload?.rowId || typeof payload.value !== "string" || !payload.value) return;
    const line = await rowOf(docId, "scflow.transformation_line", payload.rowId);
    if (!line) return;
    if (payload.key === "transformation") {
      await core.runModelAction(docId, "scflow/move_transformation_line", { id: payload.rowId, transformation: payload.value });
    } else if (payload.key === "held_item" && payload.value !== refId(line["held_item"])) {
      // The new line first, so that the transformation never loses its last input or output.
      await core.runModelAction(docId, "scflow/connect_transformation_line", { transformation: refId(line["transformation"])!, held_item: payload.value, role: line["role"] });
      await core.runModelAction(docId, "scflow/disconnect_transformation_line", { id: payload.rowId });
    }
    await refresh(docId);
  });

  // The graph of an actor has no lane, so the layout of the shell moves nothing there: the arrange command does.
  ctx.registerHandler<Payload>("scflow/graph.arrange", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId)) return;
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    await core.runModelAction(docId, "graph/arrange", { graph: graphId });
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  });

  // The items the graph of a product follows.
  for (const verb of ["add", "remove"] as const) {
    ctx.registerHandler<Payload>(`scflow/graph.product.${verb}`, async ({ payload, services }) => {
      const docId = docOf(payload);
      if (!docId || core.isReadOnly(docId) || !isProduct(payload)) return;
      const graphId = await graphOf(docId, payload);
      if (!graphId) return;
      const followed = new Set(await productItemsOf(core.mcl, core.locatorOf(docId), graphId));
      if (verb === "remove" && followed.size < 2) return;
      const item = await productViews.askItem(docId, services, ctx.i18n.t(`graph.${verb}Product`), (id) => followed.has(id) === (verb === "remove"));
      if (!item) return;
      await core.runModelAction(docId, `graph/${verb}_product`, { graph: graphId, item });
      fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
      await refresh(docId);
    });
  }

  // A domain button: the choice is saved on the graph, one undo step.
  for (const domain of FLOW_DOMAINS) {
    ctx.registerHandler<Payload>(`scflow/graph.domain.${domain}`, async ({ payload }) => {
      const docId = docOf(payload);
      if (!docId || core.isReadOnly(docId)) return;
      const graphId = await graphOf(docId, payload, true);
      if (!graphId) return;
      const domains = await toggledDomains(core.mcl, core.locatorOf(docId), graphId, domain);
      if (!domains) return;
      const before = (await projectShown(core.mcl, core.locatorOf(docId), graphId, ctx.i18n.locale)).nodes;
      await core.runModelAction(docId, "graph/set_domains", { graph: graphId, domains });
      // What is visible stays where it is; what comes back moves only off what it would cover. The graph of a
      // product computes its own layout.
      if (!(await productItemsOf(core.mcl, core.locatorOf(docId), graphId)).length) {
        const after = (await projectShown(core.mcl, core.locatorOf(docId), graphId, ctx.i18n.locale)).nodes;
        const moves = freeRevealed(before, after);
        if (moves.length) await placeNodes(docId, graphId, moves);
      }
      await refresh(docId);
      listeners.forEach((listener) => listener());
    });
  }

  // Lane orientation per view: UI state saved in the document's "scflow-ui"
  // section (not in the model, not in undo). Default: vertical lanes.
  ctx.registerHandler<Payload>("scflow/graph.laneOrientation", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const key = keyOf(payload);
    const next: LaneOrientation = (laneOrientations.get(key) ?? "vertical") === "vertical" ? "horizontal" : "vertical";
    const graphId = await graphOf(docId, payload);
    // The action transposes the lanes and the nodes, as the shell expects of the owner; one undo step.
    if (graphId && !core.isReadOnly(docId)) await core.runModelAction(docId, "graph/set_lane_orientation", { graph: graphId, lane_orientation: next });
    fitRequests.set(key, (fitRequests.get(key) ?? 0) + 1);
    await refresh(docId);
  });

  ctx.registerHandler<Payload>("scflow/graph.positions", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodePositions?.length || isProduct(payload)) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    await placeNodes(docId, graphId, payload.nodePositions);
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  });

  /**
   * A route type dropped on an actor creates a route with a first stop there, or
   * a round trip through the selected actors (in the order they were picked)
   * when the actor is one of them. A route dropped on an actor gets a stop there.
   */
  const dropRoutes = async (payload: Payload & TransferDropPayload, docId: string, routeTypeIds: string[], routeIds: string[]) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const nodeOf = () => (cache.get(keyOf(payload)) ?? []).find((n) => n.id === payload.targetNodeId);
    // A node placed moments ago may not be in the cache yet: refresh once.
    if (payload.targetNodeId && !nodeOf()) await refresh(docId).catch(() => undefined);
    const node = nodeOf();
    const actorId = node?.kind === "actor" ? node.actorId : node?.ownerActorId;
    if (!actorId) {
      // A route type on the background: an empty route, built on its graph.
      if (payload.targetNodeId || !routeTypeIds[0]) return;
      const routeId = await createEmptyRoute(core.mcl, core.locatorOf(docId), routeTypeIds[0], ctx.i18n.locale);
      await refresh(docId);
      ctx.selection.set(payload as never, { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route", fromGraph: true } });
      ctx.emit("scflow/graph.open", { docId, context: { tabId }, routeId });
      return;
    }
    const locator = core.locatorOf(docId);
    const picked = ctx.selection.getAll(payload as never)
      .filter((e) => e.kind === ACTOR_SELECTION && e.context?.docId === docId).flatMap((e) => e.ids);
    const stops = picked.length > 1 && picked.includes(actorId) ? picked : [actorId];
    let routeId = routeIds[0];
    if (routeTypeIds[0]) routeId = await createRouteThroughActors(core.mcl, locator, routeTypeIds[0], stops, ctx.i18n.locale);
    else if (routeId) await addRouteStops(core.mcl, locator, routeId, [actorId]);
    if (!routeId) return;
    await refresh(docId);
    const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
    ctx.selection.set(payload as never, [
      { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route", fromGraph: true } },
      { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { docId, params: { docId, viewKey }, tabId } },
    ]);
  };

  /** A gesture that is refused says why, and writes nothing. */
  const refuse = async (dialogs: DialogService | undefined, reason: string, detail = "") => {
    const message = `${ctx.i18n.t(`graph.refused.${reason}`)}${detail ? ` ${detail}` : ""}`;
    if (!dialogs) throw new Error(message);
    await dialogs.choose({ title: ctx.i18n.t("edgeGroup.refused"), message, choices: [{ id: "ok", label: ctx.i18n.t("edgeGroup.ok") }] });
  };
  /** Whether a route can take every item of a drop: its domain is one of the type of the route. */
  const routeTakes = async (docId: string, routeId: string, itemIds: string[], itemTypeIds: string[] = []) => {
    const domains = await routeTypeDomains(docId, routeId);
    const typeIds = [...itemTypeIds, ...await Promise.all(itemIds.map(async (id) => refId((await rowOf(docId, "scflow.item", id))?.type) ?? ""))];
    const types = await Promise.all(typeIds.map((id) => rowOf(docId, "scflow.item_type", id)));
    return types.every((type) => !type?.domain || domains.includes(String(type.domain)));
  };

  /** The flow type selected in the type palette, which a new flow takes. */
  const paletteFlowType = (docId: string): string | undefined =>
    ctx.selection.getAll(paletteScope(undefined))
      .find((e) => e.kind === "core-plugin:flow_type" && e.context?.docId === docId)?.ids[0];

  /** A flow type dropped on an edge types its flows, which are then selected. */
  const dropFlowType = async (payload: Payload & TransferDropPayload, docId: string, flowTypeId: string, dialogs?: DialogService) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const edgeOf = () => (edgeCache.get(keyOf(payload)) ?? []).find((e) => e.id === payload.targetEdgeId);
    if (!edgeOf()) await refresh(docId).catch(() => undefined);
    const edge = edgeOf();
    if (!edge) return;
    if (edge.merged) return refuse(dialogs, "mergedEdge");
    if (!await setEdgeFlowType(core.mcl, core.locatorOf(docId), edge, flowTypeId)) {
      if (edge.kind === "route_leg") await refuse(dialogs, "flowType");
      return;
    }
    await refresh(docId);
    selectEdges({ ...payload, edgeIds: edge.kind === "flow_group" ? edge.memberIds ?? [] : [edge.id] });
  };

  /**
   * Drops on an edge: each item makes a flow carrying it between the ends of
   * the edge (on the route of a leg), an item type first creating its item; a route type turns a grouped edge into a
   * route; a route puts the flows of a flow edge on it, all or none.
   */
  const dropOnEdge = async (payload: Payload & TransferDropPayload, docId: string, itemIds: string[], itemTypeIds: string[], routeTypeIds: string[], routeIds: string[], dialogs?: DialogService) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const locator = core.locatorOf(docId);
    const key = keyOf(payload);
    const edgeOf = () => (edgeCache.get(key) ?? []).find((e) => e.id === payload.targetEdgeId);
    if (!edgeOf()) await refresh(docId).catch(() => undefined);
    const edge = edgeOf();
    if (!edge) return;
    if (edge.merged) return refuse(dialogs, "mergedEdge");
    if (routeTypeIds[0] && edge.kind === "flow_group") {
      const routeId = await createRouteFromGroup(core.mcl, locator, edge.flowIds ?? [], routeTypeIds[0], ctx.i18n.locale);
      await refresh(docId);
      const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
      ctx.selection.set(payload as never, [
        { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route", fromGraph: true } },
        { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { docId, params: { docId, viewKey }, tabId } },
      ]);
      return;
    }
    if (routeIds[0] && (edge.kind === "flow_group" || edge.kind === "flow")) {
      // A refusal of the model throws, and the transaction of the drop is cancelled whole.
      const flowIds = edge.kind === "flow" ? (edge.flowId ? [edge.flowId] : []) : edge.flowIds ?? [];
      await setFlowsRoute(core.mcl, locator, flowIds, routeIds[0]);
      await refresh(docId);
      const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
      ctx.selection.set(payload as never, [
        { kind: ROUTE_SELECTION, ids: [routeIds[0]], context: { docId, schema: "scflow.route", fromGraph: true } },
        { kind: ROUTE_VIEW_SELECTION, ids: [routeIds[0]], context: { docId, params: { docId, viewKey }, tabId } },
      ]);
      return;
    }
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    // On a route: an edge of a route, or a flow on the graph of a route.
    const routeId = edge.kind === "route_leg" ? edge.routeId : await graphRouteOf(core.mcl, locator, graphId);
    if (routeId && !await routeTakes(docId, routeId, itemIds, itemTypeIds)) return refuse(dialogs, "itemDomain");
    const created: string[] = [];
    const nodes = cache.get(key) ?? [];
    // Only an edge that takes a flow creates the items of the types, so that none is left without one.
    const takesFlow = edge.kind === "flow" || edge.kind === "flow_group" || edge.kind === "route_leg";
    for (const itemId of [...itemIds, ...(takesFlow ? await createItemsFromTypes(core.mcl, locator, itemTypeIds) : [])]) {
      const edgeId = await createFlowOnEdge(core.mcl, locator, graphId, edge, itemId, nodes, paletteFlowType(docId));
      if (edgeId) created.push(edgeId);
    }
    if (!created.length) return;
    await refresh(docId);
    selectEdges({ ...payload, edgeIds: created });
  };

  const addStops = async (payload: Payload, docId: string, graphId: string, routeId: string, actorIds: string[]) => {
    if (core.isReadOnly(docId)) return;
    const locator = core.locatorOf(docId);
    const stops = new Set(await routeStopActors(core.mcl, locator, routeId));
    const added = [...new Set(actorIds)].filter((id) => !stops.has(id));
    if (!added.length) return;
    await addRouteStops(core.mcl, locator, routeId, added);
    await core.runModelAction(docId, "graph/arrange", { graph: graphId });
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  };

  ctx.registerHandler<Payload & TransferDropPayload>("scflow/graph.drop", async ({ payload: dropped, services }) => {
    // A drop on a box of a grouping tag is a drop on what holds the box.
    const box = boxOf(dropped, dropped?.targetNodeId);
    const payload = box ? { ...dropped, targetNodeId: box.parentId } : dropped;
    const docId = docOf(payload);
    if (!docId || !payload?.items?.length || isProduct(payload)) return;
    const sameDoc = payload.items.filter((i) => {
      const from = i.source.params?.["docId"];
      return typeof from !== "string" || from === docId;
    });
    const actorIds = sameDoc.filter((i) => i.kind === ACTOR_KIND).map((i) => i.id);
    const typeIds = sameDoc.filter((i) => i.kind === ACTOR_TYPE_KIND).map((i) => i.id);
    const scopeIds = sameDoc.filter((i) => i.kind === SCOPE_KIND).map((i) => i.id);
    const scopeTypeIds = sameDoc.filter((i) => i.kind === SCOPE_TYPE_KIND).map((i) => i.id);
    const itemIds = sameDoc.filter((i) => i.kind === ITEM_KIND).map((i) => i.id);
    const itemTypeIds = sameDoc.filter((i) => i.kind === ITEM_TYPE_KIND).map((i) => i.id);
    const transformationTypeIds = sameDoc.filter((i) => i.kind === TRANSFORMATION_TYPE_KIND).map((i) => i.id);
    const routeTypeIds = sameDoc.filter((i) => i.kind === ROUTE_TYPE_KIND).map((i) => i.id);
    const routeIds = sameDoc.filter((i) => i.kind === ROUTE_KIND).map((i) => i.id);
    const flowTypeIds = sameDoc.filter((i) => i.kind === FLOW_TYPE_KIND).map((i) => i.id);
    // Merged palette: one kind, the id carries the schema (`actor_type/<id>`).
    for (const item of sameDoc.filter((i) => i.kind === TYPE_KIND)) {
      const slash = item.id.indexOf("/");
      const schema = item.id.slice(0, slash);
      const id = item.id.slice(slash + 1);
      if (schema === "actor_type") typeIds.push(id);
      else if (schema === "item_type") itemTypeIds.push(id);
      else if (schema === "transformation_type") transformationTypeIds.push(id);
      else if (schema === "route_type") routeTypeIds.push(id);
      else if (schema === "flow_type") flowTypeIds.push(id);
    }
    // The graph of a route takes items, on its boxes or outside them, and transformation types outside them.
    const openGraph = await graphOf(docId, payload);
    const insideRoute = openGraph ? await graphRouteOf(core.mcl, core.locatorOf(docId), openGraph) : undefined;
    if (insideRoute) {
      // An actor of the model dropped on the graph of a route becomes a stop, after the others.
      if (actorIds.length && actorIds.length === payload.items.length) return addStops(payload, docId, openGraph!, insideRoute, actorIds);
      if (actorIds.length || typeIds.length || scopeIds.length || scopeTypeIds.length || routeTypeIds.length || routeIds.length) return refuse(services?.dialogs, "insideRoute");
      if (!payload.targetEdgeId || payload.targetNodeId) {
        const container = await resolveContainer(core.mcl, core.locatorOf(docId), openGraph!, payload.targetNodeId);
        const outside = container?.actorId === insideRoute;
        if (transformationTypeIds.length && !outside) return refuse(services?.dialogs, "transformationOnBox");
        if (outside && !await routeTakes(docId, insideRoute, itemIds, itemTypeIds)) return refuse(services?.dialogs, "itemDomain");
      }
    }
    // The graph of an actor shows its inside, and the palette lists actors and routes there only to open them.
    const onBackground = !payload.targetNodeId && !payload.targetEdgeId;
    if ((actorIds.length || routeIds.length || (onBackground && routeTypeIds.length)) && paletteContexts.get(keyOf(payload))?.kind === "actor") return refuse(services?.dialogs, "insideActor");
    // A flow type only means something on an edge.
    if (flowTypeIds[0] && payload.targetEdgeId && !payload.targetNodeId) return dropFlowType(payload, docId, flowTypeIds[0], services?.dialogs);
    // Over an edge and no node: an item makes a flow there, a route type turns a group into a route, a route takes its flows.
    if (payload.targetEdgeId && !payload.targetNodeId && (itemIds.length || itemTypeIds.length || routeTypeIds.length || routeIds.length)) return dropOnEdge(payload, docId, itemIds, itemTypeIds, routeTypeIds, routeIds, services?.dialogs);
    if (routeTypeIds.length || routeIds.length) return dropRoutes(payload, docId, routeTypeIds, routeIds);
    if (!actorIds.length && !typeIds.length && !scopeIds.length && !scopeTypeIds.length && !itemIds.length && !itemTypeIds.length && !transformationTypeIds.length) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload, true);
    if (!graphId) return;
    const at = payload.position ?? { x: 120, y: 120 };
    const previousNodes = new Set((await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale)).map((node) => node.id));
    // Dropped on an actor (or inside its box): the drop creates its content.
    const container = await resolveContainer(core.mcl, locator, graphId, payload.targetNodeId);
    if (scopeIds.length) await addScopeLanes(core.mcl, locator, graphId, scopeIds, at);
    // A type of scope creates a scope of that type, drawn as a lane.
    const newScopes = scopeTypeIds.length ? await createScopesFromTypes(core.mcl, locator, graphId, scopeTypeIds, at, ctx.i18n.locale) : [];
    if (container) {
      // An actor is not put inside another: what is dropped on an actor lands beside it. The graph of an actor takes
      // no actor, and holds in its actor what is dropped anywhere.
      if (actorIds.length) await placeActors(core.mcl, locator, graphId, actorIds, at, payload.laneId);
      if (typeIds.length) await createActorsFromTypes(core.mcl, locator, graphId, typeIds, at, payload.laneId);
      if (itemIds.length || itemTypeIds.length) await addItemsToActor(core.mcl, locator, graphId, { itemIds, itemTypeIds }, container, at);
      if (transformationTypeIds.length) await addTransformationsFromTypes(core.mcl, locator, graphId, transformationTypeIds, container, at);
    } else {
      // Items and transformations only exist inside an actor: refused here.
      if (actorIds.length) await placeActors(core.mcl, locator, graphId, actorIds, at, payload.laneId);
      if (typeIds.length) await createActorsFromTypes(core.mcl, locator, graphId, typeIds, at, payload.laneId);
    }
    await refresh(docId);
    const nodeIds = (cache.get(keyOf(payload)) ?? []).filter((node) => !previousNodes.has(node.id)).map((node) => node.id);
    if (nodeIds.length) {
      await selectNodes({ ...payload, nodeIds });
      // The first thing to do with a new actor is to name it. Items and transformations show a derived label: nothing to edit.
      const created = (cache.get(keyOf(payload)) ?? []).find((node) => nodeIds.includes(node.id) && node.kind === "actor");
      const tabId = payload.context?.tabId ?? payload.tabId;
      // An actor already in the model has its name: only one made from a type is named now.
      if (created && typeIds.length && !actorIds.length) ctx.emit("shell/graph.editText", { id: created.id, ...(tabId ? { tabId } : {}) });
    } else {
      const tabId = payload.context?.tabId ?? payload.tabId;
      if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    }
    // The first thing to do with a new scope is to name it: it is selected, and its title edited in place when it is drawn.
    if (newScopes.length) {
      const tabId = payload.context?.tabId ?? payload.tabId;
      const drawn = (laneCache.get(keyOf(payload)) ?? []).find((l) => l.scopeId === newScopes[0]);
      ctx.selection.set(payload as never, { kind: SCOPE_SELECTION, ids: newScopes, context: { docId, schema: "scflow.scope" } });
      if (drawn) ctx.emit("shell/graph.editText", { id: drawn.id, ...(tabId ? { tabId } : {}) });
    }
  });

  const SECTION_SCHEMA: Record<string, "actor" | "item" | "actor_type" | "item_type" | "transformation_type" | "flow_type" | "route_type" | "scope_type" | "tag_node_style" | "tag_edge_style"> = {
    actor_types: "actor_type", item_types: "item_type", transformation_types: "transformation_type", flow_types: "flow_type", route_types: "route_type", scope_types: "scope_type",
    tag_node_styles: "tag_node_style", tag_edge_styles: "tag_edge_style", actors: "actor", items: "item",
  };
  // Dynamic entity sections carry their type schema in the id (`item_type/<id>`).
  const sectionSchemaOf = entitySchemaOf;
  /** A section of the type palette without the domain that splits it (`item_types:physical`). */
  const typeSectionOf = (sectionId: string) => sectionId.split(":")[0]!;

  // Lane header click: its scope opens in the shared properties panel.
  ctx.registerHandler<Payload>("scflow/graph.lane.select", async ({ payload }) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    if (!docId || !payload?.laneId) return;
    const cached = (laneCache.get(keyOf(payload)) ?? []).find((l) => l.id === payload.laneId)?.scopeId;
    const scopeId = cached ?? await scopeOfLane(core.mcl, core.locatorOf(docId), payload.laneId);
    ctx.selection.set(payload as never, scopeId ? { kind: SCOPE_SELECTION, ids: [scopeId], context: { docId, schema: "scflow.scope" } } : null);
  });
  const selectType = (payload: Payload, docId: string, schema: string, id: string) => {
    const scope = paletteScope(payload);
    paletteDocuments.set(scope, docId);
    ctx.selection.set(scope, { kind: `core-plugin:${schema}`, ids: [id], context: { docId, schema } });
  };

  // Palette click: the type opens in the properties panel.
  ctx.registerHandler<Payload & { id?: string; sectionId?: string }>("scflow/palette.select", ({ payload }) => {
    const docId = docOf(payload);
    const schema = payload?.sectionId ? SECTION_SCHEMA[typeSectionOf(payload.sectionId)] ?? sectionSchemaOf(payload.sectionId) : undefined;
    if (docId && schema && payload.id) selectType(payload, docId, schema, payload.id);
  });

  // Double-click on an entity card: the graph of its actor, route or item, as from the active graph.
  ctx.registerHandler<Payload & { id?: string; sectionId?: string }>("scflow/palette.open", ({ payload }) => {
    const docId = docOf(payload);
    const schema = payload?.sectionId ? SECTION_SCHEMA[payload.sectionId] ?? sectionSchemaOf(payload.sectionId) : undefined;
    const named = schema === "actor" ? "actorId" : schema === "route" ? "routeId" : schema === "item" ? "itemId" : undefined;
    if (!docId || !named || !payload?.id) return;
    const viewKey = activeGraphViewKey(docs, docId, ctx.views);
    const tabId = ctx.views?.capture(docId).tabs.find((tab) => tab.params?.viewKey === viewKey)?.id;
    ctx.emit("scflow/graph.open", { docId, context: { tabId }, [named]: payload.id });
  });

  // Palette "+": a valid named type, selected for editing.
  ctx.registerHandler<Payload & { sectionId?: string }>("scflow/palette.add", async ({ payload }) => {
    const docId = docOf(payload);
    const schema = payload?.sectionId ? SECTION_SCHEMA[typeSectionOf(payload.sectionId)] : undefined;
    // Entities palette has no "+": actors/items are created from their types.
    if (!docId || !schema || schema === "actor" || schema === "item") return;
    const locator = core.locatorOf(docId);
    // The new type takes the only domain the active graph shows, or the only one it shows that the model has.
    const shown = activeContext(payload)?.domains ?? [];
    const used = await modelDomains(core.mcl, locator);
    const visible = shown.length === 1 ? shown : shown.filter((domain) => used.includes(domain as (typeof used)[number]));
    // The "+" of a domain section names the domain.
    const chosen = payload.sectionId!.split(":")[1] ?? (visible.length === 1 ? visible[0] : undefined);
    const id = schema === "tag_node_style" || schema === "tag_edge_style"
      ? await createTagStyleFromPalette(core.mcl, locator, schema, ctx.i18n.locale)
      : await createTypeFromPalette(core.mcl, locator, schema, ctx.i18n.locale, chosen);
    await refresh(docId).catch(() => undefined);
    selectType(payload, docId, schema, id);
    // The name of a card is edited in place when its section has a `textEvent`: the new name comes selected.
    if (payload.sectionId && Object.values(PALETTE_NAME_SCHEMA).includes(schema)) {
      const context = payload.context as { pluginId?: string; panelId?: string } | undefined;
      ctx.emit("shell/palette.editText", { pluginId: context?.pluginId ?? "scflow", panelId: context?.panelId ?? "type_palette", sectionId: payload.sectionId, id });
    }
  });

  /**
   * A mark of flows dropped on another held item of its item: every flow of the mark ends there instead, in one undo
   * step. Dropped anywhere else, the mark goes back to its place, since the graph is redrawn.
   */
  const redirectMark = async (payload: Payload, docId: string, mark: GraphNodeView, dialogs: DialogService | undefined) => {
    const at = payload.position!;
    const nodes = cache.get(keyOf(payload)) ?? [];
    const target = nodes.find((node) => node.kind === "held_item" && node.id !== mark.boundaryOf
      && Math.abs(node.x - at.x) <= (node.width ?? 120) / 2 && Math.abs(node.y - at.y) <= (node.height ?? 40) / 2);
    if (!target?.heldItemId || target.heldItemId === mark.boundaryHeld || !mark.flowIds?.length || core.isReadOnly(docId)) return;
    if (target.itemId !== nodes.find((node) => node.id === mark.boundaryOf)?.itemId) return refuse(dialogs, "redirectItem");
    const flows = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "scflow.flow" } as never)).after as Array<Record<string, unknown>>;
    for (const flow of flows.filter((row) => mark.flowIds!.includes(String(row["id"])))) {
      const from = flow["from_held_item"];
      const fromId = typeof from === "string" ? from : String((from as { id?: unknown } | undefined)?.id ?? "");
      const end = fromId === mark.boundaryHeld ? "from_held_item" : "to_held_item";
      await core.runModelAction(docId, "scflow/update_flow", { id: String(flow["id"]), [end]: target.heldItemId });
    }
    await refresh(docId);
  };

  /** An end of a flow or of a group dropped on an actor or a held item: all its flows move there, in one undo step. */
  ctx.registerHandler<Payload & { edgeId?: string; end?: "source" | "target"; nodeId?: string }>("scflow/graph.edge.end", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.edgeId || !payload.end || !payload.nodeId || isProduct(payload) || core.isReadOnly(docId)) return;
    const edge = (edgeCache.get(keyOf(payload)) ?? []).find((entry) => entry.id === payload.edgeId);
    if (!edge?.reconnect?.[payload.end].includes(payload.nodeId)) return;
    const nodes = cache.get(keyOf(payload)) ?? [];
    const moved = nodes.find((node) => node.id === edge[payload.end!])!;
    const target = nodes.find((node) => node.id === payload.nodeId)!;
    const ids = flowsOfEdge(edge);
    const flows = await flowsWithEnds(core.mcl, core.locatorOf(docId));
    for (const flow of flows.filter((row) => ids.includes(String(row["id"])))) {
      const side = flowSideAt(flow, moved);
      if (!side) continue;
      const change = target.kind === "held_item" ? { [`${side}_held_item`]: target.heldItemId } : { [side === "from" ? "source" : "destination"]: target.actorId };
      await core.runModelAction(docId, "scflow/update_flow", { id: String(flow["id"]), ...change });
    }
    ctx.selection.set(payload as never, null);
    await refresh(docId);
  });

  ctx.registerHandler<Payload>("scflow/graph.move", async ({ payload, services }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || !payload.position || isProduct(payload)) return;
    // A mark is computed and has no position: dragging it redirects its flows.
    if (payload.nodeId.startsWith("mark:")) {
      const mark = (cache.get(keyOf(payload)) ?? []).find((node) => node.id === payload.nodeId);
      return mark ? redirectMark(payload, docId, mark, services?.dialogs) : undefined;
    }
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    // A box of a grouping tag has no position: its members move, and take the scope of the lane it is dropped in.
    const box = boxOf(payload, payload.nodeId);
    if (box) {
      const members = (cache.get(keyOf(payload)) ?? []).filter((node) => box.memberIds.includes(node.id));
      if (payload.laneId !== undefined) for (const member of members) {
        if (member.kind === "actor" && member.actorId) await syncActorScope(core.mcl, locator, member.actorId, payload.laneId);
      }
      await applyNodePositions(docId, payload, payload.nodePositions);
      return;
    }
    // A drop in a lane changes the model, then places the node: the actor takes the scope of the
    // lane, and `null`, a drop out of every lane, detaches it from its scope.
    const nodes = await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale);
    const dragged = nodes.find((n) => n.id === payload.nodeId);
    // Only a graph of the network has lanes: a box moved on the graph of a route keeps the scope of its actor.
    if (payload.laneId !== undefined && dragged?.kind === "actor" && !dragged.outline && dragged.actorId) await syncActorScope(core.mcl, locator, dragged.actorId, payload.laneId);
    await placeNodes(docId, graphId, [{ id: payload.nodeId, position: payload.position }]);
    await applyNodePositions(docId, payload, payload.nodePositions);
  });

  // ---- lanes: the shell emits full geometries, we persist them as is -------
  const applyNodePositions = async (docId: string, source: Payload, positions?: Array<{ id: string; position: { x: number; y: number } }>) => {
    if (!positions?.length) return;
    const graphId = await graphOf(docId, source);
    // A mark is computed: it has no position to save.
    const marks = new Set((cache.get(keyOf(source)) ?? []).filter((node) => node.kind === "boundary").map((node) => node.id));
    const moved = positions.filter((entry) => !marks.has(entry.id));
    if (graphId && moved.length) await placeNodes(docId, graphId, moved);
  };
  const laneGeometry = (docId: string, payload: Payload, id: string, at: { x: number; y: number }): LaneGeometry => {
    const lane = (laneCache.get(keyOf(payload)) ?? []).find((l) => l.id === id);
    return { id, x: at.x, y: at.y, width: lane?.width ?? 480, height: lane?.height ?? 200 };
  };

  // The shell spreads the move details into the payload root
  // (`{ laneId, position, delta, nodeIds, nodePositions }`); `move` is a fallback.
  ctx.registerHandler<Payload>("scflow/graph.lane.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.laneId || !payload.position) return;
    await applyLaneGeometries(core.mcl, core.locatorOf(docId), [laneGeometry(docId, payload, payload.laneId, payload.position)]);
    await applyNodePositions(docId, payload, payload.nodePositions ?? payload.move?.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.resize", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    await applyLaneGeometries(core.mcl, core.locatorOf(docId), payload.layout.lanes);
    await applyNodePositions(docId, payload, payload.layout.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.groupMove", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const positions = payload.lanePositions ?? payload.move?.lanePositions ?? [];
    if (positions.length) {
      await applyLaneGeometries(core.mcl, core.locatorOf(docId), positions.map((p) => laneGeometry(docId, payload, p.id, p)));
    }
    await applyNodePositions(docId, payload, payload.nodePositions ?? payload.move?.nodePositions);
  });

  // Shift-drag of a lane: the shell computed the new groups; the group of a
  // lane is stored on the lane, in its graph.
  ctx.registerHandler<Payload>("scflow/graph.lane.group", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    const locator = core.locatorOf(docId);
    await applyLaneGeometries(core.mcl, locator, payload.layout.lanes);
    const graphId = await graphOf(docId, payload);
    const names = graphId ? await nameGroupsOfGesture(core.mcl, locator, graphId, payload.layout.lanes.map((lane) => lane.groupId)) : new Map<string, string>();
    for (const lane of payload.layout.lanes) await setLaneGroup(core.mcl, locator, lane.id, lane.groupId ? names.get(lane.groupId) ?? null : null);
    if (graphId) await reindexGroupsByPosition(core.mcl, locator, graphId);
    await applyNodePositions(docId, payload, payload.layout.nodePositions);
  });

  // Node tap: the actors of the tapped nodes become the selection, so the
  // shared properties panel edits them. Empty canvas clears it.
  const selectNodes = async (payload: Payload) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const ids = withMembers(payload, payload?.nodeIds ?? (payload?.nodeId ? [payload.nodeId] : []));
    const actorsOf = () => {
      const byNode = new Map((docId ? cache.get(keyOf(payload)) ?? [] : []).map((n) => [n.id, n]));
      const picked = ids.map((id) => byNode.get(id)).filter((n): n is GraphNodeView => !!n);
      return {
        known: ids.every((id) => byNode.has(id)),
        actorIds: [...new Set(picked.flatMap((n) => n.kind === "actor" && n.actorId ? [n.actorId] : []))],
        nodeIds: picked.map((n) => n.id),
        heldIds: [...new Set(picked.flatMap((n) => n.heldItemId ? [n.heldItemId] : []))],
        itemIds: [...new Set(picked.flatMap((n) => n.itemId ? [n.itemId] : []))],
        transformationIds: [...new Set(picked.flatMap((n) => n.transformationId ? [n.transformationId] : []))],
        sourceIds: picked.flatMap((n) => n.declarationId && n.direction === "in" ? [n.declarationId] : []),
        demandIds: picked.flatMap((n) => n.declarationId && n.direction === "out" ? [n.declarationId] : []),
        // The mark of a gap stands for nothing: its held item is selected, where a source or a demand is added.
        gapHeldIds: picked.flatMap((n) => n.missing && n.boundaryHeld ? [n.boundaryHeld] : []),
      };
    };
    let mapped = actorsOf();
    // A node created moments ago may not be in the cache yet: refresh once.
    if (docId && !mapped.known) {
      await refresh(docId).catch(() => undefined);
      mapped = actorsOf();
    }
    const viewKey = docId ? graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views) : undefined;
    // One object per node: the look of the node and the item a product holds are sections of it (graphSections.ts).
    const contextOf = (schema: string) => ({ docId: docId!, schema, graphNodeIds: ids, tabId, params: { docId: docId!, viewKey } });
    // On the graph of a route, a box stands for the stops of its actor.
    const routeId = contextInfo.get(keyOf(payload))?.routeId;
    const stopIds = docId && routeId ? (await stopsOf(docId, routeId, mapped.actorIds)).map((stop) => String(stop["id"])) : [];
    const entries = docId ? [
      ...(stopIds.length ? [{ kind: STOP_SELECTION, ids: stopIds, context: { ...contextOf("scflow.route_stop"), actorIds: mapped.actorIds } }]
        : mapped.actorIds.length ? [{ kind: ACTOR_SELECTION, ids: mapped.actorIds, context: contextOf("scflow.actor") }] : []),
      ...(mapped.heldIds.length ? [{ kind: HELD_ITEM_SELECTION, ids: mapped.heldIds, context: { ...contextOf("scflow.held_item"), itemIds: mapped.itemIds } }] : []),
      ...(!mapped.heldIds.length && mapped.gapHeldIds.length ? [{ kind: HELD_ITEM_SELECTION, ids: [...new Set(mapped.gapHeldIds)], context: { docId: docId!, schema: "scflow.held_item", tabId, params: { docId: docId!, viewKey } } }] : []),
      ...(mapped.transformationIds.length ? [{ kind: TRANSFORMATION_SELECTION, ids: mapped.transformationIds, context: contextOf("scflow.transformation") }] : []),
      ...(mapped.sourceIds.length ? [{ kind: SOURCE_SELECTION, ids: mapped.sourceIds, context: contextOf("scflow.source") }] : []),
      ...(mapped.demandIds.length ? [{ kind: DEMAND_SELECTION, ids: mapped.demandIds, context: contextOf("scflow.demand") }] : []),
    ] : [];
    // A click in an empty place of a detail graph selects what the graph shows the inside of.
    if (!ids.length && selectContext(payload)) return;
    ctx.selection.set(payload as never, entries.length === 0 ? null : entries.length === 1 ? entries[0] ?? null : entries);
  };

  /** A click on the mark of other actors opens the graph of the one named, asked when they are several. */
  const openLinkedActor = async (payload: Payload, dialogs: DialogService | undefined): Promise<boolean> => {
    const ids = payload?.nodeIds ?? (payload?.nodeId ? [payload.nodeId] : []);
    const node = ids.length === 1 ? (cache.get(keyOf(payload)) ?? []).find((entry) => entry.id === ids[0]) : undefined;
    const linked = node?.linkedActors ?? node?.linkedRoutes;
    if (!linked?.length) return false;
    const toRoute = !node!.linkedActors;
    const id = linked.length === 1 ? linked[0]!.id : await dialogs?.choose({
      title: ctx.i18n.t(toRoute ? "graph.openRoute" : "graph.openActor"),
      message: linked.map((entry) => `• ${entry.name}`).join("\n"),
      choices: [...linked.map((entry) => ({ id: entry.id, label: entry.name })), { id: "cancel", label: ctx.i18n.t("delete.cancel") }],
    });
    if (id && id !== "cancel") ctx.emit("scflow/graph.open", { ...payload, ...(toRoute ? { routeId: id } : { actorId: id }) }, { origin: "ui" });
    return true;
  };
  ctx.registerHandler<Payload>("scflow/graph.select", async ({ payload, services }) => {
    if (!await openLinkedActor(payload, services?.dialogs)) await selectNodes(payload);
  });

  // Taxi bend or curve handle dragged: the geometry is saved on the graph edge (per graph), created on this first edit.
  ctx.registerHandler<Payload & { edgeId?: string; taxiTurn?: number; curveDistance?: number; route?: { taxiTurn?: number; curveDistance?: number } }>("scflow/graph.edge.route", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.edgeId) return;
    const turn = payload.route?.taxiTurn ?? payload.taxiTurn;
    const curve = payload.route?.curveDistance ?? payload.curveDistance;
    const input = {
      ...(typeof turn === "number" && Number.isFinite(turn) ? { taxi_turn: Math.min(1, Math.max(0, turn)) } : {}),
      ...(typeof curve === "number" && Number.isFinite(curve) ? { curve_distance: curve } : {}),
    };
    if (!Object.keys(input).length) return;
    const view = (edgeCache.get(keyOf(payload)) ?? []).find((e) => e.id === payload.edgeId && e.kind !== "boundary" && !e.merged);
    const graphId = view ? await graphOf(docId, payload) : null;
    if (!view || !graphId) return;
    await graphAction(docId, "graph/shape_edge", { graph: graphId, ...edgeTargetOf(view), ...input });
    if (!view.recordId || view.autoRouting) await refresh(docId);
  });

  const selectEdges = (payload: Payload & { edgeId?: string; edgeIds?: string[] }) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const asked = payload?.edgeIds ?? (payload?.edgeId ? [payload.edgeId] : []);
    const cached = docId ? edgeCache.get(keyOf(payload)) ?? [] : [];
    const holderOf = (id: string) => cached.find((e) => e.memberIds?.includes(id));
    // Flows named by their view: a group whose flows are all named stands for them.
    const ids = [...new Set(asked.map((id) => {
      if (cached.some((e) => e.id === id)) return id;
      const holder = holderOf(id);
      return holder?.kind === "flow_group" && holder.memberIds?.every((member) => asked.includes(member)) ? holder.id : id;
    }))];
    const selected = new Set(ids);
    // The link of a marker draws nothing of the model: there is nothing to select.
    const edges = cached.filter((edge) => selected.has(edge.id) && edge.kind !== "boundary");
    // A flow hidden among others in a group or a route (a flow just created there): its flow,
    // shown on the edge that draws it.
    const holders = ids.filter((id) => !edges.some((e) => e.id === id))
      .flatMap((id) => cached.filter((e) => e.memberIds?.includes(id)).map((e) => ({ holder: e, flowId: e.memberFlowIds?.[e.memberIds!.indexOf(id)] })));
    if (docId && !edges.length && holders.length) {
      const flows = [...new Set(holders.flatMap((h) => h.flowId ? [h.flowId] : []))];
      return ctx.selection.set(payload as never, { kind: EDGE_SELECTION, ids: flows, context: { docId, schema: "scflow.flow", graphEdgeIds: [...new Set(holders.map((h) => h.holder.id))] } });
    }
    if (!docId || !edges.length) return ctx.selection.set(payload as never, null);
    // Compound selection: the model entities (shared) first, then the geometry of the edges (per graph).
    const flowIds = [...new Set(edges.flatMap((edge) => edge.kind === "flow_group" ? edge.flowIds ?? [] : edge.flowId ? [edge.flowId] : []))];
    // An edge of a transformation selects the transformation, whichever line it draws.
    const transformationIds = [...new Set(edges.flatMap((edge) => edge.transformationId ? [edge.transformationId] : []))];
    // A grouped edge selects all its flows; a leg selects its route. Either stays one visual edge.
    const routeIds = [...new Set(edges.flatMap((edge) => edge.kind === "route_leg" ? edge.routeIds ?? (edge.routeId ? [edge.routeId] : []) : []))];
    const viewContext = { docId, params: { docId, viewKey: graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views) }, tabId: payload.context?.tabId ?? payload.tabId, graphEdgeIds: ids };
    const groupViews = edges.filter((e) => e.kind === "flow_group");
    const entries = [
      ...(routeIds.length ? [{ kind: ROUTE_SELECTION, ids: routeIds, context: { docId, schema: "scflow.route", graphEdgeIds: ids, fromGraph: true } }] : []),
      ...(routeIds.length ? [{ kind: ROUTE_VIEW_SELECTION, ids: routeIds, context: viewContext }] : []),
      ...(groupViews.length ? [{ kind: FLOW_GROUP_SELECTION, ids: groupViews.map((v) => v.id), context: viewContext }] : []),
      ...(flowIds.length ? [{ kind: EDGE_SELECTION, ids: flowIds, context: { docId, schema: "scflow.flow" } }] : []),
      ...(edges.some((e) => e.missingRoute) ? [{ kind: MISSING_ROUTE_SELECTION, ids: edges.filter((e) => e.missingRoute).map((e) => e.id), context: viewContext }] : []),
      ...(transformationIds.length ? [{ kind: TRANSFORMATION_SELECTION, ids: transformationIds, context: { ...viewContext, schema: "scflow.transformation" } }] : []),
      // A merged edge keeps no geometry.
      ...(edges.some((e) => !e.merged) ? [{ kind: EDGE_GEOMETRY_SELECTION, ids: edges.filter((e) => !e.merged).map((e) => e.id), context: viewContext }] : []),
    ];
    ctx.selection.set(payload as never, entries);
  };
  // Resize handles: the shell reports the release only; centre and size are stored as is.
  ctx.registerHandler<Payload & { x?: number; y?: number; width?: number; height?: number }>("scflow/graph.node.resize", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || isProduct(payload) || payload.nodeId.startsWith("mark:")) return;
    const { x, y, width, height } = payload;
    if (![x, y, width, height].every((v) => typeof v === "number" && Number.isFinite(v)) || width! <= 0 || height! <= 0) return;
    const graphId = await graphOf(docId, payload);
    if (graphId) await placeNodes(docId, graphId, [{ id: payload.nodeId, position: { x: x!, y: y! }, size: { width: width!, height: height! } }]);
  });
  ctx.registerHandler<Payload & { edgeId?: string; edgeIds?: string[] }>("scflow/graph.edge.select", ({ payload }) => selectEdges(payload));

  /**
   * Asks the name and the domain of a route type to create between two actors, and creates it; undefined when
   * cancelled or refused. `reason` says why no type fits, when one is missing.
   */
  const newRouteType = async (docId: string, actors: [string, string], reason: string | undefined, dialogs: DialogService | undefined): Promise<string | undefined> => {
    const locator = core.locatorOf(docId);
    const domains = await linkDomains(core.mcl, locator, ...actors);
    const common = FLOW_DOMAINS.filter((domain) => domains.common.includes(domain));
    const label = (domain: string) => ctx.i18n.t(`flow_domain.${domain}`);
    if (!common.length) {
      const names = await Promise.all(actors.map(async (id) => pick((await rowOf(docId, "scflow.actor", id))?.name, ctx.i18n.locale)));
      const of = [domains.source, domains.destination].map((list, index) => `${names[index]}: ${list.map(label).join(", ") || "—"}`);
      await refuse(dialogs, "noCommonDomain", of.join(" · "));
      return undefined;
    }
    if (!dialogs?.form) {
      await refuse(dialogs, reason ?? "noRouteType");
      return undefined;
    }
    const defaultName = (domain: string) => ctx.i18n.t(`routeType.default.${domain}`);
    const values = await dialogs.form({
      title: ctx.i18n.t("graph.newRouteType"),
      ...(reason ? { message: ctx.i18n.t(`graph.refused.${reason}`) } : {}),
      fields: [
        { key: "name", type: "string", label: ctx.i18n.t("graph.routeTypeName"), required: true },
        { key: "domain", type: "enum", label: ctx.i18n.t("graph.routeTypeDomain"), options: common.map(label), required: true },
      ],
      values: { name: defaultName(common[0]!), domain: label(common[0]!) },
    });
    if (!values) return undefined;
    const domain = common.find((entry) => label(entry) === values["domain"]) ?? common[0]!;
    const typed = String(values["name"] ?? "").trim();
    // The dialog cannot rename as the domain changes: a suggestion left as it was follows the chosen domain.
    const name = !typed || typed === defaultName(common[0]!) ? defaultName(domain) : typed;
    return createRouteType(core.mcl, locator, name, domain, ctx.i18n.locale);
  };

  /** A link between two actors that show no held item: a route from the first to the second. */
  const linkByRoute = async (payload: Payload, docId: string, actors: [string, string], dialogs: DialogService | undefined) => {
    const locator = core.locatorOf(docId);
    const types = await routeTypesForLink(core.mcl, locator, ...actors);
    const selected = ctx.selection.getAll(paletteScope(undefined))
      .find((e) => e.kind === "core-plugin:route_type" && e.context?.docId === docId)?.ids[0];
    const missing = selected && !types.some((type) => String(type.id) === selected) ? "selectedRouteType" : !types.length ? "noRouteType" : undefined;
    let routeTypeId: string | null | undefined;
    if (!missing) routeTypeId = selected ?? (types.length === 1 ? String(types[0]!.id) : await dialogs?.choose({
      title: ctx.i18n.t("graph.createRoute"),
      message: ctx.i18n.t("graph.createRouteHelp"),
      choices: [
        ...types.map((type) => ({ id: String(type.id), label: pick(type.name, ctx.i18n.locale) })),
        ...(dialogs.form ? [{ id: "new", label: ctx.i18n.t("graph.newRouteTypeChoice") }] : []),
        { id: "cancel", label: ctx.i18n.t("delete.cancel") },
      ],
    }));
    if (missing || routeTypeId === "new") routeTypeId = await newRouteType(docId, actors, missing, dialogs);
    if (!routeTypeId || routeTypeId === "cancel") return;
    const routeId = await createRouteThroughActors(core.mcl, locator, routeTypeId, actors, ctx.i18n.locale);
    await refresh(docId);
    const tabId = payload.context?.tabId ?? payload.tabId;
    const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
    ctx.selection.set(payload as never, [
      { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route", fromGraph: true } },
      { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { docId, params: { docId, viewKey }, tabId } },
    ]);
  };

  ctx.registerHandler<Payload & { source?: string; target?: string }>("scflow/graph.edge.create", async ({ payload, services }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.source || !payload.target || boxOf(payload, payload.source) || boxOf(payload, payload.target)) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    const link = (await productItemsOf(core.mcl, locator, graphId)).length || await graphRouteOf(core.mcl, locator, graphId)
      ? undefined : routeLinkOf(await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale), payload.source, payload.target);
    if (link) return linkByRoute(payload, docId, link, services?.dialogs);
    const edgeIds = await createEdge(core.mcl, locator, graphId, payload.source, payload.target, paletteFlowType(docId));
    if (!edgeIds.length) return;
    await refresh(docId);
    selectEdges({ ...payload, edgeIds });
  });

  // Notes panel writes (show, hide, align) change what the graph projects without a graph write of its own.
  ctx.registerHandler<Payload>("scflow/graph.refresh", async ({ payload }) => {
    const docId = docOf(payload);
    if (docId) await refresh(docId);
  });

  ctx.registerHandler<Payload & { annotationId?: string; offset?: { x: number; y: number } }>("scflow/graph.annotation.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.annotationId || !payload.offset) return;
    const annotation = (annotationCache.get(keyOf(payload)) ?? []).find((a) => a.id === payload.annotationId);
    const graphId = annotation ? await graphOf(docId, payload) : null;
    if (annotation && graphId) await graphAction(docId, "graph/place_note_annotation", { graph: graphId, note: annotation.noteId, x: payload.offset.x, y: payload.offset.y });
  });

  // Text edited in place on the graph (double-click or F2): stored in the model.
  registerGraphTextEdit(ctx, core, {
    docOf,
    nodes: (source) => cache.get(keyOf(source)) ?? [],
    lanes: (source) => laneCache.get(keyOf(source)) ?? [],
    annotations: (source) => annotationCache.get(keyOf(source)) ?? [],
  });

  // Deleting from the model is confirmed with what goes with it; removing from a graph changes no model.
  const confirmDelete = async (dialogs: DialogService | undefined, docId: string, targets: DeleteTarget[]): Promise<boolean> => {
    if (!dialogs) return false;
    const t = (key: string) => ctx.i18n.t(key);
    const impact = await inspectDelete(core.mcl, core.locatorOf(docId), targets);
    const lines = impactLines(impact).map((l) => `${l.count} ${t(l.key)}`);
    const message = [
      `${t("delete.targets")} ${impact.targets.map((x) => x.label).join(", ")}`,
      ...(lines.length ? [t("delete.alsoDeleted"), ...lines.map((l) => `• ${l}`)] : []),
    ].join("\n");
    const choice = await dialogs.choose({ title: t("delete.title"), message, choices: [{ id: "model", label: t("delete.confirm"), variant: "destructive" }, { id: "cancel", label: t("delete.cancel") }] });
    return choice === "model";
  };
  /** The stops of a route at the actors given, in their order. */
  const stopsOf = async (docId: string, routeId: string, actorIds: string[]) =>
    ((await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "scflow.route_stop" })).after as Record<string, unknown>[])
      .filter((stop) => refId(stop["route"]) === routeId && actorIds.includes(refId(stop["actor"]) ?? ""))
      .sort((a, b) => Number(a["sequence"]) - Number(b["sequence"]));
  /** Takes stops off their route, after confirmation; the actors stay in the model. */
  const removeStops = async (dialogs: DialogService | undefined, docId: string, stopIds: string[]): Promise<boolean> => {
    if (!dialogs || !stopIds.length) return false;
    const t = (key: string) => ctx.i18n.t(key);
    const choice = await dialogs.choose({ title: t("routeStop.removeTitle"), message: t("routeStop.removeMessage").replace("{count}", String(stopIds.length)), choices: [{ id: "model", label: t("routeStop.removeConfirm"), variant: "destructive" }, { id: "cancel", label: t("delete.cancel") }] });
    if (choice !== "model") return false;
    for (const id of stopIds) await executeModelAction(core.mcl, core.locatorOf(docId), "scflow/remove_route_stop", { id });
    return true;
  };
  /** Takes nodes and lanes off a graph of the network; the model keeps their entities. */
  const removeFromGraph = async (docId: string, source: Payload, nodeIds: string[], laneIds: string[]) => {
    const scopes = (laneCache.get(keyOf(source)) ?? []).flatMap((lane) => (laneIds.includes(lane.id) && lane.scopeId ? [lane.scopeId] : []));
    const hidden: ContentEntities = { ...contentOfNodes(cache.get(keyOf(source)) ?? [], nodeIds), ...(scopes.length ? { scopes } : {}) };
    const graphId = await graphOf(docId, source);
    if (!graphId || !Object.keys(hidden).length) return;
    await graphAction(docId, "graph/hide", { graph: graphId, ...hidden });
    ctx.selection.set(source as never, null);
  };
  ctx.registerHandler<Payload>("scflow/graph.removeSelection", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || core.isReadOnly(docId) || kindOf(payload) !== "network") return;
    const { nodeIds, laneIds } = removableOf(payload);
    await removeFromGraph(docId, payload, nodeIds, laneIds);
  });

  /** Removes sources and demands: one of a held item at a time, so no confirmation; undo restores it. */
  const removeDeclarations = async (docId: string, sources: readonly string[], demands: readonly string[]): Promise<void> => {
    if (core.isReadOnly(docId)) return;
    for (const id of sources) await core.runModelAction(docId, "scflow/remove_source", { id });
    for (const id of demands) await core.runModelAction(docId, "scflow/remove_demand", { id });
    ctx.selection.prune(SOURCE_SELECTION, [...sources]);
    ctx.selection.prune(DEMAND_SELECTION, [...demands]);
    await refresh(docId);
  };

  ctx.registerHandler<Payload & { edgeIds?: string[]; laneIds?: string[] }>("scflow/graph.remove", async ({ payload, services }) => {
    const docId = docOf(payload);
    if (!docId || productLayouts.get(keyOf(payload)) === "bom") return;
    const nodeIds = withMembers(payload, payload?.nodeIds ?? []);
    const edgeIds = payload?.edgeIds ?? [];
    // Edges or nodes drawn moments ago may not be in the cache yet: refresh once.
    const known = new Set([...(edgeCache.get(keyOf(payload)) ?? []).map((e) => e.id), ...(cache.get(keyOf(payload)) ?? []).map((n) => n.id)]);
    if ([...nodeIds, ...edgeIds].some((id) => !known.has(id))) await refresh(docId).catch(() => undefined);
    // Lanes: explicit ids, or the scope selected by a lane header click.
    const lanes = laneCache.get(keyOf(payload)) ?? [];
    let laneIds = payload?.laneIds ?? [];
    if (!laneIds.length && !nodeIds.length && !edgeIds.length) {
      const scopeIds = new Set(ctx.selection.currentAll.get().filter((e) => e.kind === SCOPE_SELECTION && e.context?.docId === docId).flatMap((e) => e.ids));
      laneIds = lanes.filter((l) => l.scopeId && scopeIds.has(l.scopeId)).map((l) => l.id);
    }
    if (!nodeIds.length && !edgeIds.length && !laneIds.length) return;
    // A mark of a source or of a demand: the key removes it from the model.
    const marked = (cache.get(keyOf(payload)) ?? []).filter((node) => nodeIds.includes(node.id) && node.declarationId);
    if (marked.length) {
      const of = (direction: "in" | "out") => marked.filter((node) => node.direction === direction).map((node) => node.declarationId!);
      return removeDeclarations(docId, of("in"), of("out"));
    }
    // The key removes from the graph of the network; the other graphs only delete from the model. An edge of a
    // transformation has no node to remove: deleting it removes its line, on every graph.
    const lineEdges = (edgeCache.get(keyOf(payload)) ?? []).filter((edge) => edgeIds.includes(edge.id) && edge.kind === "transformation_line");
    if (kindOf(payload) === "network" && (nodeIds.length || laneIds.length || !lineEdges.length)) return removeFromGraph(docId, payload, nodeIds, laneIds);
    // On the graph of a route, the box of an actor is taken off the route and the actor stays.
    const routeId = contextInfo.get(keyOf(payload))?.routeId;
    const nodes = cache.get(keyOf(payload)) ?? [];
    const boxes = routeId ? nodes.filter((node) => nodeIds.includes(node.id) && node.kind === "actor" && node.actorId) : [];
    if (boxes.length) {
      const stops = await stopsOf(docId, routeId!, boxes.map((node) => node.actorId!));
      if (!await removeStops(services.dialogs, docId, stops.map((stop) => String(stop["id"])))) return;
      const gone = new Set(boxes.map((node) => node.id));
      const graph = await graphOf(docId, payload);
      if (graph) await removeNodes(core.mcl, core.locatorOf(docId), graph, nodes.filter((node) => gone.has(node.id) || gone.has(node.parentId ?? "")).map((node) => node.id)).catch(() => undefined);
      ctx.selection.set(payload as never, null);
      await refresh(docId);
    }
    const rest = nodeIds.filter((id) => !boxes.some((node) => node.id === id || node.id === nodes.find((n) => n.id === id)?.parentId));
    const targets = targetsFromGraph(cache.get(keyOf(payload)) ?? [], edgeCache.get(keyOf(payload)) ?? [], rest, edgeIds);
    if (!targets.length || !await confirmDelete(services.dialogs, docId, targets)) return;
    const graphId = await graphOf(docId, payload);
    await deleteTargets(core.mcl, core.locatorOf(docId), targets);
    // The records left by the deleted entities go with them.
    if (graphId) await removeNodes(core.mcl, core.locatorOf(docId), graphId, nodeIds).catch(() => undefined);
    ctx.selection.set(payload as never, null);
  });

  ctx.registerHandler<Payload>("scflow/delete", async ({ services }) => {
    const entries = ctx.selection.currentAll.get();
    const docId = entries.map((e) => e.context?.docId).find((d): d is string => typeof d === "string");
    if (!docId) return;
    const idsOfKind = (kind: string) => entries.filter((e) => e.kind === kind).flatMap((e) => e.ids);
    const [sources, demands] = [idsOfKind(SOURCE_SELECTION), idsOfKind(DEMAND_SELECTION)];
    if (sources.length || demands.length) return removeDeclarations(docId, sources, demands);
    const stopIds = entries.filter((e) => e.kind === STOP_SELECTION).flatMap((e) => e.ids);
    if (stopIds.length) {
      if (await removeStops(services.dialogs, docId, stopIds)) ctx.selection.prune(STOP_SELECTION, stopIds);
      return;
    }
    // A transformation selected by its edges: the lines of those edges go, not the whole transformation.
    const picked = new Set(entries.filter((e) => e.kind === TRANSFORMATION_SELECTION).flatMap((e) => (Array.isArray(e.context?.graphEdgeIds) ? e.context.graphEdgeIds as string[] : [])));
    const lineTargets = [...edgeCache.values()].flat().filter((edge) => picked.has(edge.id) && edge.kind === "transformation_line");
    const targets = [
      ...targetsFromSelection(entries.filter((e) => !(lineTargets.length && e.kind === TRANSFORMATION_SELECTION))),
      ...targetsFromGraph([], lineTargets, [], lineTargets.map((edge) => edge.id)),
    ];
    if (!targets.length) return;
    if (!await confirmDelete(services.dialogs, docId, targets)) return;
    await deleteTargets(core.mcl, core.locatorOf(docId), targets);
    for (const e of entries) ctx.selection.prune(e.kind, e.ids);
  });

  // Palette trash button: deletes what is selected in that palette (types, scopes, tag styles, actors, items).
  ctx.registerHandler<Payload & { scope?: string }>("scflow/palette.delete", async ({ payload, services }) => {
    const scope = payload?.scope ?? "panel:scflow.type_palette";
    const entries = ctx.selection.getAll(scope);
    const docId = entries.map((e) => e.context?.docId).find((d): d is string => typeof d === "string" && core.isOpen(d));
    if (!docId) return;
    const locator = core.locatorOf(docId);
    const tagEntries = entries.filter((e) => e.kind === "core-plugin:tag_node_style" || e.kind === "core-plugin:tag_edge_style");
    const targets = targetsFromSelection(entries);
    if (!targets.length && !tagEntries.some((e) => e.ids.length)) return;
    if (targets.length) {
      if (!await confirmDelete(services.dialogs, docId, targets)) return;
    } else {
      const t = (key: string) => ctx.i18n.t(key);
      const choice = await services.dialogs?.choose({ title: t("delete.title"), message: t("delete.tagStyleMessage"), choices: [{ id: "model", label: t("delete.confirm"), variant: "destructive" }, { id: "cancel", label: t("delete.cancel") }] });
      if (choice !== "model") return;
    }
    if (targets.length) await deleteTargets(core.mcl, locator, targets);
    for (const e of tagEntries) await deleteTagStyles(core.mcl, locator, e.kind.slice("core-plugin:".length) as "tag_node_style" | "tag_edge_style", e.ids);
    for (const e of entries) ctx.selection.prune(e.kind, e.ids);
    ctx.selection.set(scope, null);
    await refresh(docId).catch(() => undefined);
  });
  // The settings of the graph of a view, in the shared properties panel.
  ctx.registerHandler<Payload>("scflow/graph.settings", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const graphId = await graphOf(docId, payload, true);
    if (!graphId) return;
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    ctx.selection.set(payload as never, { kind: GRAPH_SELECTION, ids: [graphId], context: { docId, schema: "graph.flow_graph" } });
  });

  offSections = registerGraphSections(ctx, { ...core, selectedRows: itemRows }, {
    subscribe,
    nodesOf,
    transformationsOf: (context: unknown, ids: readonly string[]) => {
      const forms = transformationForms.get(keyOf(context));
      return ids.flatMap((id) => (forms?.has(id) ? [{ id, as_node: forms.get(id)! }] : []));
    },
    setTransformationNodes,
  });
  return () => { offSections(); offLayout(); offViews(); detailGraphs.dispose(); disposeContextBadge(); disposeProductView(); groups.dispose(); declarations.dispose(); };
}
