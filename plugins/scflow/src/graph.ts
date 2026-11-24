/**
 * Graph view of a SCFLOW model: bindings (nodes from MCL, cached because the
 * shell reads bindings synchronously) and handlers (drop of actors from the
 * actor table, move, remove). Model logic lives in scflow-graph-core.
 */
import type { DialogService, DocumentsApi, GraphViewSnapshot, IconComponent, PluginContext, TransferDropPayload } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { projectAnnotations, moveAnnotation, resizeNode, type EntityPaletteSectionView, type GraphAnnotationView, filterPaletteByDomains, projectScopePalette, scopeOfLane, createTypeFromPalette, createTagStyleFromPalette, deleteTagStyles, projectTagStylePalette, projectEntityPaletteSections, setEdgeTaxiTurn, setEdgeCurveDistance, materializeEdge, materializeVisualEdge, visualEdgeOf, edgeRecordId, addRouteStops, createRouteThroughActors, createRouteFromGroup, createFlowOnEdge, addItemsToActor, addTransformationsFromTypes, adoptActors, createChildActorsFromTypes, projectActorTypePalette, projectTypePalette, reparentNode, resolveContainer, addScopeLanes, applyLaneGeometries, createActorsFromTypes, createEdge, ensureGraph, findGraph, graphDirection, laneOrientationOf, toggleGraphDirection, moveNode, setNodeCollapsed, placeActors, projectEdges, projectLanes, projectLegend, type GraphLegendSectionView, projectNodes, removeNodes, removeEdges, removeLanes, targetsFromGraph, targetsFromSelection, impactLines, inspectDelete, deleteTargets, type DeleteTarget, setLaneGroup, nameGroupsOfGesture, reindexGroupsByPosition, type FlowDirection, type GraphEdgeView, type GraphLaneView, type LaneGeometry, type PaletteNodeView, type GraphNodeView } from "scflow-graph-core";
import { defaultOrientation } from "./settings";
import { registerGraphTextEdit } from "./textEdit";
import { registerEdgeGroups, FLOW_GROUP_SELECTION, ROUTE_VIEW_SELECTION, ROUTE_SELECTION } from "./edgeGroups";
import { activeGraphViewKey, graphViewKey, registerGraphViews, registerDetailGraphs } from "./graphViews";
import { graphContext, graphPaletteContext, refId } from "scflow-graph-core";

export const EDGE_SELECTION = "core-plugin:flow";
export const GRAPH_EDGE_SELECTION = "core-plugin:graph_edge";
export const ACTOR_SELECTION = "core-plugin:actor";

