import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "@scfloworg/core-plugin-core";
import { ensureGraph, findGraph } from "scflow-graph-core";
import { defaultOrientation } from "./settings";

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
  ctx.registerHandler<{ docId: string; key: string }>("scflow/graph.view.ensure", async ({ payload }) => {
    if (!core.isOpen(payload.docId)) return;
    await ensureGraph(core.mcl, core.locatorOf(payload.docId), ctx.i18n.t("graph.default"), defaultOrientation(), payload.key);
  });
  const sync = () => {
    for (const doc of docs?.model.get().documents ?? []) {
      if (!core.isOpen(doc.id)) continue;
      for (const view of doc.views.filter((view) => (view.typeId === "graph" || view.typeId === "scflow:graph"))) {
        const id = JSON.stringify([doc.id, view.key]);
        if (requested.has(id)) continue;
        requested.add(id);
        ctx.emit("scflow/graph.view.ensure", { docId: doc.id, key: view.key });
      }
    }
  };
  const off = docs?.model.subscribe(sync);
  ctx.on?.<{ docId: string; key: string; typeId: string }>("documents/view.created", ({ payload }) => {
    if ((payload.typeId === "graph" || payload.typeId === "scflow:graph")) ctx.emit("scflow/graph.view.ensure", { docId: payload.docId, key: payload.key });
  });
  sync();
  return () => { off?.(); };
}

export async function activeGraph(core: CorePluginApi, docs: DocumentsApi | undefined, locator: string): Promise<string | null> {
  const doc = docs?.model.get().documents?.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
  return findGraph(core.mcl, locator, doc ? activeGraphViewKey(docs, doc.id) : undefined);
}