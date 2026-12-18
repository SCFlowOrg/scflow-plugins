import type { DocumentsApi, PluginContext, ViewStateApi } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { findGraph } from "scflow-graph-core";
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

/**
 * The graph that receives creations: the active open graph tab first, then the
 * document's active view if its tab is still open, then any open graph tab.
 * Closing a tab keeps the view in the document, so closed graphs never win
 * while another graph tab is open.
 */
export function activeGraphViewKey(docs: DocumentsApi | undefined, docId: string, views?: ViewStateApi): string | undefined {
  const model = docs?.model.get();
  const key = model?.activeViewKey?.[docId];
  const docViews = model?.documents?.find((doc) => doc.id === docId)?.views ?? [];
  const graphs = docViews.filter((view) => (view.typeId === "graph" || view.typeId === "scflow:graph"));
  const graphKeys = new Set(graphs.map((view) => view.key));
  let tabs: { viewKey: string; active: boolean }[] = [];
  try {
    tabs = (views?.capture(docId).tabs ?? []).flatMap((tab) => {
      const viewKey = tab.params?.viewKey;
      return typeof viewKey === "string" && graphKeys.has(viewKey) ? [{ viewKey, active: !!tab.active }] : [];
    });
  } catch { tabs = []; }
  if (tabs.length) {
    const open = new Set(tabs.map((tab) => tab.viewKey));
    if (key && open.has(key)) return key;
    return tabs.find((tab) => tab.active)?.viewKey ?? tabs[0]?.viewKey;
  }
  return graphs.find((view) => view.key === key)?.key ?? graphs[0]?.key;
}

/** Creation is an event handler, never a side effect of reading a binding. */
export function registerGraphViews(ctx: PluginContext, core: CorePluginApi, docs: DocumentsApi | undefined): () => void {
  const requested = new Set<string>();
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    if (disposed) return;
    for (const doc of docs?.model.get().documents ?? []) {
      if (!core.isOpen(doc.id)) continue;
      for (const view of doc.views.filter((view) => (view.typeId === "graph" || view.typeId === "scflow:graph"))) {
        const id = JSON.stringify([doc.id, view.key]);
        if (requested.has(id)) continue;
        requested.add(id);
        // The user did not ask for this change: it stays out of the undo history.
        const contextActor = view.params?.contextActor;
        void core.ensureModule(doc.id, "scflow:graph").then(async () => {
          // The page of an actor is its interior, which the actor gets when it has none yet.
          const interior = contextActor ? await interiorOf(core, doc.id, String(contextActor)) : undefined;
          return core.runOutsideHistory(doc.id, "graph/ensure_graph", {
            view_key: view.key,
            name: ctx.i18n.t("graph.default"),
            orientation: defaultOrientation(),
            ...(interior ? { scope: interior } : {}),
          });
        }).catch((error) => {
          console.error("[scflow] the graph of a view could not be prepared", error);
          requested.delete(id);
        });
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

export async function activeGraph(core: CorePluginApi, docs: DocumentsApi | undefined, locator: string, views?: ViewStateApi): Promise<string | null> {
  const doc = docs?.model.get().documents?.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
  return findGraph(core.mcl, locator, doc ? activeGraphViewKey(docs, doc.id, views) : undefined);
}

/** The interior of an actor, created with the name of the actor when it has none. */
async function interiorOf(core: CorePluginApi, docId: string, actorId: string): Promise<string | undefined> {
  const locator = core.locatorOf(docId);
  const read = async (schema: string, filters: Record<string, unknown>) => (await core.mcl.runCommand(locator, { kind: "query", schema, filters })).after as Record<string, unknown>[];
  const [actor] = await read("scflow.actor", { id: actorId });
  if (!actor) return undefined;
  const [existing] = await read("scflow.scope", { owner_actor: actorId });
  if (existing) return String(existing.id);
  await core.runOutsideHistory(docId, "scflow/create_scope", { name: actor.name, owner_actor: actorId });
  const [created] = await read("scflow.scope", { owner_actor: actorId });
  return created ? String(created.id) : undefined;
}
