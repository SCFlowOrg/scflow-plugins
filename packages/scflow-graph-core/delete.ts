/**
 * Deletion from the graph or the selection: resolves what the user picked to
 * scflow-core delete targets, summarises the impact for a confirmation dialog
 * and runs the cascading delete actions. Pure helpers plus one executor; no
 * kernel, no React.
 */
import type { MclAccess } from "@scfloworg/core";
import type { DeleteImpactResult } from "@scfloworg/module-scflow-core";
import { executeModelAction, readWithEnds } from "./modelActions";
import type { GraphEdgeView, GraphNodeView } from "./index";

export type DeleteSchema =
  | "actor" | "actor_type" | "scope" | "item" | "item_type"
  | "flow" | "conversion" | "transformation" | "transformation_type" | "item_at_actor"
  | "route" | "route_type" | "flow_type";

export interface DeleteTarget { schema: DeleteSchema; ref: string }

const DELETE_ACTION: Record<DeleteSchema, { id: string; param: string }> = {
  flow: { id: "scflow/delete_flow", param: "id" },
  conversion: { id: "scflow/delete_conversion", param: "id" },
  item_at_actor: { id: "scflow/release_held_item", param: "id" },
  transformation: { id: "scflow/delete_transformation", param: "id" },
  item: { id: "scflow/delete_item", param: "id" },
  actor: { id: "scflow/delete_actor", param: "id" },
  transformation_type: { id: "scflow/delete_transformation_type", param: "id" },
  item_type: { id: "scflow/delete_item_type", param: "id" },
  actor_type: { id: "scflow/delete_actor_type", param: "id" },
  scope: { id: "scflow/delete_scope", param: "id" },
  // Cascade keeps the flows of a route and clears their route.
  route: { id: "scflow/delete_route", param: "id" },
  route_type: { id: "scflow/delete_route_type", param: "id" },
  // The flows of a deleted type are kept, without a type.
  flow_type: { id: "scflow/delete_flow_type", param: "id" },
};
/** Schemas that scflow/inspect_delete_impact does not take: their impact is computed here. */
const ROUTE_SCHEMAS = new Set<DeleteSchema>(["route", "route_type"]);
/** Narrow entities first, so a wider cascade never deletes a later target. */
const ORDER: DeleteSchema[] = ["flow", "conversion", "item_at_actor", "transformation", "item", "actor", "transformation_type", "item_type", "actor_type", "scope", "route", "route_type", "flow_type"];

