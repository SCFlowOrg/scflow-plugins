/**
 * Graph view of a SCFLOW model: bindings (nodes from MCL, cached because the
 * shell reads bindings synchronously) and handlers (drop of actors from the
 * actor table, move, remove). Model logic lives in scflow-graph-core.
 */
import type { GraphViewSnapshot, IconComponent, PluginContext, TransferDropPayload } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "@scfloworg/core-plugin-core";
import { addScopeLanes, applyLaneGeometries, createActorsFromTypes, createEdge, ensureGraph, findGraph, graphDirection, toggleGraphDirection, moveNode, placeActors, projectActorTypePalette, projectEdges, projectLanes, projectNodes, removeNodes, setLaneGroup, type FlowDirection, type GraphEdgeView, type GraphLaneView, type LaneGeometry, type PaletteNodeView, type GraphNodeView } from "scflow-graph-core";

export const EDGE_SELECTION = "core-plugin:flow";
export const GRAPH_EDGE_SELECTION = "core-plugin:graph_edge";
export const ACTOR_SELECTION = "core-plugin:actor";

export const ACTOR_KIND = "scflow/actor";
export const ACTOR_TYPE_KIND = "scflow/actor_type";
export const SCOPE_KIND = "scflow/scope";

type Payload = Record<string, unknown> & {
  docId?: string;
  context?: { tabId?: string; params?: Record<string, unknown> };
  nodeId?: string;
  nodeIds?: string[];
  position?: { x: number; y: number };
  tabId?: string;
  params?: Record<string, unknown>;
  nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  laneId?: string | null;
  layout?: {
    lanes?: Array<LaneGeometry & { groupId?: string | null }>;
    nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  };
  move?: {
    lanePositions?: Array<{ id: string; x: number; y: number }>;
    nodePositions?: Array<{ id: string; position: { x: number; y: number } }>;
  };
};