export const ACTOR_KIND = "scflow/actor";
export const ACTOR_TYPE_KIND = "scflow/actor_type";
export const SCOPE_KIND = "scflow/scope";
export const ITEM_KIND = "scflow/item";
export const ITEM_TYPE_KIND = "scflow/item_type";
export const TRANSFORMATION_TYPE_KIND = "scflow/transformation_type";
export const MODE_KIND = "scflow/mode";
export const ROUTE_KIND = "scflow/route";
/** Merged type palette: one kind, the node id carries the schema (`actor_type/<id>`). */
export const TYPE_KIND = "scflow/type";
export const ITEM_AT_ACTOR_SELECTION = "core-plugin:item_at_actor";
export const ITEM_SELECTION = "core-plugin:item";
export const TRANSFORMATION_SELECTION = "core-plugin:transformation";
export const CONVERSION_SELECTION = "core-plugin:conversion";
export const TYPE_SELECTIONS = new Set(["core-plugin:actor_type", "core-plugin:item_type", "core-plugin:transformation_type", "core-plugin:mode", "core-plugin:route", "core-plugin:scope", "core-plugin:tag_node_style", "core-plugin:tag_edge_style"]);
export const SCOPE_SELECTION = "core-plugin:scope";
export const FLOW_DOMAINS = ["physical", "information", "financial", "service"] as const;
export const TRANSFORMATION_LINE_SELECTION = "core-plugin:transformation_line";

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
  const detailGraphs = registerDetailGraphs(ctx);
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
  const contextInfo = new Map<string, { actorId: string; label: string } | undefined>();
  // Detail tabs are named after their actor once, unless the user renamed them.
  const titledViews = new Set<string>();
  const titleDetailView = (docId: string, viewKey: string, label: string | undefined) => {
    const id = JSON.stringify([docId, viewKey]);
    if (!label || titledViews.has(id)) return;
    const view = docs?.model.get().documents?.find((doc) => doc.id === docId)?.views?.find((v) => v.key === viewKey);
    titledViews.add(id);
    if (!view || view.title) return;
    // Deferred: refresh may run while a shell transaction is being published.
    setTimeout(() => ctx.emit("documents/view.rename", { docId, key: viewKey, title: ctx.i18n.t("graph.detailTitle").replace("{name}", label) }, { origin: "ui" }), 0);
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
  const laneCache = new Map<string, GraphLaneView[]>();
  const annotationCache = new Map<string, GraphAnnotationView[]>();
  const actorTypePalette = new Map<string, PaletteNodeView[]>();
  const itemTypePalette = new Map<string, PaletteNodeView[]>();
  const transformationTypePalette = new Map<string, PaletteNodeView[]>();
  const modePalette = new Map<string, PaletteNodeView[]>();
  const scopePalette = new Map<string, PaletteNodeView[]>();
  const tagNodeStylePalette = new Map<string, PaletteNodeView[]>();
  const tagEdgeStylePalette = new Map<string, PaletteNodeView[]>();
  // Entities palette: one section per type, item types first then actor types.
  const entitySections = new Map<string, EntityPaletteSectionView[]>();
  const paletteContexts = new Map<string, Awaited<ReturnType<typeof graphPaletteContext>>>();
  // Checked palette domain filters (session only, all checked by default).
  let paletteDomains: string[] = [...FLOW_DOMAINS];
  const directions = new Map<string, FlowDirection>();
  // Notified after a refresh, so auto-layout notices orientation or edge depth edits.
  const layoutListeners = new Set<() => void>();
  const fitRequests = new Map<string, number>();
  const listeners = new Set<() => void>();
  const loading = new Set<string>();
  // Language each document was projected in: labels follow the current locale.
  const projectedLocale = new Map<string, string>();
  const legendCache = new Map<string, GraphLegendSectionView[]>();
  const refresh = async (docId: string) => {
    if (!core.isOpen(docId)) {
      clearStalePaletteSelections();
      cache.delete(docId);
      edgeCache.delete(docId);
      legendCache.delete(docId);
      laneCache.delete(docId);
      annotationCache.delete(docId);
      actorTypePalette.delete(docId);
      itemTypePalette.delete(docId);
      transformationTypePalette.delete(docId);
      modePalette.delete(docId);
      scopePalette.delete(docId);
      tagNodeStylePalette.delete(docId);
      tagEdgeStylePalette.delete(docId);
      entitySections.delete(docId);
      directions.delete(docId);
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
      cache.set(key, graphId ? await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale) : []);
      edgeCache.set(key, graphId ? await projectEdges(core.mcl, locator, graphId, ctx.i18n.locale) : []);
      legendCache.set(key, await projectLegend(core.mcl, locator, cache.get(key) ?? [], (edgeCache.get(key) ?? []).filter((e) => !e.hidden), ctx.i18n.locale, ctx.i18n.t("legend.flows"), ctx.i18n.t("legend.conversions"), ctx.i18n.t("legend.transformationLines")));
      laneCache.set(key, graphId ? await projectLanes(core.mcl, locator, graphId, ctx.i18n.locale) : []);
      annotationCache.set(key, graphId ? await projectAnnotations(core.mcl, locator, graphId, ctx.i18n.locale) : []);
      paletteContexts.set(key, graphId ? await graphPaletteContext(core.mcl, locator, graphId) : undefined);
    }
    for (const [schema, source] of [
      ["actor_type", actorTypePalette], ["item_type", itemTypePalette], ["transformation_type", transformationTypePalette], ["mode", modePalette], ["scope", scopePalette],
      ["tag_node_style", tagNodeStylePalette], ["tag_edge_style", tagEdgeStylePalette],
    ] as const) {
      const previous = source.get(docId) ?? [];
      const next = schema === "actor_type"
        ? await projectActorTypePalette(core.mcl, locator, ctx.i18n.locale)
        : schema === "scope"
          ? await projectScopePalette(core.mcl, locator, ctx.i18n.locale)
          : schema === "tag_node_style" || schema === "tag_edge_style"
            ? await projectTagStylePalette(core.mcl, locator, schema, ctx.i18n.locale)
          : await projectTypePalette(core.mcl, locator, schema, ctx.i18n.locale);
      const ids = new Set(next.map((node) => node.id));
      const removed = previous.filter((node) => !ids.has(node.id)).map((node) => node.id);
      source.set(docId, next);
      if (removed.length) ctx.selection.prune(`core-plugin:${schema}`, removed);
    }
    entitySections.set(docId, await projectEntityPaletteSections(core.mcl, locator, ctx.i18n.locale));
    const actorLabels = new Map((entitySections.get(docId) ?? []).filter((section) => section.schema === "actor").flatMap((section) => section.items.map((item) => [item.id, item.label] as const)));
    for (const [key, view] of graphContexts) {
      if (view.docId !== docId) continue;
      const graphId = await findGraph(core.mcl, locator, view.viewKey);
      const actorId = graphId ? (await graphContext(core.mcl, locator, graphId)).actorId : undefined;
      contextInfo.set(key, actorId ? { actorId, label: actorLabels.get(actorId) || ctx.i18n.t("typePalette.unnamed") } : undefined);
      if (actorId && view.viewKey) titleDetailView(docId, view.viewKey, actorLabels.get(actorId));
    }
    listeners.forEach((l) => l());
    // Direction and edge depths are now fresh: let flow-layout re-check its signature.
    layoutListeners.forEach((l) => l());
  };
  ctx.selection.subscribe(() => listeners.forEach((l) => l()));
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
  };

  const toItem = (n: PaletteNodeView) => ({
    id: n.id,
    label: n.label || ctx.i18n.t("typePalette.unnamed"),
    color: n.style.color,
    shape: n.style.shape,
    icon: n.style.icon ? { name: n.style.icon, variant: n.style.iconVariant } : undefined,
  });
  const paletteOf = (source: Map<string, PaletteNodeView[]>, _schema: string, context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    if (!docId) return [];
    nodesOf(context);
    const mask = paletteContexts.get(keyOf(context));
    const nodes = source.get(docId) ?? [];
    return filterPaletteByDomains(_schema === "scope" && mask ? nodes.filter((node) => mask.scopes.has(node.id)) : nodes, paletteDomains).map(toItem);
  };
  const entitiesOf = (docId: string, context: unknown) => {
    const mask = paletteContexts.get(keyOf(context));
    const sections = entitySections.get(docId) ?? [];
    if (!mask) return sections;
    return sections.map((section) => section.schema === "route" ? section : ({ ...section, items: section.items.filter((item) => (section.schema === "actor" ? mask.actors : mask.items).has(item.id)) })).filter((section) => section.items.length);
  };

  const EMPTY_SECTIONS: unknown[] = [];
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

  ctx.ui.define({
    icons,
    tables: groups.tables,
    states: {
      ...(groups.states as unknown as Record<string, never>),
      laneOrientationState: {
        subscribe,
        get: (context: unknown) => ({ icon: (docOf(context as Record<string, unknown>) ? laneOrientations.get(keyOf(context)) : undefined) === "horizontal" ? icons.lanesHorizontal : icons.lanesVertical }),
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
      modePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(modePalette, "mode", context) },
      scopePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(scopePalette, "scope", context) },
      tagNodeStylePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(tagNodeStylePalette, "tag_node_style", context) },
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
            items: filterPaletteByDomains(section.items, paletteDomains).map(toItem),
            transfer: { export: { kind: section.schema === "item" ? ITEM_KIND : section.schema === "route" ? ROUTE_KIND : ACTOR_KIND } },
            selectEvent: "scflow/palette.select",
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
          return filterPaletteByDomains(entitiesOf(docId, context).filter((s) => s.schema === "actor").flatMap((s) => s.items), paletteDomains).map(toItem);
        },
      },
      itemPaletteNodes: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return filterPaletteByDomains(entitiesOf(docId, context).filter((s) => s.schema === "item").flatMap((s) => s.items), paletteDomains).map(toItem);
        },
      },
      tagEdgeStylePaletteNodes: { subscribe, get: (context: unknown) => paletteOf(tagEdgeStylePalette, "tag_edge_style", context) },
      paletteDomainOptions: {
        subscribe,
        get: () => FLOW_DOMAINS.map((id) => ({ id, label: ctx.i18n.t(`flow_domain.${id}`) })),
      },
      paletteDomainFilter: { subscribe, get: () => paletteDomains },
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
      graphSelectedIds: {
        subscribe,
        get: (context: unknown) => {
          // Compound selections (item + item_at_actor, flow + graph_edge): highlight from every entry.
          const out = new Set<string>();
          const all = ctx.selection.getAll(context as never);
          // Edges tapped in the graph: highlight exactly those views, never every
          // edge of their flow, so a single tapped edge keeps its bend/curve handle
          // (the graph shows handles only on a single selected edge).
          const tapped = all.flatMap((s) => Array.isArray(s.context?.graphEdgeIds) ? s.context.graphEdgeIds as string[] : []);
          tapped.forEach((id) => out.add(id));
          for (const selection of all) {
            if (selection.kind === GRAPH_EDGE_SELECTION) { if (!tapped.length) selection.ids.forEach((id) => out.add(id)); continue; }
            if (selection.kind === EDGE_SELECTION) {
              if (tapped.length) continue;
              const docId = docOf(context as Record<string, unknown>);
              const flows = new Set(selection.ids);
              for (const edge of docId ? edgeCache.get(keyOf(context)) ?? [] : []) {
                if (edge.hidden) continue;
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
              for (const edge of docId ? edgeCache.get(keyOf(context)) ?? [] : []) if (!edge.hidden && edge.kind === "route_leg" && routes.has(edge.routeId ?? "")) out.add(edge.id);
              continue;
            }
            const ids = new Set(selection.ids);
            const graphNodeIds = selection.context?.graphNodeIds;
            const pickedNodes = Array.isArray(graphNodeIds) ? new Set(graphNodeIds) : undefined;
            for (const n of nodesOf(context)) {
              if (pickedNodes && !pickedNodes.has(n.id)) continue;
              if (selection.kind === ITEM_AT_ACTOR_SELECTION && n.itemAtActorId && ids.has(n.itemAtActorId)) out.add(n.id);
              if (selection.kind === TRANSFORMATION_SELECTION && n.transformationId && ids.has(n.transformationId)) out.add(n.id);
              if (selection.kind === ACTOR_SELECTION && n.actorId && ids.has(n.actorId)) out.add(n.id);
            }
          }
          return [...out];
        },
      },
    },
    graphNodes: {
      graphNodes: {
        subscribe,
        get: (context: unknown) =>
          nodesOf(context).map((n) => ({
            id: n.id,
            label: n.label,
            kind: n.kind,
            color: n.style.color,
            shape: n.style.shape,
            icon: n.style.icon ? { name: n.style.icon, variant: n.style.iconVariant } : undefined,
            labelPosition: n.style.labelPosition,
            position: { x: n.x, y: n.y },
            width: n.width,
            height: n.height,
            laneId: n.laneId,
            parentId: n.parentId ?? null,
            collapsible: n.collapsible,
            collapsed: n.collapsed,
            hiddenCount: n.hiddenCount,
            payload: { actorId: n.actorId, itemAtActorId: n.itemAtActorId, transformationId: n.transformationId },
          })),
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
            title: l.title,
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
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          const all = edgeCache.get(keyOf(context)) ?? [];
          // The expand button: on each group, on the first leg of a route, and on the
          // first drawn flow of an expanded group or route (to collapse it again).
          const buttons = new Map<string, { count: number; expanded: boolean }>();
          const seen = new Set<string>();
          for (const e of all) {
            const owner = e.kind === "flow_group" && !e.hidden ? e.id
              : e.kind === "route_leg" && !e.hidden && e.memberIds?.length ? `route:${e.routeId}`
              : e.kind === "flow" && e.groupId ? e.groupId
              : e.kind === "flow" && e.routeId && all.some((l) => l.kind === "route_leg" && l.routeId === e.routeId && l.expanded) ? `route:${e.routeId}`
              : undefined;
            if (!owner || seen.has(owner)) continue;
            seen.add(owner);
            const expanded = e.kind === "flow";
            buttons.set(e.id, { count: expanded ? 0 : (e.kind === "flow_group" ? e.flowIds?.length : e.memberIds?.length) ?? 0, expanded });
          }
          return all.filter((e) => !e.hidden).map((e) => ({
            ...(buttons.has(e.id) ? { expandable: true, expanded: buttons.get(e.id)!.expanded, badge: buttons.get(e.id)!.expanded ? undefined : buttons.get(e.id)!.count } : {}),
            ...(e.kind === "route_leg" ? { chainId: `route:${e.routeId}` } : {}),
            arrows: e.bidirectional ? "both" : "forward",
            id: e.id,
            source: e.source,
            target: e.target,
            kind: e.kind,
            label: e.label || undefined,
            routing: e.routing,
            color: e.color,
            lineStyle: e.lineStyle,
            bidirectional: e.bidirectional,
            taxiTurn: e.taxiTurn,
            curveDistance: e.curveDistance,
            payload: { flowId: e.flowId, flowIds: e.flowIds, routeId: e.routeId, transformationLineId: e.transformationLineId, transformationId: e.transformationId },
          }));
        },
      },
    },
  } as never);

  const offLayout = ctx.graphs.provide("flow-layout", "scflow:graph", {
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
  ctx.registerHandler<Payload>("scflow/graph.openDetail", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !docs) return;
    const actorId = ctx.selection.getAll(payload as never).find((entry) => entry.kind === ACTOR_SELECTION)?.ids[0];
    if (!actorId) return;
    const locator = core.locatorOf(docId);
    const graphs = (await core.mcl.runCommand(locator, { kind: "query", schema: "graph.flow_graph" })).after as Record<string, unknown>[];
    const views = docs.model.get().documents.find((doc) => doc.id === docId)?.views ?? [];
    const existing = views.find((view) => graphs.some((graph) => graph.view_key === view.key && refId(graph.context_actor) === actorId));
    detailGraphs.open(docId, actorId, payload.context?.tabId ?? payload.tabId, existing?.key);
  });

  const badgeMemo = new Map<string, { label: string; scoped: boolean }>();
  const disposeContextBadge = ctx.place({
    id: "graphContextBadge",
    toolbar: "view:scflow:graph",
    group: "context",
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

  // Context badge: selects the context actor so its properties show.
  ctx.registerHandler<Payload>("scflow/graph.contextInfo", ({ payload }) => {
    const docId = docOf(payload);
    const info = contextInfo.get(keyOf(payload));
    if (!docId || !info) return;
    ctx.selection.set(payload as never, { kind: ACTOR_SELECTION, ids: [info.actorId], context: { docId, schema: "scflow.actor" } });
  });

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
    await refresh(docId);
  });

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
    if (!docId || !payload?.nodePositions?.length) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    const ids = new Set((await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale)).map((node) => node.id));
    for (const node of payload.nodePositions) {
      if (ids.has(node.id)) await moveNode(core.mcl, locator, node.id, node.position);
    }
    fitRequests.set(keyOf(payload), (fitRequests.get(keyOf(payload)) ?? 0) + 1);
    await refresh(docId);
  });

  /**
   * A mode dropped on an actor creates a route with a first stop there, or
   * a round trip through the selected actors (in the order they were picked)
   * when the actor is one of them. A route dropped on an actor gets a stop there.
   */
  const dropRoutes = async (payload: Payload & TransferDropPayload, docId: string, modeIds: string[], routeIds: string[]) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const nodeOf = () => (cache.get(keyOf(payload)) ?? []).find((n) => n.id === payload.targetNodeId);
    // A node placed moments ago may not be in the cache yet: refresh once.
    if (payload.targetNodeId && !nodeOf()) await refresh(docId).catch(() => undefined);
    const node = nodeOf();
    const actorId = node?.kind === "actor" ? node.actorId : node?.ownerActorId;
    if (!actorId) return;
    const locator = core.locatorOf(docId);
    const picked = ctx.selection.getAll(payload as never)
      .filter((e) => e.kind === ACTOR_SELECTION && e.context?.docId === docId).flatMap((e) => e.ids);
    const stops = picked.length > 1 && picked.includes(actorId) ? picked : [actorId];
    let routeId = routeIds[0];
    if (modeIds[0]) routeId = await createRouteThroughActors(core.mcl, locator, modeIds[0], stops, ctx.i18n.locale);
    else if (routeId) await addRouteStops(core.mcl, locator, routeId, [actorId]);
    if (!routeId) return;
    await refresh(docId);
    const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
    ctx.selection.set(payload as never, [
      { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route" } },
      { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { docId, params: { docId, viewKey }, tabId } },
    ]);
  };

  /**
   * Drops on an edge: each item makes a flow carrying it between the ends of
   * the edge (on the route of a leg); a mode turns a grouped edge into a route.
   */
  const dropOnEdge = async (payload: Payload & TransferDropPayload, docId: string, itemIds: string[], modeIds: string[]) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const locator = core.locatorOf(docId);
    const key = keyOf(payload);
    const edgeOf = () => (edgeCache.get(key) ?? []).find((e) => e.id === payload.targetEdgeId);
    if (!edgeOf()) await refresh(docId).catch(() => undefined);
    const edge = edgeOf();
    const graphId = await graphOf(docId, payload);
    if (!edge || !graphId) return;
    const target = edge.kind === "flow" && (edge.groupId || edge.routeId) ? visualEdgeOf(edgeCache.get(key) ?? [], edge.id) ?? edge : edge;
    if (modeIds[0] && target.kind === "flow_group") {
      const routeId = await createRouteFromGroup(core.mcl, locator, target.flowIds ?? [], modeIds[0], ctx.i18n.locale);
      await refresh(docId);
      const viewKey = graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views);
      ctx.selection.set(payload as never, [
        { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route" } },
        { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { docId, params: { docId, viewKey }, tabId } },
      ]);
      return;
    }
    const created: string[] = [];
    const nodes = cache.get(key) ?? [];
    for (const itemId of itemIds) {
      const edgeId = await createFlowOnEdge(core.mcl, locator, graphId, edge.kind === "flow" ? edge : target, itemId, nodes);
      if (edgeId) created.push(edgeId);
    }
    if (!created.length) return;
    await refresh(docId);
    selectEdges({ ...payload, edgeIds: created });
  };

  ctx.registerHandler<Payload & TransferDropPayload>("scflow/graph.drop", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.items?.length) return;
    const sameDoc = payload.items.filter((i) => {
      const from = i.source.params?.["docId"];
      return typeof from !== "string" || from === docId;
    });
    const actorIds = sameDoc.filter((i) => i.kind === ACTOR_KIND).map((i) => i.id);
    const typeIds = sameDoc.filter((i) => i.kind === ACTOR_TYPE_KIND).map((i) => i.id);
    const scopeIds = sameDoc.filter((i) => i.kind === SCOPE_KIND).map((i) => i.id);
    const itemIds = sameDoc.filter((i) => i.kind === ITEM_KIND).map((i) => i.id);
    const itemTypeIds = sameDoc.filter((i) => i.kind === ITEM_TYPE_KIND).map((i) => i.id);
    const transformationTypeIds = sameDoc.filter((i) => i.kind === TRANSFORMATION_TYPE_KIND).map((i) => i.id);
    const modeIds = sameDoc.filter((i) => i.kind === MODE_KIND).map((i) => i.id);
    const routeIds = sameDoc.filter((i) => i.kind === ROUTE_KIND).map((i) => i.id);
    // Merged palette: one kind, the id carries the schema (`actor_type/<id>`).
    for (const item of sameDoc.filter((i) => i.kind === TYPE_KIND)) {
      const slash = item.id.indexOf("/");
      const schema = item.id.slice(0, slash);
      const id = item.id.slice(slash + 1);
      if (schema === "actor_type") typeIds.push(id);
      else if (schema === "item_type") itemTypeIds.push(id);
      else if (schema === "transformation_type") transformationTypeIds.push(id);
      else if (schema === "mode") modeIds.push(id);
    }
    // Over an edge and no node: an item makes a flow there, a mode turns a group into a route.
    if (payload.targetEdgeId && !payload.targetNodeId && (itemIds.length || modeIds.length)) return dropOnEdge(payload, docId, itemIds, modeIds);
    if (modeIds.length || routeIds.length) return dropRoutes(payload, docId, modeIds, routeIds);
    if (!actorIds.length && !typeIds.length && !scopeIds.length && !itemIds.length && !itemTypeIds.length && !transformationTypeIds.length) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload, true);
    if (!graphId) return;
    const at = payload.position ?? { x: 120, y: 120 };
    const previousNodes = new Set((await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale)).map((node) => node.id));
    // Dropped on an actor (or inside its box): the drop creates its content.
    const container = await resolveContainer(core.mcl, locator, graphId, payload.targetNodeId);
    if (scopeIds.length) await addScopeLanes(core.mcl, locator, graphId, scopeIds, at);
    if (container) {
      if (actorIds.length) await adoptActors(core.mcl, locator, graphId, actorIds, container, at);
      if (typeIds.length) await createChildActorsFromTypes(core.mcl, locator, graphId, typeIds, container, at);
      if (itemIds.length || itemTypeIds.length) await addItemsToActor(core.mcl, locator, graphId, { itemIds, itemTypeIds }, container, at);
      if (transformationTypeIds.length) await addTransformationsFromTypes(core.mcl, locator, graphId, transformationTypeIds, container, at);
    } else {
      // Items and transformations only exist inside an actor: refused here.
      if (actorIds.length) await placeActors(core.mcl, locator, graphId, actorIds, at, payload.laneId);
      const context = await graphContext(core.mcl, locator, graphId);
      if (typeIds.length && context.actorId) {
        await createChildActorsFromTypes(core.mcl, locator, graphId, typeIds, { actorId: context.actorId, nodeId: "" }, at, { laneId: payload.laneId });
      } else if (typeIds.length) await createActorsFromTypes(core.mcl, locator, graphId, typeIds, at, payload.laneId);
    }
    await refresh(docId);
    const nodeIds = (cache.get(keyOf(payload)) ?? []).filter((node) => !previousNodes.has(node.id)).map((node) => node.id);
    if (nodeIds.length) await selectNodes({ ...payload, nodeIds });
    else {
      const tabId = payload.context?.tabId ?? payload.tabId;
      if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    }
  });

  const SECTION_SCHEMA: Record<string, "actor" | "item" | "actor_type" | "item_type" | "transformation_type" | "mode" | "scope" | "tag_node_style" | "tag_edge_style"> = {
    actor_types: "actor_type", item_types: "item_type", transformation_types: "transformation_type", modes: "mode", scopes: "scope",
    tag_node_styles: "tag_node_style", tag_edge_styles: "tag_edge_style", actors: "actor", items: "item",
  };
  // Dynamic entity sections carry their type schema in the id (`item_type/<id>`).
  const sectionSchemaOf = (sectionId: string): "actor" | "item" | "route" | undefined =>
    sectionId.startsWith("item_type/") ? "item" : sectionId.startsWith("actor_type/") ? "actor" : sectionId.startsWith("mode/") ? "route" : undefined;

  // Palette domain checkboxes: the shell sends the whole checked set.
  ctx.registerHandler<Payload & { selectedIds?: string[] }>("scflow/palette.filter", ({ payload }) => {
    const next = Array.isArray(payload?.selectedIds) ? payload.selectedIds.filter((d) => (FLOW_DOMAINS as readonly string[]).includes(d)) : [...FLOW_DOMAINS];
    paletteDomains = next;
    listeners.forEach((l) => l());
  });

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
    const schema = payload?.sectionId ? SECTION_SCHEMA[payload.sectionId] ?? sectionSchemaOf(payload.sectionId) : undefined;
    if (docId && schema && payload.id) selectType(payload, docId, schema, payload.id);
  });

  // Palette "+": a valid named type, selected for editing.
  ctx.registerHandler<Payload & { sectionId?: string }>("scflow/palette.add", async ({ payload }) => {
    const docId = docOf(payload);
    const schema = payload?.sectionId ? SECTION_SCHEMA[payload.sectionId] : undefined;
    // Entities palette has no "+": actors/items are created from their types.
    if (!docId || !schema || schema === "actor" || schema === "item") return;
    const locator = core.locatorOf(docId);
    const id = schema === "tag_node_style" || schema === "tag_edge_style"
      ? await createTagStyleFromPalette(core.mcl, locator, schema, ctx.i18n.locale)
      // A new item or mode takes the domain of the palette filter when only one is checked.
      : await createTypeFromPalette(core.mcl, locator, schema, ctx.i18n.locale, paletteDomains.length === 1 ? paletteDomains[0] : undefined);
    await refresh(docId).catch(() => undefined);
    selectType(payload, docId, schema, id);
  });

  ctx.registerHandler<Payload>("scflow/graph.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || !payload.position) return;
    const locator = core.locatorOf(docId);
    // `null` laneId = dropped out of every lane: detach the actor's scope too.
    await moveNode(core.mcl, locator, payload.nodeId, payload.position, payload.laneId === undefined ? undefined : payload.laneId);
    // Shift-drag into or out of a box changes the parent actor.
    const current = (cache.get(keyOf(payload)) ?? []).find((n) => n.id === payload.nodeId);
    if (current && payload.parentId !== undefined && (payload.parentId ?? null) !== (current.parentId ?? null)) {
      const graphId = await graphOf(docId, payload);
      if (graphId) await reparentNode(core.mcl, locator, graphId, payload.nodeId, payload.parentId ?? null);
    }
    await applyNodePositions(docId, payload.nodePositions);
  });

  // ---- lanes: the shell emits full geometries, we persist them as is -------
  const applyNodePositions = async (docId: string, positions?: Array<{ id: string; position: { x: number; y: number } }>) => {
    if (!positions?.length) return;
    const locator = core.locatorOf(docId);
    for (const n of positions) await moveNode(core.mcl, locator, n.id, n.position);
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
    await applyNodePositions(docId, payload.nodePositions ?? payload.move?.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.resize", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    await applyLaneGeometries(core.mcl, core.locatorOf(docId), payload.layout.lanes);
    await applyNodePositions(docId, payload.layout.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.groupMove", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const positions = payload.lanePositions ?? payload.move?.lanePositions ?? [];
    if (positions.length) {
      await applyLaneGeometries(core.mcl, core.locatorOf(docId), positions.map((p) => laneGeometry(docId, payload, p.id, p)));
    }
    await applyNodePositions(docId, payload.nodePositions ?? payload.move?.nodePositions);
  });

  // Shift-drag of a lane: the shell computed the new groups; the group of a
  // lane is stored on its scope, shared by every lane showing that scope.
  ctx.registerHandler<Payload>("scflow/graph.lane.group", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    const locator = core.locatorOf(docId);
    await applyLaneGeometries(core.mcl, locator, payload.layout.lanes);
    const names = await nameGroupsOfGesture(core.mcl, locator, payload.layout.lanes.map((lane) => lane.groupId));
    for (const lane of payload.layout.lanes) await setLaneGroup(core.mcl, locator, lane.id, lane.groupId ? names.get(lane.groupId) ?? null : null);
    const graphId = await graphOf(docId, payload);
    if (graphId) await reindexGroupsByPosition(core.mcl, locator, graphId);
    await applyNodePositions(docId, payload.layout.nodePositions);
  });

  // Node tap: the actors of the tapped nodes become the selection, so the
  // shared properties panel edits them. Empty canvas clears it.
  const selectNodes = async (payload: Payload) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const ids = payload?.nodeIds ?? (payload?.nodeId ? [payload.nodeId] : []);
    const actorsOf = () => {
      const byNode = new Map((docId ? cache.get(keyOf(payload)) ?? [] : []).map((n) => [n.id, n]));
      const picked = ids.map((id) => byNode.get(id)).filter((n): n is GraphNodeView => !!n);
      return {
        known: ids.every((id) => byNode.has(id)),
        actorIds: [...new Set(picked.flatMap((n) => n.kind === "actor" && n.actorId ? [n.actorId] : []))],
        actorNodeIds: picked.flatMap((n) => n.kind === "actor" ? [n.id] : []),
        heldIds: [...new Set(picked.flatMap((n) => n.itemAtActorId ? [n.itemAtActorId] : []))],
        itemIds: [...new Set(picked.flatMap((n) => n.itemId ? [n.itemId] : []))],
        transformationIds: [...new Set(picked.flatMap((n) => n.transformationId ? [n.transformationId] : []))],
      };
    };
    let mapped = actorsOf();
    // A node created moments ago may not be in the cache yet: refresh once.
    if (docId && !mapped.known) {
      await refresh(docId).catch(() => undefined);
      mapped = actorsOf();
    }
    // A held item selects the shared item first, then its item_at_actor record.
    const entries = docId ? [
      ...(mapped.actorIds.length ? [{ kind: ACTOR_SELECTION, ids: mapped.actorIds, context: { docId, schema: "scflow.actor", graphNodeIds: ids } }] : []),
      ...(mapped.itemIds.length ? [{ kind: ITEM_SELECTION, ids: mapped.itemIds, context: { docId, schema: "scflow.item", graphNodeIds: ids } }] : []),
      ...(mapped.heldIds.length ? [{ kind: ITEM_AT_ACTOR_SELECTION, ids: mapped.heldIds, context: { docId, schema: "scflow.item_at_actor", graphNodeIds: ids } }] : []),
      ...(mapped.transformationIds.length ? [{ kind: TRANSFORMATION_SELECTION, ids: mapped.transformationIds, context: { docId, schema: "scflow.transformation", graphNodeIds: ids } }] : []),
      // Per-graph presentation of actor nodes (collapse toggle).
      ...(mapped.actorNodeIds.length ? [{ kind: "core-plugin:graph_node", ids: mapped.actorNodeIds, context: { docId, schema: "graph.graph_node", graphNodeIds: ids } }] : []),
    ] : [];
    ctx.selection.set(payload as never, entries.length === 0 ? null : entries.length === 1 ? entries[0] ?? null : entries);
  };
  ctx.registerHandler<Payload>("scflow/graph.select", async ({ payload }) => selectNodes(payload));

  // Taxi bend or curve handle dragged: the route is saved on the graph edge (per graph).
  ctx.registerHandler<Payload & { edgeId?: string; taxiTurn?: number; curveDistance?: number; route?: { taxiTurn?: number; curveDistance?: number } }>("scflow/graph.edge.route", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.edgeId) return;
    const locator = core.locatorOf(docId);
    const turn = payload.route?.taxiTurn ?? payload.taxiTurn;
    const curve = payload.route?.curveDistance ?? payload.curveDistance;
    if (typeof turn !== "number" && typeof curve !== "number") return;
    // A derived per-item edge, a group or a leg gets its own record on first edit.
    const view = (edgeCache.get(keyOf(payload)) ?? []).find((e) => e.id === payload.edgeId);
    const graphId = view && (view.kind === "flow_group" || view.kind === "route_leg") ? await graphOf(docId, payload) : null;
    const edgeId = view && graphId ? await materializeVisualEdge(core.mcl, locator, graphId, view) : await materializeEdge(core.mcl, locator, payload.edgeId);
    if (typeof turn === "number") await setEdgeTaxiTurn(core.mcl, locator, edgeId, turn);
    if (typeof curve === "number") await setEdgeCurveDistance(core.mcl, locator, edgeId, curve);
    if (edgeId !== payload.edgeId) await refresh(docId);
  });

  const selectEdges = (payload: Payload & { edgeId?: string; edgeIds?: string[] }) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const ids = payload?.edgeIds ?? (payload?.edgeId ? [payload.edgeId] : []);
    const selected = new Set(ids);
    const cached = docId ? edgeCache.get(keyOf(payload)) ?? [] : [];
    const edges = cached.filter((edge) => selected.has(edge.id));
    // An edge hidden in a group or a collapsed route (a flow just created there): its flow,
    // shown on the edge that draws it.
    const holders = ids.filter((id) => !edges.some((e) => e.id === id))
      .flatMap((id) => cached.filter((e) => !e.hidden && e.memberIds?.includes(id)).map((e) => ({ holder: e, flowId: e.memberFlowIds?.[e.memberIds!.indexOf(id)] })));
    if (docId && !edges.length && holders.length) {
      const flows = [...new Set(holders.flatMap((h) => h.flowId ? [h.flowId] : []))];
      return ctx.selection.set(payload as never, { kind: EDGE_SELECTION, ids: flows, context: { docId, schema: "scflow.flow", graphEdgeIds: [...new Set(holders.map((h) => h.holder.id))] } });
    }
    const flowIds = [...new Set(edges.flatMap((edge) => edge.flowId ? [edge.flowId] : []))];
    if (!docId || !edges.length) return ctx.selection.set(payload as never, null);
    // Compound selection: the flow (shared) first, then the graph edge (per graph: depth, routing).
    const lineIds = [...new Set(edges.flatMap((edge) => edge.transformationLineId ? [edge.transformationLineId] : []))];
    const transformationIds = [...new Set(edges.flatMap((edge) => edge.transformationId ? [edge.transformationId] : []))];
    const conversionIds = [...new Set(edges.flatMap((edge) => edge.conversionId ? [edge.conversionId] : []))];
    // A grouped edge selects all its flows; a leg selects its route. Either stays one visual edge.
    for (const edge of edges) if (edge.kind === "flow_group") for (const f of edge.flowIds ?? []) if (!flowIds.includes(f)) flowIds.push(f);
    const routeIds = [...new Set(edges.flatMap((edge) => edge.kind === "route_leg" && edge.routeId ? [edge.routeId] : []))];
    // The group or route of each tapped edge, also of a flow drawn because its group or route is expanded.
    const all = edgeCache.get(keyOf(payload)) ?? [];
    const visuals = [...new Map(ids.map((id) => visualEdgeOf(all, id)).filter((v): v is GraphEdgeView => !!v).map((v) => [v.id, v])).values()];
    const viewContext = { docId, params: { docId, viewKey: graphViewKey(payload) ?? activeGraphViewKey(docs, docId, ctx.views) }, tabId: payload.context?.tabId ?? payload.tabId, graphEdgeIds: ids };
    const groupViews = visuals.filter((v) => v.kind === "flow_group");
    const legRoutes = [...new Set(visuals.flatMap((v) => v.kind === "route_leg" && v.routeId ? [v.routeId] : []))];
    const records = edges.filter((e) => e.kind !== "flow_group" && e.kind !== "route_leg").map((e) => edgeRecordId(e.id))
      .concat(edges.flatMap((e) => (e.kind === "flow_group" || e.kind === "route_leg") && e.recordId ? [e.recordId] : []));
    const entries = [
      ...(routeIds.length ? [{ kind: ROUTE_SELECTION, ids: routeIds, context: { docId, schema: "scflow.route", graphEdgeIds: ids } }] : []),
      ...(legRoutes.length ? [{ kind: ROUTE_VIEW_SELECTION, ids: legRoutes, context: viewContext }] : []),
      ...(groupViews.length ? [{ kind: FLOW_GROUP_SELECTION, ids: groupViews.map((v) => v.id), context: viewContext }] : []),
      ...(conversionIds.length ? [{ kind: CONVERSION_SELECTION, ids: conversionIds, context: { docId, schema: "scflow.conversion" } }] : []),
      ...(flowIds.length ? [{ kind: EDGE_SELECTION, ids: flowIds, context: { docId, schema: "scflow.flow" } }] : []),
      ...(transformationIds.length ? [{ kind: TRANSFORMATION_SELECTION, ids: transformationIds, context: { docId, schema: "scflow.transformation" } }] : []),
      ...(lineIds.length ? [{ kind: TRANSFORMATION_LINE_SELECTION, ids: lineIds, context: { docId, schema: "scflow.transformation_line" } }] : []),
      // Derived per-item edges edit their template record until they get their own;
      // a group or a leg has a record only once its route or expand state is edited.
      ...(records.length ? [{ kind: GRAPH_EDGE_SELECTION, ids: [...new Set(records)], context: { docId, schema: "graph.graph_edge", graphEdgeIds: edges.map((e) => e.id) } }] : []),
    ];
    ctx.selection.set(payload as never, entries);
  };
  // Open/close button of a compound actor node.
  ctx.registerHandler<Payload & { collapsed?: boolean }>("scflow/graph.node.toggle", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || typeof payload.collapsed !== "boolean") return;
    await setNodeCollapsed(core.mcl, core.locatorOf(docId), payload.nodeId, payload.collapsed);
  });
  // Resize handles: the shell reports the release only; centre and size are stored as is.
  ctx.registerHandler<Payload & { x?: number; y?: number; width?: number; height?: number }>("scflow/graph.node.resize", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId) return;
    const { x, y, width, height } = payload;
    if (![x, y, width, height].every((v) => typeof v === "number" && Number.isFinite(v)) || width! <= 0 || height! <= 0) return;
    await resizeNode(core.mcl, core.locatorOf(docId), payload.nodeId, { x, y, width, height });
  });
  ctx.registerHandler<Payload & { edgeId?: string; edgeIds?: string[] }>("scflow/graph.edge.select", ({ payload }) => selectEdges(payload));

  ctx.registerHandler<Payload & { source?: string; target?: string }>("scflow/graph.edge.create", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.source || !payload.target) return;
    const locator = core.locatorOf(docId);
    const graphId = await graphOf(docId, payload);
    if (!graphId) return;
    const edgeIds = await createEdge(core.mcl, locator, graphId, payload.source, payload.target);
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
    await moveAnnotation(core.mcl, core.locatorOf(docId), payload.annotationId, payload.offset);
  });

  // Text edited in place on the graph (double-click or F2): stored in the model.
  registerGraphTextEdit(ctx, core, {
    docOf,
    nodes: (source) => cache.get(keyOf(source)) ?? [],
    edges: (source) => edgeCache.get(keyOf(source)) ?? [],
    lanes: (source) => laneCache.get(keyOf(source)) ?? [],
    annotations: (source) => annotationCache.get(keyOf(source)) ?? [],
  });

  // Delete key / delete command: confirm with the impact, then delete from the model or from this graph only.
  const confirmDelete = async (dialogs: DialogService | undefined, docId: string, targets: DeleteTarget[], graphOnlyPossible: boolean): Promise<"model" | "graph" | null> => {
    const t = (key: string) => ctx.i18n.t(key);
    const locator = core.locatorOf(docId);
    const impact = targets.length ? await inspectDelete(core.mcl, locator, targets) : null;
    const names = impact ? impact.targets.map((x) => x.label).join(", ") : "";
    const lines = impact ? impactLines(impact).map((l) => `${l.count} ${t(l.key)}`) : [];
    const message = [
      names ? `${t("delete.targets")} ${names}` : t("delete.graphOnlyMessage"),
      ...(lines.length ? [t("delete.alsoDeleted"), ...lines.map((l) => `• ${l}`)] : []),
    ].join("\n");
    if (!dialogs) return graphOnlyPossible && !targets.length ? "graph" : null;
    if (!targets.length) {
      const choice = await dialogs.choose({ title: t("delete.title"), message, choices: [{ id: "graph", label: t("delete.confirm"), variant: "destructive" }, { id: "cancel", label: t("delete.cancel") }] });
      return choice === "graph" ? "graph" : null;
    }
    if (graphOnlyPossible) {
      // Explicit choice: removing from this graph keeps the model untouched.
      const choice = await dialogs.choose({ title: t("delete.title"), message, choices: [
        { id: "graph", label: t("delete.graphOnly") },
        { id: "model", label: t("delete.confirm"), variant: "destructive" },
        { id: "cancel", label: t("delete.cancel") },
      ] });
      return choice === "graph" || choice === "model" ? choice : null;
    }
    const choice = await dialogs.choose({ title: t("delete.title"), message, choices: [{ id: "model", label: t("delete.confirm"), variant: "destructive" }, { id: "cancel", label: t("delete.cancel") }] });
    return choice === "model" ? "model" : null;
  };

  ctx.registerHandler<Payload & { edgeIds?: string[]; laneIds?: string[] }>("scflow/graph.remove", async ({ payload, services }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const nodeIds = payload?.nodeIds ?? [];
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
    const scopeTargets: DeleteTarget[] = lanes.filter((l) => laneIds.includes(l.id) && l.scopeId).map((l) => ({ schema: "scope", ref: l.scopeId ?? "" }));
    const targets = [...targetsFromGraph(cache.get(keyOf(payload)) ?? [], edgeCache.get(keyOf(payload)) ?? [], nodeIds, edgeIds), ...scopeTargets];
    // A leg is drawn from the stops of its route: it leaves the graph only with its route.
    const views = edgeCache.get(keyOf(payload)) ?? [];
    const legs = views.filter((e) => edgeIds.includes(e.id) && e.kind === "route_leg");
    const mode = await confirmDelete(services.dialogs, docId, targets, legs.length === 0);
    if (!mode) return;
    const locator = core.locatorOf(docId);
    if (mode === "model") await deleteTargets(core.mcl, locator, targets);
    await removeLanes(core.mcl, locator, laneIds).catch(() => undefined);
    // A group leaves the graph with its flows and its own record.
    const graphEdges = edgeIds.flatMap((id) => {
      const view = views.find((e) => e.id === id);
      if (view?.kind === "flow_group") return [...(view.memberIds ?? []), ...(view.recordId ? [view.recordId] : [])];
      if (view?.kind === "route_leg") return view.recordId ? [view.recordId] : [];
      return [id];
    });
    await removeEdges(core.mcl, locator, graphEdges).catch(() => undefined);
    await removeNodes(core.mcl, locator, nodeIds).catch(() => undefined);
    ctx.selection.set(payload as never, null);
    for (const t of scopeTargets) ctx.selection.prune(SCOPE_SELECTION, [t.ref]);
  });

  ctx.registerHandler<Payload>("scflow/delete", async ({ services }) => {
    const entries = ctx.selection.currentAll.get();
    const docId = entries.map((e) => e.context?.docId).find((d): d is string => typeof d === "string");
    if (!docId) return;
    const targets = targetsFromSelection(entries);
    if (!targets.length) return;
    // Graph-origin selections carry their node ids: offer removal from this graph only.
    const nodeIds = [...new Set(entries.flatMap((e) => Array.isArray(e.context?.graphNodeIds) ? e.context.graphNodeIds as string[] : []))];
    const mode = await confirmDelete(services.dialogs, docId, targets, nodeIds.length > 0);
    if (!mode) return;
    const locator = core.locatorOf(docId);
    if (mode === "model") await deleteTargets(core.mcl, locator, targets);
    else await removeNodes(core.mcl, locator, nodeIds).catch(() => undefined);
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
      if (await confirmDelete(services.dialogs, docId, targets, false) !== "model") return;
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
  return () => { offLayout(); offViews(); detailGraphs.dispose(); disposeContextBadge(); groups.dispose(); };
}