function dedupe(targets: DeleteTarget[]): DeleteTarget[] {
  const seen = new Set<string>();
  return targets.filter((t) => {
    const key = `${t.schema}/${t.ref}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Model targets of selected graph nodes and edges; containment/transformation edges have none. */
export function targetsFromGraph(nodes: GraphNodeView[], edges: GraphEdgeView[], nodeIds: string[], edgeIds: string[]): DeleteTarget[] {
  const byNode = new Map(nodes.map((n) => [n.id, n]));
  const byEdge = new Map(edges.map((e) => [e.id, e]));
  const out: DeleteTarget[] = [];
  for (const id of nodeIds) {
    const n = byNode.get(id);
    if (!n) continue;
    if (n.kind === "actor" && n.actorId) out.push({ schema: "actor", ref: n.actorId });
    else if (n.itemAtActorId) out.push({ schema: "item_at_actor", ref: n.itemAtActorId });
    else if (n.transformationId) out.push({ schema: "transformation", ref: n.transformationId });
  }
  for (const id of edgeIds) {
    const e = byEdge.get(id);
    if (e?.kind === "flow" && e.flowId) out.push({ schema: "flow", ref: e.flowId });
    // A grouped edge stands for its flows, a leg for its route (its flows are kept).
    else if (e?.kind === "flow_group") for (const ref of e.flowIds ?? []) out.push({ schema: "flow", ref });
    else if (e?.kind === "route_leg" && e.routeId) out.push({ schema: "route", ref: e.routeId });
    else if (e?.kind === "conversion" && e.conversionId) out.push({ schema: "conversion", ref: e.conversionId });
  }
  return dedupe(out);
}

const SELECTION_SCHEMAS = new Set<string>(Object.keys(DELETE_ACTION));

/**
 * Model targets of shell selection entries (`core-plugin:<schema>`). A held
 * item selected together with its item record deletes the presence only.
 */
export function targetsFromSelection(entries: Array<{ kind: string; ids: string[] }>): DeleteTarget[] {
  const schemaOf = (kind: string) => kind.startsWith("core-plugin:") ? kind.slice("core-plugin:".length) : "";
  const hasHeld = entries.some((e) => schemaOf(e.kind) === "item_at_actor" && e.ids.length > 0);
  const out: DeleteTarget[] = [];
  for (const entry of entries) {
    const schema = schemaOf(entry.kind);
    if (!SELECTION_SCHEMAS.has(schema) || (schema === "item" && hasHeld)) continue;
    for (const ref of entry.ids) out.push({ schema: schema as DeleteSchema, ref });
  }
  return dedupe(out);
}

/** One line per non-empty consequence, as i18n key + count. */
export function impactLines(impact: GraphDeleteImpact): Array<{ key: string; count: number }> {
  const c = impact.counts;
  return ([
    ["delete.impact.routes", impact.routes?.deleted ?? 0],
    ["delete.impact.routeStops", (c as { routeStops?: number }).routeStops ?? 0],
    ["delete.impact.flowsOffRoute", impact.routes?.flowsOffRoute ?? 0],
    ["delete.impact.actors", c.actors],
    ["delete.impact.flows", c.flows],
    ["delete.impact.items", c.items],
    ["delete.impact.heldItems", c.heldItems],
    ["delete.impact.transformations", c.transformations],
    ["delete.impact.transformationLines", c.transformationLines],
    ["delete.impact.notes", c.notes],
  ] as Array<[string, number]>).filter(([, n]) => n > 0).map(([key, count]) => ({ key, count }));
}

/** The impact of scflow-core, plus what deleting routes and route types does. */
export interface GraphDeleteImpact extends DeleteImpactResult {
  routes?: { deleted: number; flowsOffRoute: number };
}

type Row = Record<string, unknown>;
const refOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).id ?? "") : "");
const nameOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String(Object.values(v as Row).find((x) => typeof x === "string" && x) ?? "") : "");

export async function inspectDelete(mcl: MclAccess, locator: string, targets: DeleteTarget[]): Promise<GraphDeleteImpact> {
  const core = targets.filter((t) => !ROUTE_SCHEMAS.has(t.schema));
  const routeTargets = targets.filter((t) => ROUTE_SCHEMAS.has(t.schema));
  const empty = (): GraphDeleteImpact => ({ targets: [], counts: { actors: 0, flows: 0, items: 0, heldItems: 0, transformations: 0, transformationLines: 0, notes: 0 } } as unknown as GraphDeleteImpact);
  const impact: GraphDeleteImpact = core.length ? await executeModelAction<GraphDeleteImpact>(mcl, locator, "scflow/inspect_delete_impact", { targets: core }) : empty();
  if (!routeTargets.length) return impact;
  const query = async (schema: string) => readWithEnds(mcl, locator, { kind: "query", schema }, [...(await mcl.runCommand(locator, { kind: "query", schema } as never)).after] as Row[]);
  const [routes, types, flows, stops] = await Promise.all([query("scflow.route"), query("scflow.route_type"), query("scflow.flow"), query("scflow.route_stop")]);
  const doomed = new Set<string>();
  for (const t of routeTargets) {
    if (t.schema === "route") { const m = routes.find((x) => x.id === t.ref || nameOf(x.name) === t.ref); if (m) doomed.add(String(m.id)); }
    else { const type = types.find((x) => x.id === t.ref || nameOf(x.name) === t.ref); for (const m of routes) if (type && refOf(m.route_type) === type.id) doomed.add(String(m.id)); }
  }
  const deletedFlows = new Set(core.filter((t) => t.schema === "flow").map((t) => t.ref));
  const labels = routeTargets.map((t) => {
    const row = (t.schema === "route" ? routes : types).find((x) => x.id === t.ref || nameOf(x.name) === t.ref);
    return { schema: t.schema, id: String(row?.id ?? t.ref), label: nameOf(row?.name) || t.ref };
  });
  const counts = impact.counts as unknown as Record<string, number>;
  counts.routeStops = (counts.routeStops ?? 0) + stops.filter((s) => doomed.has(refOf(s.route))).length;
  return {
    ...impact,
    targets: [...impact.targets, ...labels],
    routes: {
      deleted: routeTargets.some((t) => t.schema === "route_type") ? doomed.size : 0,
      flowsOffRoute: flows.filter((f) => doomed.has(refOf(f.route)) && !deletedFlows.has(String(f.id))).length,
    },
  };
}

/** Runs the cascading delete of every target, narrowest first; targets already removed by a cascade are skipped. */
export async function deleteTargets(mcl: MclAccess, locator: string, targets: DeleteTarget[]): Promise<void> {
  const sorted = [...dedupe(targets)].sort((a, b) => ORDER.indexOf(a.schema) - ORDER.indexOf(b.schema));
  for (const target of sorted) {
    const { id, param } = DELETE_ACTION[target.schema];
    const params: Record<string, unknown> = { [param]: target.ref };
    if (target.schema !== "flow" && target.schema !== "item_at_actor") params.cascade = true;
    try {
      await executeModelAction(mcl, locator, id, params);
    } catch (error) {
      if (/not found/.test(String((error as Error)?.message ?? error))) continue;
      throw error;
    }
  }
}
