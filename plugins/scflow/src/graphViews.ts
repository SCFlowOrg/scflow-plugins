import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { ensureGraph, findGraph, setGraphContext } from "scflow-graph-core";
import { defaultOrientation } from "./settings";

/** Move detail tabs below the source group only after document publication. */
export function registerDetailGraphs(ctx: PluginContext) {
  const pending = new Map<string, { sourceTabId: string; actorId: string }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;
  const schedule = (docId: string, key: string, sourceTabId: string) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!disposed) ctx.emit("scflow/graph.detail.split", { docId, key, sourceTabId }, { origin: "ui" });
    }, 0);
    timers.add(timer);
  };
  ctx.registerHandler<{ docId: string; key: string; sourceTabId: string }>("scflow/graph.detail.split", ({ payload }) => {
    const tabs = ctx.views.capture(payload.docId).tabs;
    const source = tabs.find((tab) => tab.id === payload.sourceTabId);
    const detail = tabs.find((tab) => tab.params?.viewKey === payload.key);
    if (!source?.groupId || !detail || detail.id === source.id) return;
    ctx.emit("shell/tab.split", { tabId: detail.id, groupId: source.groupId, direction: "bottom" });
  });
  ctx.on<{ docId: string; key: string; typeId: string }>("documents/view.created", ({ payload }) => {
    const request = pending.get(payload.docId);
    if (!request || !["graph", "scflow:graph"].includes(payload.typeId)) return;
    pending.delete(payload.docId);
    schedule(payload.docId, payload.key, request.sourceTabId);
  });
  return {
    open(docId: string, actorId: string, sourceTabId: string | undefined, existingKey?: string) {
      if (existingKey) {
        ctx.emit("documents/view.open", { docId, key: existingKey });
        if (sourceTabId) schedule(docId, existingKey, sourceTabId);
      } else {
        if (sourceTabId) pending.set(docId, { sourceTabId, actorId });
        ctx.emit("documents/view.create", { docId, typeId: "graph", params: { contextActor: actorId } });
      }
    },
    dispose() {
      disposed = true;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      pending.clear();
    },
  };
}

/** Stable document view keys survive reloads and tab-id rewriting. */
export function graphViewKey(source: unknown): string | undefined {
  const value = source as { context?: { params?: Record<string, unknown> }; params?: Record<string, unknown> } | undefined;
  const key = (value?.context?.params ?? value?.params)?.viewKey;
  return typeof key === "string" ? key : undefined;
}

export function activeGraphViewKey(docs: DocumentsApi | undefined, docId: string): string | undefined {
  const model = docs?.model.get();
  const key = model?.activeViewKey?.[docId];
  const views = model?.documents?.find((doc) => doc.id === docId)?.views ?? [];
  const graphs = views.filter((view) => (view.typeId === "graph" || view.typeId === "scflow:graph"));
  return graphs.find((view) => view.key === key)?.key ?? graphs[0]?.key;
}

/** Creation is an event handler, never a side effect of reading a binding. */
export function registerGraphViews(ctx: PluginContext, core: CorePluginApi, docs: DocumentsApi | undefined): () => void {
  const requested = new Set<string>();
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  ctx.registerHandler<{ docId: string; key: string; contextActor?: string }>("scflow/graph.view.ensure", async ({ payload }) => {
    const id = JSON.stringify([payload.docId, payload.key]);
    try {
      if (!core.isOpen(payload.docId)) {
        requested.delete(id);
        return;
      }
      if (core.isReadOnly(payload.docId)) return;
      const locator = core.locatorOf(payload.docId);
      const existing = await findGraph(core.mcl, locator, payload.key);
      const graph = await ensureGraph(core.mcl, locator, ctx.i18n.t("graph.default"), defaultOrientation(), payload.key);
      if (!existing && payload.contextActor) await setGraphContext(core.mcl, locator, graph, payload.contextActor, false);
    } catch (error) {
      requested.delete(id);
      throw error;
    }
  });
  const sync = () => {
    if (disposed) return;
    for (const doc of docs?.model.get().documents ?? []) {
      if (!core.isOpen(doc.id)) continue;
      for (const view of doc.views.filter((view) => (view.typeId === "graph" || view.typeId === "scflow:graph"))) {
        const id = JSON.stringify([doc.id, view.key]);
        if (requested.has(id)) continue;
        requested.add(id);
        ctx.emit("scflow/graph.view.ensure", { docId: doc.id, key: view.key, contextActor: view.params?.contextActor }, { origin: "ui" });
      }
    }
  };
  // Document subscribers run while the shell publishes a prepared transaction.
  // Queue a new primary event after publication; never write in that phase.
  const schedule = () => {
    if (disposed || timer !== undefined) return;
    timer = setTimeout(() => { timer = undefined; sync(); }, 0);
  };
  const off = docs?.model.subscribe(schedule);
  schedule();
  return () => { disposed = true; if (timer !== undefined) clearTimeout(timer); off?.(); };
}

export async function activeGraph(core: CorePluginApi, docs: DocumentsApi | undefined, locator: string): Promise<string | null> {
  const doc = docs?.model.get().documents?.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
  return findGraph(core.mcl, locator, doc ? activeGraphViewKey(docs, doc.id) : undefined);
}