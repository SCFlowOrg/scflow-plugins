/**
 * Deletion from the graph or the selection: resolves what the user picked to
 * scflow-core delete targets, summarises the impact for a confirmation dialog
 * and runs the cascading delete actions. Pure helpers plus one executor; no
 * kernel, no React.
 */
import type { MclAccess } from "@scfloworg/core";
import type { DeleteImpactResult } from "@scfloworg/scflow-core";
import { executeModelAction } from "./modelActions";
import type { GraphEdgeView, GraphNodeView } from "./index";

export type DeleteSchema =
  | "actor" | "actor_type" | "scope" | "item" | "item_type"
  | "flow" | "conversion" | "transformation" | "transformation_type" | "item_at_actor";

export interface DeleteTarget { schema: DeleteSchema; ref: string }

const DELETE_ACTION: Record<DeleteSchema, { id: string; param: string }> = {
  flow: { id: "scflow/delete_flow", param: "flow" },
  conversion: { id: "scflow/delete_conversion", param: "conversion" },
  item_at_actor: { id: "scflow/release_held_item", param: "item_at_actor" },
  transformation: { id: "scflow/delete_transformation", param: "transformation" },
  item: { id: "scflow/delete_item", param: "item" },
  actor: { id: "scflow/delete_actor", param: "actor" },
  transformation_type: { id: "scflow/delete_transformation_type", param: "type" },
  item_type: { id: "scflow/delete_item_type", param: "type" },
  actor_type: { id: "scflow/delete_actor_type", param: "type" },
  scope: { id: "scflow/delete_scope", param: "scope" },
};
/** Narrow entities first, so a wider cascade never deletes a later target. */
const ORDER: DeleteSchema[] = ["flow", "conversion", "item_at_actor", "transformation", "item", "actor", "transformation_type", "item_type", "actor_type", "scope"];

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
export function impactLines(impact: DeleteImpactResult): Array<{ key: string; count: number }> {
  const c = impact.counts;
  return ([
    ["delete.impact.actors", c.actors],
    ["delete.impact.flows", c.flows],
    ["delete.impact.items", c.items],
    ["delete.impact.heldItems", c.heldItems],
    ["delete.impact.carriedItems", c.carriedItems],
    ["delete.impact.transformations", c.transformations],
    ["delete.impact.transformationLines", c.transformationLines],
    ["delete.impact.notes", c.notes],
  ] as Array<[string, number]>).filter(([, n]) => n > 0).map(([key, count]) => ({ key, count }));
}

export function inspectDelete(mcl: MclAccess, locator: string, targets: DeleteTarget[]): Promise<DeleteImpactResult> {
  return executeModelAction<DeleteImpactResult>(mcl, locator, "scflow/inspect_delete_impact", { targets });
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
