/**
 * Grouped edges and routes in a SCFLOW graph: their property panel sections,
 * the expand button and the context menu of their edges, and the handlers:
 * expand or collapse, turn a group into a route, put flows on a route or take
 * them off, open one flow from the flow table. The projection and the writes
 * live in scflow-graph-core; this file only binds them.
 */
import type { DialogService, PluginContext, TableRow } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { createRouteFromGroup, edgeFlowRows, inspectRoute, refId, setEdgeExpanded, setFlowsRoute, visualEdgeOf, type GraphEdgeView, type GraphNodeView } from "scflow-graph-core";
import { graphViewKey } from "./graphViews";

export const FLOW_GROUP_SELECTION = "scflow:flow_group";
export const ROUTE_VIEW_SELECTION = "scflow:route_view";
export const ROUTE_SELECTION = "core-plugin:route";
const FLOW_SELECTION = "core-plugin:flow";

type Row = Record<string, unknown>;
type Selection = { kind: string; ids: string[]; context?: Row };
type FormContext = Row & { selection?: Selection; context?: Row & { selection?: Selection } };

export interface EdgeGroupDeps {
  docOf(source: unknown): string | null;
  keyOf(source: unknown): string;
  edgesOf(key: string): GraphEdgeView[];
  nodesOf(key: string): GraphNodeView[];
  graphOf(docId: string, source: unknown): Promise<string | null>;
  refresh(docId: string): Promise<void>;
  subscribe(listener: () => void): () => void;
  /** Tells the bindings to read again. */
  notify(): void;
}

const selectionOf = (context: unknown): Selection | undefined => {
  const c = (context ?? {}) as FormContext;
  return c.selection ?? c.context?.selection;
};

