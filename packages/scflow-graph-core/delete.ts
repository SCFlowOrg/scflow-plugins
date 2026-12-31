/**
 * Deletion from the graph or the selection: resolves what the user picked to
 * scflow-core delete targets, summarises the impact for a confirmation dialog
 * and runs the cascading delete actions. Pure helpers plus one executor; no
 * kernel, no React.
 */
import type { MclAccess } from "@scfloworg/core";
import type { DeleteImpactResult } from "@scfloworg/module-scflow-core";
import { executeModelAction } from "./modelActions";
import type { GraphEdgeView, GraphNodeView } from "./index";

export type DeleteSchema =
  | "actor" | "actor_type" | "scope" | "item" | "item_type"
  | "flow" | "transformation_line" | "transformation" | "transformation_type" | "held_item"
  | "route" | "route_type" | "flow_type";

export interface DeleteTarget { schema: DeleteSchema; ref: string }

const DELETE_ACTION: Record<DeleteSchema, { id: string; param: string }> = {
  flow: { id: "scflow/delete_flow", param: "id" },
  // A transformation left without input or output is deleted with its line.
  transformation_line: { id: "scflow/disconnect_transformation_line", param: "id" },
  held_item: { id: "scflow/release_held_item", param: "id" },
  transformation: { id: "scflow/delete_transformation", param: "id" },
  item: { id: "scflow/delete_item", param: "id" },
  actor: { id: "scflow/delete_actor", param: "id" },
  transformation_type: { id: "scflow/delete_transformation_type", param: "id" },
  item_type: { id: "scflow/delete_item_type", param: "id" },
  actor_type: { id: "scflow/delete_actor_type", param: "id" },
  scope: { id: "scflow/delete_scope", param: "id" },
  // Cascade deletes what a route holds; the flows it only transports are kept, on no route.
  route: { id: "scflow/delete_route", param: "id" },
  route_type: { id: "scflow/delete_route_type", param: "id" },
  // The flows of a deleted type are kept, without a type.
  flow_type: { id: "scflow/delete_flow_type", param: "id" },
};
/** Narrow entities first, so a wider cascade never deletes a later target. */
const ORDER: DeleteSchema[] = ["flow", "transformation_line", "held_item", "transformation", "item", "actor", "transformation_type", "item_type", "actor_type", "scope", "route", "route_type", "flow_type"];

