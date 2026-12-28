import type { DocumentsApi, PluginContext, ViewStateApi } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { findGraph } from "scflow-graph-core";
import { defaultOrientation } from "./settings";

/**
 * One detail zone with one tab: a graph opened from a graph takes the place of the one opened before it, else the
 * zone is made below the source group. A tab the user moved out of the zone is left alone. The tabs are moved only
 * after document publication.
 */
export function registerDetailGraphs(ctx: PluginContext, docs?: DocumentsApi) {
  // The tab of the zone of each document, and the group it was left in.
  const zones = new Map<string, { tabId: string; groupId: string | undefined }>();
  const isDetail = (docId: string, viewKey: unknown) => {
    const view = docs?.model.get().documents?.find((doc) => doc.id === docId)?.views?.find((entry) => entry.key === viewKey);
    return !!view && (view.typeId === "graph" || view.typeId === "scflow:graph") && !isNetworkView(view);
  };
  const later = (run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!disposed) run();
    }, 0);
    timers.add(timer);
  };
  const pending = new Map<string, { sourceTabId: string }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;
  const schedule = (docId: string, key: string, sourceTabId: string) =>
    later(() => ctx.emit("scflow/graph.detail.split", { docId, key, sourceTabId }, { origin: "ui" }));
  ctx.registerHandler<{ docId: string; key: string; sourceTabId: string }>("scflow/graph.detail.split", ({ payload }) => {
    const tabs = ctx.views.capture(payload.docId).tabs;
    const source = tabs.find((tab) => tab.id === payload.sourceTabId);
    const detail = tabs.find((tab) => tab.params?.viewKey === payload.key);
    if (!source?.groupId || !detail || detail.id === source.id) return;
    const zone = zones.get(payload.docId);
    // With nothing remembered (the application reloaded), an open detail graph is the zone.
    const previous = zone
      ? tabs.find((tab) => tab.id === zone.tabId && tab.groupId === zone.groupId)
      : tabs.find((tab) => tab.id !== detail.id && isDetail(payload.docId, tab.params?.viewKey));
    if (previous && previous.id !== detail.id) {
      if (detail.groupId !== previous.groupId) ctx.emit("shell/tab.move", { tabId: detail.id, groupId: previous.groupId });
      ctx.emit("shell/tab.close", { id: previous.id });
    } else {
      ctx.emit("shell/tab.split", { tabId: detail.id, groupId: source.groupId, direction: "bottom" });
    }
    // The shell names the group of a split: read it once the tab is there.
    later(() => {
      const placed = ctx.views.capture(payload.docId).tabs.find((tab) => tab.id === detail.id);
      if (placed) zones.set(payload.docId, { tabId: placed.id, groupId: placed.groupId });
    });
  });
  ctx.on<{ docId: string; key: string; typeId: string }>("documents/view.created", ({ payload }) => {
    const request = pending.get(payload.docId);
    if (!request || !["graph", "scflow:graph"].includes(payload.typeId)) return;
    pending.delete(payload.docId);
    schedule(payload.docId, payload.key, request.sourceTabId);
  });
  return {
    /** Opens the graph of an actor, of a route or of a product: its tab when it has one, else a new view for `page` (an actor id, a route or an item), whose graph is made at once. */
    open(docId: string, page: string | { itemId: string } | { routeId: string }, sourceTabId: string | undefined, existingKey?: string) {
      if (existingKey) {
        // A graph already in a tab only takes the focus, where it is.
        const shown = !!ctx.views?.capture(docId).tabs.some((tab) => tab.params?.viewKey === existingKey);
        ctx.emit("documents/view.open", { docId, key: existingKey });
        if (sourceTabId && !shown) schedule(docId, existingKey, sourceTabId);
      } else {
        if (sourceTabId) pending.set(docId, { sourceTabId });
        ctx.emit("documents/view.create", { docId, typeId: "graph", params: typeof page === "string" ? { contextActor: page } : "routeId" in page ? { contextRoute: page.routeId } : page });
      }
    },
    dispose() {
      disposed = true;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      pending.clear();
      zones.clear();
    },
  };
}

/** Tab icon of each kind of detail graph: it says the kind, not the type of the object. */
export const DETAIL_ICONS = {
  actor: { name: "factory", color: "#4f46e5" },
  item: { name: "package", color: "#d97706" },
  route: { name: "truck", color: "#16a34a" },
} as const;

/**
 * Gives the tab of a detail graph the icon of its kind, once per view. The event is deferred: the caller may run
 * while a shell transaction is being published.
 */
