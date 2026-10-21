/**
 * Graph view of a SCFLOW model: bindings (nodes from MCL, cached because the
 * shell reads bindings synchronously) and handlers (drop of actors from the
 * actor table, move, remove). Model logic lives in scflow-graph-core.
 */
import type { PluginContext, TransferDropPayload } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "@scfloworg/core-plugin-core";
import { ensureGraph, findGraph, moveNode, placeActors, projectNodes, removeNodes, type GraphNodeView } from "scflow-graph-core";

export const ACTOR_KIND = "scflow/actor";

type Payload = Record<string, unknown> & {
  docId?: string;
  context?: { params?: Record<string, unknown> };
  nodeId?: string;
  nodeIds?: string[];
  position?: { x: number; y: number };
};

export function registerGraph(ctx: PluginContext, core: CorePluginApi) {
  const docs = ctx.useApi("documents" as never) as { model: { get(): { activeDocId?: string | null } } } | undefined;
  const docOf = (src: Payload | Record<string, unknown> | undefined): string | null => {
    const p = src as Payload | undefined;
    const params = (p?.context?.params ?? p?.params) as Record<string, unknown> | undefined;
    const id = [p?.docId, params?.docId, docs?.model.get().activeDocId].find((d) => typeof d === "string" && core.isOpen(d));
    return (id as string | undefined) ?? null;
  };

  // ---- cache of projected nodes, per document, refreshed on every change ----
  const cache = new Map<string, GraphNodeView[]>();
  const listeners = new Set<() => void>();
  const loading = new Set<string>();
  const refresh = async (docId: string) => {
    if (!core.isOpen(docId)) return void cache.delete(docId);
    const locator = core.locatorOf(docId);
    const graphId = await findGraph(core.mcl, locator);
    cache.set(docId, graphId ? await projectNodes(core.mcl, locator, graphId, ctx.i18n.locale) : []);
    listeners.forEach((l) => l());
  };
  core.onChange(null, (docId) => void refresh(docId).catch(console.error));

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
      void refresh(docId).finally(() => loading.delete(docId));
    }
    return cached ?? [];
  };

  ctx.ui.define({
    graphNodes: {
      graphNodes: {
        subscribe,
        get: (context: unknown) =>
          nodesOf(context).map((n) => ({
            id: n.id,
            label: n.label,
            kind: n.kind,
            shape: "round-rectangle",
            icon: { name: "factory" },
            position: { x: n.x, y: n.y },
            payload: { actorId: n.actorId },
          })),
      },
    },
    graphEdges: { graphEdges: { subscribe, get: () => [] } },
  } as never);

  // ---- handlers -------------------------------------------------------------
  ctx.registerHandler<Payload & TransferDropPayload>("scflow/graph.drop", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.items?.length) return;
    const actorIds = payload.items
      .filter((i) => i.kind === ACTOR_KIND)
      .filter((i) => {
        const from = i.source.params?.["docId"];
        return typeof from !== "string" || from === docId;
      })
      .map((i) => i.id);
    if (actorIds.length === 0) return;
    const locator = core.locatorOf(docId);
    const graphId = await ensureGraph(core.mcl, locator, ctx.i18n.t("graph.default"));
    await placeActors(core.mcl, locator, graphId, actorIds, payload.position ?? { x: 120, y: 120 });
  });

  ctx.registerHandler<Payload>("scflow/graph.move", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId || !payload?.nodeId || !payload.position) return;
    await moveNode(core.mcl, core.locatorOf(docId), payload.nodeId, payload.position);
  });

  ctx.registerHandler<Payload>("scflow/graph.remove", async ({ payload }) => {
    const docId = docOf(payload);
    if (!docId) return;
    await removeNodes(core.mcl, core.locatorOf(docId), payload?.nodeIds ?? []);
  });
}