function dedupe(targets: DeleteTarget[]): DeleteTarget[] {
  const seen = new Set<string>();
  return targets.filter((t) => {
    const key = `${t.schema}/${t.ref}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Model targets of selected graph nodes and edges; containment edges have none. */
export function targetsFromGraph(nodes: GraphNodeView[], edges: GraphEdgeView[], nodeIds: string[], edgeIds: string[]): DeleteTarget[] {
  const byNode = new Map(nodes.map((n) => [n.id, n]));
  const byEdge = new Map(edges.map((e) => [e.id, e]));
  const out: DeleteTarget[] = [];
  for (const id of nodeIds) {
    const n = byNode.get(id);
    if (!n) continue;
    if (n.kind === "actor" && n.actorId) out.push({ schema: "actor", ref: n.actorId });
    else if (n.heldItemId) out.push({ schema: "held_item", ref: n.heldItemId });
    else if (n.transformationId) out.push({ schema: "transformation", ref: n.transformationId });
  }
  for (const id of edgeIds) {
    const e = byEdge.get(id);
    if (e?.kind === "flow" && e.flowId) out.push({ schema: "flow", ref: e.flowId });
    // A grouped edge stands for its flows, a leg for its route (its flows are kept).
    else if (e?.kind === "flow_group") for (const ref of e.flowIds ?? []) out.push({ schema: "flow", ref });
    else if (e?.kind === "route_leg") for (const ref of e.routeIds ?? (e.routeId ? [e.routeId] : [])) out.push({ schema: "route", ref });
    else if (e?.kind === "transformation_line") for (const ref of e.merged ? e.transformationLineIds ?? [] : e.transformationLineId ? [e.transformationLineId] : []) out.push({ schema: "transformation_line", ref });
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
  const hasHeld = entries.some((e) => schemaOf(e.kind) === "held_item" && e.ids.length > 0);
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
    ["delete.impact.routes", c.routes],
    ["delete.impact.routeStops", c.routeStops],
    ["delete.impact.flowsOffRoute", impact.flowsOffRoute ?? 0],
    ["delete.impact.actors", c.actors],
    ["delete.impact.flows", c.flows],
    ["delete.impact.items", c.items],
    ["delete.impact.heldItems", c.heldItems],
    ["delete.impact.transformations", c.transformations],
    ["delete.impact.transformationLines", c.transformationLines],
    ["delete.impact.notes", c.notes],
  ] as Array<[string, number]>).filter(([, n]) => n > 0).map(([key, count]) => ({ key, count }));
}

/** The impact of scflow-core, plus the flows a deleted route leaves on no route. */
export interface GraphDeleteImpact extends DeleteImpactResult {
  flowsOffRoute?: number;
}

type Row = Record<string, unknown>;
const refOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).id ?? "") : "");

export async function inspectDelete(mcl: MclAccess, locator: string, targets: DeleteTarget[]): Promise<GraphDeleteImpact> {
  const lineTargets = targets.filter((t) => t.schema === "transformation_line").map((t) => t.ref);
  const others = targets.filter((t) => t.schema !== "transformation_line");
  const impact = others.length
    ? await executeModelAction<GraphDeleteImpact>(mcl, locator, "scflow/inspect_delete_impact", { targets: others })
    : emptyImpact();
  if (lineTargets.length) await addLineImpact(mcl, locator, impact, lineTargets);
  const routes = new Set([...impact.targets.filter((t) => t.schema === "route"), ...impact.cascaded.routes].map((r) => r.id));
  if (!routes.size) return impact;
  const gone = new Set([...impact.targets, ...impact.cascaded.flows].map((entry) => entry.id));
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.flow" } as never);
  return { ...impact, flowsOffRoute: (after as Row[]).filter((f) => routes.has(refOf(f.route)) && !gone.has(String(f.id))).length };
}

/** `scflow/inspect_delete_impact` takes no line: the lines picked, and the transformations they leave without input or output. */
async function addLineImpact(mcl: MclAccess, locator: string, impact: GraphDeleteImpact, ids: string[]): Promise<void> {
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.transformation_line" } as never);
  const lines = after as Row[];
  const picked = new Set(ids);
  const gone = new Set(impact.cascaded.transformations.map((entry) => entry.id));
  for (const line of lines.filter((entry) => picked.has(String(entry.id)))) {
    const transformation = refOf(line.transformation);
    if (gone.has(transformation)) continue;
    const left = lines.some((other) => refOf(other.transformation) === transformation && other.role === line.role && !picked.has(String(other.id)));
    if (left) continue;
    gone.add(transformation);
    impact.counts.transformations += 1;
  }
  impact.counts.transformationLines += ids.length;
  // A line has no name: its transformation names what is deleted.
  const { after: transformations } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.transformation" } as never);
  const named = new Map((transformations as Row[]).map((row) => [String(row.id), String(row.name ?? "")]));
  impact.targets.push(...lines.filter((entry) => picked.has(String(entry.id)))
    .map((line) => ({ schema: "transformation_line", id: String(line.id), label: named.get(refOf(line.transformation)) ?? "" }) as never));
}

function emptyImpact(): GraphDeleteImpact {
  const counts = { routes: 0, routeStops: 0, actors: 0, flows: 0, items: 0, heldItems: 0, transformations: 0, transformationLines: 0, notes: 0 };
  return { targets: [], cascaded: { routes: [], flows: [], transformations: [] }, counts } as unknown as GraphDeleteImpact;
}

/** Runs the cascading delete of every target, narrowest first; targets already removed by a cascade are skipped. */
export async function deleteTargets(mcl: MclAccess, locator: string, targets: DeleteTarget[]): Promise<void> {
  const sorted = [...dedupe(targets)].sort((a, b) => ORDER.indexOf(a.schema) - ORDER.indexOf(b.schema));
  for (const target of sorted) {
    const { id, param } = DELETE_ACTION[target.schema];
    const params: Record<string, unknown> = { [param]: target.ref };
    if (target.schema !== "flow" && target.schema !== "held_item" && target.schema !== "transformation_line") params.cascade = true;
    try {
      await executeModelAction(mcl, locator, id, params);
    } catch (error) {
      if (/not found/.test(String((error as Error)?.message ?? error))) continue;
      throw error;
    }
  }
}
