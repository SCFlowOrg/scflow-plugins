import type { MclAccess } from "@scfloworg/core";
import { runRecords } from "./modelActions";
import { refId } from "./index";

type Row = Record<string, unknown>;
async function rows(mcl: MclAccess, locator: string, schema: string, filters?: Record<string, unknown>): Promise<Row[]> {
  return (await mcl.runCommand(locator, { kind: "query", schema, ...(filters ? { filters } : {}) } as never)).after as Row[];
}

/** Context is presentation only; deleting its actor restores an unrestricted view. */
export async function graphContext(mcl: MclAccess, locator: string, graphId: string) {
  const [graph] = await rows(mcl, locator, "graph.flow_graph", { id: graphId });
  return { actorId: refId(graph?.context_actor), showExternal: graph?.show_external === true };
}

export function actorDescendants(actors: Row[], root: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const actor of actors) {
    const parent = refId(actor.parent_actor);
    if (parent) children.set(parent, [...(children.get(parent) ?? []), String(actor.id)]);
  }
  const result = new Set<string>();
  const pending = [root];
  while (pending.length) {
    const id = pending.pop();
    if (!id || result.has(id)) continue;
    result.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return result;
}

/** Closest actor/ancestor scope with a lane in this graph; never changes business scope. */
export function nearestScopeLane(actorId: string, actors: Map<string, Row>, lanes: Map<string, string>): string | undefined {
  const seen = new Set<string>();
  let id: string | undefined = actorId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const actor = actors.get(id);
    const scope = refId(actor?.scope);
    const lane = scope ? lanes.get(scope) : undefined;
    if (lane) return lane;
    id = refId(actor?.parent_actor);
  }
  return undefined;
}

/**
 * The lane each node of a graph is drawn in, never stored: the lane of the scope
 * of the actor of its outermost container, or of that actor's nearest ancestor.
 * The content of a container follows it.
 */
export async function nodeLanes(mcl: MclAccess, locator: string, graphId: string): Promise<{ nodes: Row[]; laneOf: Map<string, string>; rootOf: Map<string, string> }> {
  const [nodes, lanes, actors, held, transformations] = await Promise.all([
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    rows(mcl, locator, "scflow.actor"),
    rows(mcl, locator, "scflow.item_at_actor"),
    rows(mcl, locator, "scflow.transformation"),
  ]);
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  const laneOfScope = new Map(lanes.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  const nodeOfActor = new Map(nodes.flatMap((n) => {
    const actor = (n.kind ?? "actor") === "actor" ? refId(n.actor) : undefined;
    return actor ? [[actor, n] as [string, Row]] : [];
  }));
  const ownerOf = (n: Row): string | undefined => {
    if ((n.kind ?? "actor") === "actor") return refId(byId.get(refId(n.actor) ?? "")?.parent_actor);
    const content = n.kind === "item_at_actor"
      ? held.find((h) => h.id === refId(n.item_at_actor))
      : transformations.find((t) => t.id === refId(n.transformation));
    return refId(content?.actor);
  };
  const laneOf = new Map<string, string>();
  /** The node of the outermost container of each node, itself when it is in none. */
  const rootOf = new Map<string, string>();
  for (const node of nodes) {
    let root = node;
    const seen = new Set<Row>([node]);
    for (let owner = nodeOfActor.get(ownerOf(root) ?? ""); owner && !seen.has(owner); owner = nodeOfActor.get(ownerOf(root) ?? "")) {
      seen.add(owner);
      root = owner;
    }
    rootOf.set(String(node.id), String(root.id));
    if ((root.kind ?? "actor") !== "actor") continue;
    const lane = nearestScopeLane(refId(root.actor) ?? "", byId, laneOfScope);
    if (lane) laneOf.set(String(node.id), lane);
  }
  return { nodes, laneOf, rootOf };
}

/** Entity and scope palettes use this per-graph mask; type palettes stay unrestricted. */
export async function graphPaletteContext(mcl: MclAccess, locator: string, graphId: string) {
  const context = await graphContext(mcl, locator, graphId);
  const actors = await rows(mcl, locator, "scflow.actor");
  if (!context.actorId || !actors.some((actor) => String(actor.id) === context.actorId)) return undefined;
  const internal = actorDescendants(actors, context.actorId);
  const allowed = new Set(internal);
  const flows = context.showExternal ? await rows(mcl, locator, "scflow.flow") : [];
  for (const flow of flows) {
    const source = refId(flow.source), target = refId(flow.destination);
    if (source && target && internal.has(source) !== internal.has(target)) {
      allowed.add(source); allowed.add(target);
    }
  }
  const held = await rows(mcl, locator, "scflow.item_at_actor");
  const items = new Set(held.filter((h) => allowed.has(refId(h.actor) ?? "")).flatMap((h) => {
    const item = refId(h.item); return item ? [item] : [];
  }));
  const scopes = new Set<string>();
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  for (const actorId of allowed) {
    const seen = new Set<string>();
    let id: string | undefined = actorId;
    while (id && !seen.has(id)) {
      seen.add(id);
      const actor = byId.get(id);
      const scope = refId(actor?.scope);
      if (scope) scopes.add(scope);
      id = refId(actor?.parent_actor);
    }
  }
  allowed.delete(context.actorId);
  return { actors: allowed, items, scopes, internal };
}

export async function setGraphContext(mcl: MclAccess, locator: string, graphId: string, actorId: string | null, showExternal: boolean) {
  if (actorId && !(await rows(mcl, locator, "scflow.actor", { id: actorId })).length) throw new Error("Graph context actor does not exist");
  await runRecords(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { context_actor: actorId, show_external: showExternal } });
}