export function registerDetailIcons(ctx: PluginContext) {
  const sent = new Map<string, keyof typeof DETAIL_ICONS>();
  ctx.on<{ docId: string; key: string }>("documents/view.created", ({ payload }) => void sent.delete(JSON.stringify([payload.docId, payload.key])));
  // A closed document loses its icons: they are sent again when it is reopened.
  ctx.on<{ docId: string }>("documents/closed", ({ payload }) => {
    for (const id of [...sent.keys()]) if (JSON.parse(id)[0] === payload.docId) sent.delete(id);
  });
  return (docId: string, key: string, kind: keyof typeof DETAIL_ICONS) => {
    const id = JSON.stringify([docId, key]);
    if (sent.get(id) === kind) return;
    sent.set(id, kind);
    setTimeout(() => ctx.emit("documents/view.setIcon", { docId, key, icon: DETAIL_ICONS[kind] }, { origin: "ui" }), 0);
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

/** A graph of the network: a view that names no actor, route or product. */
const isNetworkView = (view: { typeId: string; params?: Record<string, unknown> }) =>
  (view.typeId === "graph" || view.typeId === "scflow:graph") && !view.params?.contextActor && !view.params?.contextRoute && !view.params?.itemId;

/**
 * Follows the selected graph, to remember the last graph of the network of each document. Returns the graph that
 * receives what the actions create: that one, even when a graph of an actor, route or product is active; those
 * follow the model by themselves.
 */
export function trackNetworkGraph(docs: DocumentsApi | undefined, views?: ViewStateApi): (docId: string) => string | undefined {
  const last = new Map<string, string>();
  const note = () => {
    const model = docs?.model.get();
    for (const doc of model?.documents ?? []) {
      const key = model?.activeViewKey?.[doc.id];
      if (doc.views?.some((view) => view.key === key && isNetworkView(view))) last.set(doc.id, key!);
    }
  };
  docs?.model.subscribe(note);
  note();
  return (docId) => {
    note();
    const network = (docs?.model.get().documents?.find((doc) => doc.id === docId)?.views ?? []).filter(isNetworkView);
    const known = (key: string | undefined) => network.find((view) => view.key === key)?.key;
    return known(last.get(docId)) ?? known(activeGraphViewKey(docs, docId, views)) ?? network[0]?.key;
  };
}

/** Creation is an event handler, never a side effect of reading a binding. */
export function registerGraphViews(ctx: PluginContext, core: CorePluginApi, docs: DocumentsApi | undefined): () => void {
  const requested = new Set<string>();
  // A new view may take the key of a deleted one: it is prepared again, with a graph of its own.
  const created = new Set<string>();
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
        const replace = created.delete(id);
        // The user did not ask for this change: it stays out of the undo history.
        const contextActor = view.params?.contextActor;
        const contextRoute = view.params?.contextRoute;
        // A view created for a product names its item.
        const itemId = view.params?.itemId;
        void core.ensureModule(doc.id, "scflow:graph").then(async () => {
          // A view opened on an actor or a route is its graph; a view made otherwise is a graph of the network.
          const actor = contextActor ? String(contextActor) : undefined;
          return core.runOutsideHistory(doc.id, "graph/ensure_graph", {
            view_key: view.key,
            name: ctx.i18n.t("graph.default"),
            orientation: defaultOrientation(),
            ...(actor ? { actor } : {}),
            ...(contextRoute ? { route: String(contextRoute) } : {}),
            ...(itemId ? { items: [String(itemId)] } : {}),
            ...(replace ? { replace } : {}),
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
  ctx.on<{ docId: string; key: string; typeId: string }>("documents/view.created", ({ payload }) => {
    if (!["graph", "scflow:graph"].includes(payload.typeId)) return;
    const id = JSON.stringify([payload.docId, payload.key]);
    requested.delete(id);
    created.add(id);
    schedule();
  });
  const off = docs?.model.subscribe(schedule);
  schedule();
  return () => { disposed = true; if (timer !== undefined) clearTimeout(timer); off?.(); };
}

export async function activeGraph(core: CorePluginApi, docs: DocumentsApi | undefined, locator: string, views?: ViewStateApi): Promise<string | null> {
  const doc = docs?.model.get().documents?.find((entry) => core.isOpen(entry.id) && core.locatorOf(entry.id) === locator);
  return findGraph(core.mcl, locator, doc ? activeGraphViewKey(docs, doc.id, views) : undefined);
}