export function registerGraph(ctx: PluginContext, core: CorePluginApi) {
  const docs = ctx.useApi("documents" as never) as { model: { get(): { activeDocId?: string | null }; subscribe(l: () => void): () => void } } | undefined;
  const docOf = (src: Payload | Record<string, unknown> | undefined): string | null => {
    const p = src as Payload | undefined;
    const params = (p?.context?.params ?? p?.params) as Record<string, unknown> | undefined;
    const id = [p?.docId, params?.docId, docs?.model.get().activeDocId].find((d) => typeof d === "string" && core.isOpen(d));
    return (id as string | undefined) ?? null;
  };

  // ---- cache of projected nodes, per document, refreshed on every change ----
  const cache = new Map<string, GraphNodeView[]>();
  const edgeCache = new Map<string, GraphEdgeView[]>();
  const laneCache = new Map<string, GraphLaneView[]>();
  const palette = new Map<string, PaletteNodeView[]>();
  const directions = new Map<string, FlowDirection>();
  const fitRequests = new Map<string, number>();
  const listeners = new Set<() => void>();
  const loading = new Set<string>();
  const refresh = async (docId: string) => {
    if (!core.isOpen(docId)) {
      cache.delete(docId);
      edgeCache.delete(docId);
      laneCache.delete(docId);
      directions.delete(docId);
      return;
    }
    const locator = core.locatorOf(docId);
    const graphId = await findGraph(core.mcl, locator);
    directions.set(docId, graphId ? await graphDirection(core.mcl, locator, graphId) : "left-to-right");
    cache.set(docId, graphId ? await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale) : []);
    edgeCache.set(docId, graphId ? await projectEdges(core.mcl, locator, graphId, ctx.i18n.locale) : []);
    laneCache.set(docId, graphId ? await projectLanes(core.mcl, locator, graphId, ctx.i18n.locale) : []);
    palette.set(docId, await projectActorTypePalette(core.mcl, locator, ctx.i18n.locale));
    listeners.forEach((l) => l());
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
  docs?.model.subscribe(() => listeners.forEach((l) => l()));

  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const nodesOf = (context: unknown) => {
    const docId = docOf(context as Record<string, unknown>);
    if (!docId) return [];
    const cached = cache.get(docId);
    if (!cached && !loading.has(docId)) {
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
  };

  ctx.ui.define({
    icons,
    states: {
      orientationState: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          const direction = docId ? directions.get(docId) ?? "left-to-right" : "left-to-right";
          return { icon: direction === "right-to-left" ? icons.arrowLeft : icons.arrowRight };
        },
      },
    },
    payloads: { graphTarget: (context: unknown) => context },
    values: {
      graphFit: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          return docId ? fitRequests.get(docId) ?? 0 : 0;
        },
      },
      graphSelectedIds: {
        subscribe,
        get: (context: unknown) => {
          const selection = ctx.selection.get(context as never);
          if (!selection) return [];
          if (selection.kind === GRAPH_EDGE_SELECTION) return selection.ids;
          if (selection.kind === EDGE_SELECTION) {
            const docId = docOf(context as Record<string, unknown>);
            const flows = new Set(selection.ids);
            return (docId ? edgeCache.get(docId) ?? [] : []).filter((edge) => edge.flowId && flows.has(edge.flowId)).map((edge) => edge.id);
          }
          if (selection.kind !== ACTOR_SELECTION) return [];
          const actors = new Set(selection.ids);
          return nodesOf(context).filter((n) => n.actorId && actors.has(n.actorId)).map((n) => n.id);
        },
      },
    },
    graphNodes: {
      paletteNodes: {
        subscribe,
        get: (context: unknown) => {
          const docId = docOf(context as Record<string, unknown>);
          if (!docId) return [];
          nodesOf(context);
          return (palette.get(docId) ?? []).map((n) => ({
            id: n.id,
            label: n.label,
            color: n.style.color,
            shape: n.style.shape,
            icon: { name: n.style.icon, variant: n.style.iconVariant },
            labelPosition: n.style.labelPosition,
            position: { x: n.x, y: n.y },
          }));
        },
      },
      graphNodes: {
        subscribe,
        get: (context: unknown) =>
          nodesOf(context).map((n) => ({
            id: n.id,
            label: n.label,
            kind: n.kind,
            color: n.style.color,
            shape: n.style.shape,
            icon: { name: n.style.icon, variant: n.style.iconVariant },
            labelPosition: n.style.labelPosition,
            position: { x: n.x, y: n.y },
            laneId: n.laneId,
            payload: { actorId: n.actorId },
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
          return (laneCache.get(docId) ?? []).map((l) => ({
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
          return (edgeCache.get(docId) ?? []).map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            kind: e.kind,
            label: e.label || undefined,
            routing: e.routing,
            payload: { flowId: e.flowId },
          }));
        },
      },
    },
  } as never);

  const offLayout = ctx.graphs.provide("flow-layout", "scflow:graph", {
    direction: (view: GraphViewSnapshot) => {
      const docId = docOf({ params: view.params });
      return docId ? directions.get(docId) ?? "left-to-right" : "left-to-right";
    },
    edgeDepth: (view: GraphViewSnapshot, edgeId: string) => {
      const docId = docOf({ params: view.params });
      return docId ? edgeCache.get(docId)?.find((edge) => edge.id === edgeId)?.depth : undefined;
    },
  });

  // ---- handlers -------------------------------------------------------------
  ctx.registerHandler<Payload>("scflow/graph.fitAll", ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    fitRequests.set(docId, (fitRequests.get(docId) ?? 0) + 1);
    listeners.forEach((listener) => listener());
  });

  ctx.registerHandler<Payload>("scflow/graph.orientation", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    const locator = core.locatorOf(docId);
    const graphId = await ensureGraph(core.mcl, locator, ctx.i18n.t("graph.default"));
    await toggleGraphDirection(core.mcl, locator, graphId);
    await refresh(docId);
  });

  ctx.registerHandler<Payload>("scflow/graph.positions", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodePositions?.length) return;
    const locator = core.locatorOf(docId);
    const graphId = await findGraph(core.mcl, locator);
    if (!graphId) return;
    const ids = new Set((await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale)).map((node) => node.id));
    for (const node of payload.nodePositions) {
      if (ids.has(node.id)) await moveNode(core.mcl, locator, node.id, node.position);
    }
    fitRequests.set(docId, (fitRequests.get(docId) ?? 0) + 1);
    await refresh(docId);
  });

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
    if (actorIds.length === 0 && typeIds.length === 0 && scopeIds.length === 0) return;
    const locator = core.locatorOf(docId);
    const graphId = await ensureGraph(core.mcl, locator, ctx.i18n.t("graph.default"));
    const at = payload.position ?? { x: 120, y: 120 };
    if (scopeIds.length) await addScopeLanes(core.mcl, locator, graphId, scopeIds, at);
    if (actorIds.length) await placeActors(core.mcl, locator, graphId, actorIds, at, payload.laneId);
    if (typeIds.length) await createActorsFromTypes(core.mcl, locator, graphId, typeIds, at, payload.laneId);
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
  });

  ctx.registerHandler<Payload>("scflow/graph.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || !payload.position) return;
    await moveNode(core.mcl, core.locatorOf(docId), payload.nodeId, payload.position, payload.laneId ?? undefined);
  });

  // ---- lanes: the shell emits full geometries, we persist them as is -------
  const applyNodePositions = async (docId: string, positions?: Array<{ id: string; position: { x: number; y: number } }>) => {
    if (!positions?.length) return;
    const locator = core.locatorOf(docId);
    for (const n of positions) await moveNode(core.mcl, locator, n.id, n.position);
  };
  const laneGeometry = (docId: string, id: string, at: { x: number; y: number }): LaneGeometry => {
    const lane = (laneCache.get(docId) ?? []).find((l) => l.id === id);
    return { id, x: at.x, y: at.y, width: lane?.width ?? 800, height: lane?.height ?? 200 };
  };

  ctx.registerHandler<Payload>("scflow/graph.lane.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.laneId || !payload.position) return;
    await applyLaneGeometries(core.mcl, core.locatorOf(docId), [laneGeometry(docId, payload.laneId, payload.position)]);
    await applyNodePositions(docId, payload.move?.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.resize", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    await applyLaneGeometries(core.mcl, core.locatorOf(docId), payload.layout.lanes);
    await applyNodePositions(docId, payload.layout.nodePositions);
  });

  ctx.registerHandler<Payload>("scflow/graph.lane.groupMove", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.move) return;
    const positions = payload.move.lanePositions ?? [];
    if (positions.length) {
      await applyLaneGeometries(core.mcl, core.locatorOf(docId), positions.map((p) => laneGeometry(docId, p.id, p)));
    }
    await applyNodePositions(docId, payload.move.nodePositions);
  });

  // Shift-drag of a lane: the shell computed the new groups; the group of a
  // lane is stored on its scope, shared by every lane showing that scope.
  ctx.registerHandler<Payload>("scflow/graph.lane.group", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.layout?.lanes?.length) return;
    const locator = core.locatorOf(docId);
    await applyLaneGeometries(core.mcl, locator, payload.layout.lanes);
    for (const lane of payload.layout.lanes) await setLaneGroup(core.mcl, locator, lane.id, lane.groupId ?? null);
    await applyNodePositions(docId, payload.layout.nodePositions);
  });

  // Node tap: the actors of the tapped nodes become the selection, so the
  // shared properties panel edits them. Empty canvas clears it.
  ctx.registerHandler<Payload>("scflow/graph.select", async ({ payload }) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const ids = payload?.nodeIds ?? (payload?.nodeId ? [payload.nodeId] : []);
    const actorsOf = () => {
      const byNode = new Map((docId ? cache.get(docId) ?? [] : []).map((n) => [n.id, n.actorId]));
      return { known: ids.every((id) => byNode.has(id)), actorIds: ids.map((id) => byNode.get(id)).filter((a): a is string => !!a) };
    };
    let mapped = actorsOf();
    // A node created moments ago may not be in the cache yet: refresh once.
    if (docId && !mapped.known) {
      await refresh(docId).catch(() => undefined);
      mapped = actorsOf();
    }
    ctx.selection.set(
      payload as never,
      docId && mapped.actorIds.length ? { kind: ACTOR_SELECTION, ids: mapped.actorIds, context: { docId, schema: "actor" } } : null,
    );
  });

  ctx.registerHandler<Payload & { edgeId?: string; edgeIds?: string[] }>("scflow/graph.edge.select", ({ payload }) => {
    const tabId = payload.context?.tabId ?? payload.tabId;
    if (tabId) ctx.emit("shell/tab.activate", { id: tabId });
    const docId = docOf(payload);
    const ids = payload?.edgeIds ?? (payload?.edgeId ? [payload.edgeId] : []);
    const selected = new Set(ids);
    const edges = (docId ? edgeCache.get(docId) ?? [] : []).filter((edge) => selected.has(edge.id));
    const flowIds = [...new Set(edges.flatMap((edge) => edge.flowId ? [edge.flowId] : []))];
    if (!docId || !edges.length) return ctx.selection.set(payload as never, null);
    // Compound selection: the flow (shared) first, then the graph edge (per graph: depth, routing).
    const entries = [
      ...(flowIds.length ? [{ kind: EDGE_SELECTION, ids: flowIds, context: { docId, schema: "flow" } }] : []),
      { kind: GRAPH_EDGE_SELECTION, ids: edges.map((e) => e.id), context: { docId, schema: "graph_edge" } },
    ];
    ctx.selection.set(payload as never, entries);
  });

  ctx.registerHandler<Payload & { source?: string; target?: string }>("scflow/graph.edge.create", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.source || !payload.target) return;
    const locator = core.locatorOf(docId);
    const graphId = await findGraph(core.mcl, locator);
    if (graphId) await createEdge(core.mcl, locator, graphId, payload.source, payload.target);
  });

  ctx.registerHandler<Payload>("scflow/graph.remove", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    await removeNodes(core.mcl, core.locatorOf(docId), payload?.nodeIds ?? []);
  });
  return offLayout;
}