/** Bindings to merge into the plugin's `ctx.ui.define`, after registering the handlers. */
export function registerEdgeGroups(ctx: PluginContext, core: CorePluginApi, deps: EdgeGroupDeps) {
  const t = (key: string) => ctx.i18n.t(key);
  const locale = () => ctx.i18n.locale;
  const pick = (map: unknown) => {
    if (typeof map === "string") return map;
    if (!map || typeof map !== "object") return "";
    const m = map as Record<string, string>;
    return m[locale()] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
  };

  // Modes and routes of each document, read in the background: form fields are read synchronously.
  const catalog = new Map<string, { types: Row[]; routes: Row[] }>();
  const loadCatalog = async (docId: string, attempt = 0): Promise<void> => {
    if (!core.isOpen(docId)) { catalog.delete(docId); return; }
    const locator = core.locatorOf(docId);
    try {
      const [types, routes] = await Promise.all([
        core.mcl.runCommand(locator, { kind: "query", schema: "scflow.mode" } as never),
        core.mcl.runCommand(locator, { kind: "query", schema: "scflow.route" } as never),
      ]);
      catalog.set(docId, { types: [...types.after] as Row[], routes: [...routes.after] as Row[] });
      deps.notify();
    } catch {
      // Refused while a shell transaction is prepared: retry shortly, never cache the failure.
      if (attempt < 10) setTimeout(() => void loadCatalog(docId, attempt + 1), 50 * (attempt + 1));
    }
  };
  const offCatalog = core.onChange(null, (docId) => void loadCatalog(docId));
  /** Modes of a domain ("" = every domain), and the routes of those types. */
  const routesOfDomain = (docId: string, domain: string) => {
    const entry = catalog.get(docId);
    if (!entry) void loadCatalog(docId);
    const types = (entry?.types ?? []).filter((type) => !domain || type.domain === domain);
    const typeIds = new Set(types.map((type) => String(type.id)));
    return { types, routes: (entry?.routes ?? []).filter((m) => typeIds.has(refId(m.mode) ?? "")) };
  };

  /** The group views of a selection, from the graph view the selection came from. */
  const viewsOf = (selection: Selection | undefined, kind: "flow_group" | "route_leg") => {
    if (!selection?.context) return { docId: null, key: "", views: [] as GraphEdgeView[] };
    const docId = deps.docOf(selection.context);
    const key = deps.keyOf(selection.context);
    const all = docId ? deps.edgesOf(key) : [];
    const ids = new Set(selection.ids);
    const views = kind === "flow_group" ? all.filter((e) => e.kind === "flow_group" && ids.has(e.id)) : all.filter((e) => e.kind === "route_leg" && ids.has(e.routeId ?? ""));
    return { docId, key, views, all };
  };

  // Same reference while unchanged, or the shell re-renders forever.
  const memo = new Map<string, { key: string; value: unknown }>();
  const stable = <T>(id: string, value: T): T => {
    const key = JSON.stringify(value);
    const previous = memo.get(id);
    if (previous && previous.key === key) return previous.value as T;
    memo.set(id, { key, value });
    return value;
  };

  const flowColumns = (withLeadTimes: boolean) => [
    { key: "direction", type: "text", title: "edgeGroup.direction", order: 10 },
    { key: "item", type: "text", title: "edgeGroup.item", order: 20 },
    ...(withLeadTimes ? [
      { key: "lead_time", type: "text", title: "route_stop.lead_time", order: 40 },
      { key: "reverse_lead_time", type: "text", title: "route_stop.reverse_lead_time", order: 50 },
    ] : []),
  ];

  const values = {
    flowGroupValues: {
      subscribe: deps.subscribe,
      get: (context: unknown) => {
        const selection = selectionOf(context);
        const { docId, key, views } = viewsOf(selection, "flow_group");
        if (!docId) return stable("flowGroupValues", null);
        const label = new Map(deps.nodesOf(key).map((n) => [n.id, n.label]));
        return stable("flowGroupValues", views.map((v) => ({
          id: v.id,
          ends: `${label.get(v.source) ?? ""} ${v.bidirectional ? "↔" : "→"} ${label.get(v.target) ?? ""}`,
          domain: v.domain ? t(`flow_domain.${v.domain}`) : t("edgeGroup.noDomain"),
          count: String(v.flowIds?.length ?? 0),
          expanded: v.expanded === true,
          create_route: "",
          route: "",
        })));
      },
    },
    routeViewValues: {
      subscribe: deps.subscribe,
      get: (context: unknown) => {
        const selection = selectionOf(context);
        const { docId, views } = viewsOf(selection, "route_leg");
        if (!docId || !selection) return stable("routeViewValues", null);
        return stable("routeViewValues", selection.ids.map((id) => {
          const legs = views.filter((v) => v.routeId === id);
          return { id, expanded: legs.some((v) => v.expanded), legs: String(legs.length) };
        }));
      },
    },
  };

  // Modes and routes of the group's domain, shown by name (`translate: false`).
  const flowGroupFields = (context: unknown) => {
    const { docId, views } = viewsOf(selectionOf(context), "flow_group");
    const domain = views[0]?.domain ?? "";
    const { types, routes } = docId ? routesOfDomain(docId, domain) : { types: [], routes: [] };
    const none = { value: "", label: "—" };
    return stable(`flowGroupFields:${docId}:${domain}`, [
      { key: "ends", type: "text", label: "edgeGroup.ends", readonly: true, order: 10 },
      { key: "domain", type: "text", label: "edgeGroup.domain", readonly: true, order: 20 },
      { key: "count", type: "text", label: "edgeGroup.count", readonly: true, order: 25 },
      { key: "expanded", type: "boolean", label: "edgeGroup.expanded", order: 30 },
      { key: "create_route", type: "enum", label: "edgeGroup.createRoute", description: "edgeGroup.createRouteHelp", multi: false, order: 40,
        config: { translate: false, options: [none, ...types.map((type) => ({ value: String(type.id), label: pick(type.name) }))] } },
      { key: "route", type: "enum", label: "edgeGroup.setRoute", description: "edgeGroup.setRouteHelp", multi: false, order: 50,
        config: { translate: false, options: [none, ...routes.map((m) => ({ value: String(m.id), label: pick(m.name) }))] } },
      { key: "flows", type: "table", label: "edgeGroup.flows", multi: false, order: 60,
        config: { rows: { ref: "flowGroupFlows" }, columns: flowColumns(false), selectEvent: "scflow/edgeFlows.open", emptyText: "edgeGroup.empty" } },
    ]);
  };
  const fields = {
    routeViewFields: [
      { key: "legs", type: "text", label: "routeView.legs", readonly: true, order: 10 },
      { key: "expanded", type: "boolean", label: "edgeGroup.expanded", order: 20 },
      { key: "flows", type: "table", label: "routeView.flows", description: "routeView.flowsHelp", multi: false, order: 30,
        config: { rows: { ref: "routeFlows" }, columns: flowColumns(true), selectEvent: "scflow/edgeFlows.open", deletable: true, deleteEvent: "scflow/routeFlows.remove", emptyText: "routeView.empty" } },
    ],
  };

  const tables = {
    flowGroupFlows: {
      async getRows(request: { offset: number; limit: number }, context: unknown) {
        const { docId, views } = viewsOf(selectionOf(context), "flow_group");
        if (!docId) return { rows: [], total: 0 };
        const rows = await edgeFlowRows(core.mcl, core.locatorOf(docId), [...new Set(views.flatMap((v) => v.flowIds ?? []))], locale());
        return { rows: rows.slice(request.offset, request.offset + request.limit) as TableRow[], total: rows.length };
      },
      subscribe: deps.subscribe,
    },
    routeFlows: {
      async getRows(request: { offset: number; limit: number }, context: unknown) {
        const selection = selectionOf(context);
        const docId = selection?.context ? deps.docOf(selection.context) : null;
        const routeId = selection?.ids.length === 1 ? selection.ids[0] : undefined;
        if (!docId || !routeId) return { rows: [], total: 0 };
        const locator = core.locatorOf(docId);
        const info = await inspectRoute(core.mcl, locator, routeId);
        const leads = new Map(info.lead_times.map((l) => [l.id, l]));
        const rows = await edgeFlowRows(core.mcl, locator, info.flows, locale(), leads);
        return { rows: rows.slice(request.offset, request.offset + request.limit) as TableRow[], total: rows.length };
      },
      subscribe: deps.subscribe,
    },
  };

  /** The selection entry of a kind, wherever the graph published it. */
  const currentEntry = (kind: string): Selection | undefined =>
    (ctx.selection.currentAll.get() as Selection[]).find((e) => e.kind === kind);
  /** The scope of the graph tab a selection came from. */
  const scopeOf = (entry: Selection | undefined) => ({ tabId: entry?.context?.tabId, context: { tabId: entry?.context?.tabId } });
  const report = async (dialogs: DialogService | undefined, error: unknown) => {
    const message = String((error as Error)?.message ?? error);
    if (dialogs) await dialogs.choose({ title: t("edgeGroup.refused"), message, choices: [{ id: "ok", label: t("edgeGroup.ok") }] });
    else throw error;
  };
  const selectRoute = (entry: Selection | undefined, docId: string, routeId: string) => {
    ctx.selection.set(scopeOf(entry) as never, [
      { kind: ROUTE_SELECTION, ids: [routeId], context: { docId, schema: "scflow.route" } },
      { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context: { ...(entry?.context ?? {}), docId, graphEdgeIds: [] } },
    ]);
  };

  ctx.registerHandler<Row & { key?: string; value?: unknown }>("scflow/flowGroup.set", async ({ payload, services }) => {
    const entry = currentEntry(FLOW_GROUP_SELECTION);
    const { docId, key, views, all } = viewsOf(entry, "flow_group");
    if (!docId || !views.length || core.isReadOnly(docId)) return;
    const locator = core.locatorOf(docId);
    const flowIds = [...new Set(views.flatMap((v) => v.flowIds ?? []))];
    try {
      if (payload.key === "expanded" && typeof payload.value === "boolean") {
        const graphId = await deps.graphOf(docId, entry!.context);
        if (!graphId) return;
        for (const view of views) await setEdgeExpanded(core.mcl, locator, graphId, view, payload.value, all ?? []);
        await deps.refresh(docId);
        // The group may have got its record: keep it selected under its new id.
        const sets = new Set(views.map((v) => [...(v.flowIds ?? [])].sort().join()));
        const next = deps.edgesOf(key).filter((e) => e.kind === "flow_group" && sets.has([...(e.flowIds ?? [])].sort().join()));
        const others = (ctx.selection.currentAll.get() as Selection[]).filter((e) => e.kind !== FLOW_GROUP_SELECTION && e.kind !== "core-plugin:graph_edge");
        const records = next.flatMap((e) => e.recordId ? [e.recordId] : []);
        ctx.selection.set(scopeOf(entry) as never, [
          ...others,
          { kind: FLOW_GROUP_SELECTION, ids: next.map((e) => e.id), context: { ...entry!.context, graphEdgeIds: next.map((e) => e.id) } },
          ...(records.length ? [{ kind: "core-plugin:graph_edge", ids: records, context: { docId, schema: "graph.graph_edge", graphEdgeIds: next.map((e) => e.id) } }] : []),
        ]);
      } else if (payload.key === "create_route" && typeof payload.value === "string" && payload.value) {
        const routeId = await createRouteFromGroup(core.mcl, locator, flowIds, payload.value, locale());
        await deps.refresh(docId);
        selectRoute(entry, docId, routeId);
      } else if (payload.key === "route" && typeof payload.value === "string" && payload.value) {
        await setFlowsRoute(core.mcl, locator, flowIds, payload.value);
        await deps.refresh(docId);
        selectRoute(entry, docId, payload.value);
      }
    } catch (error) {
      await deps.refresh(docId).catch(() => undefined);
      await report(services.dialogs, error);
    }
  });

  ctx.registerHandler<Row & { key?: string; value?: unknown }>("scflow/routeView.set", async ({ payload }) => {
    const entry = currentEntry(ROUTE_VIEW_SELECTION);
    const { docId, views, all } = viewsOf(entry, "route_leg");
    if (!docId || payload.key !== "expanded" || typeof payload.value !== "boolean" || core.isReadOnly(docId)) return;
    const graphId = await deps.graphOf(docId, entry!.context);
    const first = views[0];
    if (!graphId || !first) return;
    await setEdgeExpanded(core.mcl, core.locatorOf(docId), graphId, first, payload.value, all ?? []);
    await deps.refresh(docId);
  });

  // A row of a flow table opens that flow in the properties panel.
  ctx.registerHandler<Row & { rowId?: string; rowIds?: string[] }>("scflow/edgeFlows.open", ({ payload }) => {
    const entry = currentEntry(FLOW_GROUP_SELECTION) ?? currentEntry(ROUTE_VIEW_SELECTION);
    const docId = entry?.context ? deps.docOf(entry.context) : null;
    const ids = payload.rowIds?.length ? payload.rowIds : payload.rowId ? [payload.rowId] : [];
    if (!docId || !ids.length) return;
    ctx.selection.set(scopeOf(entry) as never, { kind: FLOW_SELECTION, ids, context: { docId, schema: "scflow.flow" } });
  });

  // Deleting rows of the flow table of a route takes those flows off the route; they are kept.
  ctx.registerHandler<Row & { rowIds?: string[] }>("scflow/routeFlows.remove", async ({ payload, services }) => {
    const entry = currentEntry(ROUTE_VIEW_SELECTION);
    const docId = entry?.context ? deps.docOf(entry.context) : null;
    if (!docId || !payload.rowIds?.length || core.isReadOnly(docId)) return;
    try {
      await setFlowsRoute(core.mcl, core.locatorOf(docId), payload.rowIds, null);
    } catch (error) {
      await report(services.dialogs, error);
    }
    await deps.refresh(docId);
  });

  // ---- expand button and context menu of an edge ---------------------------
  type EdgePayload = Row & { edgeId?: string; edgeIds?: string[]; expanded?: boolean; tabId?: string; context?: Row };
  /** The edge under a canvas gesture, its group or route, and their graph view. */
  const edgeAt = (payload: EdgePayload | undefined) => {
    const docId = payload ? deps.docOf(payload) : null;
    if (!docId || !payload?.edgeId) return null;
    const key = deps.keyOf(payload);
    const all = deps.edgesOf(key);
    const edge = all.find((e) => e.id === payload.edgeId);
    return edge ? { docId, key, all, edge, visual: visualEdgeOf(all, edge.id) } : null;
  };
  const toggle = async (payload: EdgePayload, expanded?: boolean) => {
    const at = edgeAt(payload);
    if (!at?.visual || core.isReadOnly(at.docId)) return;
    const graphId = await deps.graphOf(at.docId, payload);
    if (!graphId) return;
    await setEdgeExpanded(core.mcl, core.locatorOf(at.docId), graphId, at.visual, expanded ?? !at.visual.expanded, at.all);
    await deps.refresh(at.docId);
  };
  // The +n / − button drawn on a group, the first leg of a route, or the first flow of an expanded one.
  ctx.registerHandler<EdgePayload>("scflow/graph.edge.toggle", ({ payload }) => toggle(payload, typeof payload.expanded === "boolean" ? payload.expanded : undefined));
  ctx.registerHandler<EdgePayload>("scflow/edgeMenu.expand", ({ payload }) => toggle(payload));
  ctx.registerHandler<EdgePayload>("scflow/edgeMenu.createRoute", async ({ payload, services }) => {
    const at = edgeAt(payload);
    const group = at?.visual?.kind === "flow_group" ? at.visual : undefined;
    if (!at || !group || core.isReadOnly(at.docId)) return;
    await loadCatalog(at.docId);
    const { types } = routesOfDomain(at.docId, group.domain ?? "");
    const choice = types.length === 1 && !services.dialogs ? String(types[0]!.id) : await services.dialogs?.choose({
      title: t("edgeGroup.createRoute"),
      message: types.length ? t("edgeGroup.createRouteHelp") : t("edgeMenu.noMode"),
      choices: [...types.map((type) => ({ id: String(type.id), label: pick(type.name) })), { id: "", label: t("delete.cancel"), variant: "outline" as const }],
    });
    if (!choice) return;
    try {
      const routeId = await createRouteFromGroup(core.mcl, core.locatorOf(at.docId), group.flowIds ?? [], choice, locale());
      await deps.refresh(at.docId);
      const tabId = payload.tabId ?? (payload.context?.tabId as string | undefined);
      const context = { docId: at.docId, params: { docId: at.docId, viewKey: graphViewKey(payload) }, tabId, graphEdgeIds: [] };
      ctx.selection.set({ tabId, context: { tabId } } as never, [
        { kind: ROUTE_SELECTION, ids: [routeId], context: { docId: at.docId, schema: "scflow.route" } },
        { kind: ROUTE_VIEW_SELECTION, ids: [routeId], context },
      ]);
    } catch (error) {
      await deps.refresh(at.docId).catch(() => undefined);
      await report(services.dialogs, error);
    }
  });
  ctx.registerHandler<EdgePayload>("scflow/edgeMenu.leaveRoute", async ({ payload, services }) => {
    const at = edgeAt(payload);
    if (!at || at.edge.kind !== "flow" || !at.edge.routeId || !at.edge.flowId || core.isReadOnly(at.docId)) return;
    try {
      await setFlowsRoute(core.mcl, core.locatorOf(at.docId), [at.edge.flowId], null);
    } catch (error) {
      await report(services.dialogs, error);
    }
    await deps.refresh(at.docId);
  });
  const states = {
    edgeExpandState: {
      subscribe: deps.subscribe,
      get: (context: unknown) => {
        if (!(context as EdgePayload)?.edgeId) return { visible: true };
        const visual = edgeAt(context as EdgePayload)?.visual;
        return { visible: !!visual, checked: visual?.expanded === true };
      },
    },
    edgeCreateRouteState: {
      subscribe: deps.subscribe,
      get: (context: unknown) => ({ visible: !(context as EdgePayload)?.edgeId || edgeAt(context as EdgePayload)?.visual?.kind === "flow_group" }),
    },
    edgeLeaveRouteState: {
      subscribe: deps.subscribe,
      get: (context: unknown) => {
        if (!(context as EdgePayload)?.edgeId) return { visible: true };
        const edge = edgeAt(context as EdgePayload)?.edge;
        return { visible: edge?.kind === "flow" && !!edge.routeId };
      },
    },
  };

  return {
    values: {
      ...values,
      flowGroupFields: { subscribe: deps.subscribe, get: flowGroupFields },
      routeViewFields: { subscribe: deps.subscribe, get: () => fields.routeViewFields },
    },
    tables,
    states,
    dispose: () => { offCatalog?.(); },
  };
}
