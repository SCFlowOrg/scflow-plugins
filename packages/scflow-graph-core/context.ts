import type { MclAccess } from "@scfloworg/core";
import { readWithEnds, runRecords } from "./modelActions";
import { refId } from "./index";
import { containerOf, ownerOfScope } from "./hierarchy";

type Row = Record<string, unknown>;
async function rows(mcl: MclAccess, locator: string, schema: string, filters?: Record<string, unknown>): Promise<Row[]> {
  const command = { kind: "query", schema, ...(filters ? { filters } : {}) };
  return readWithEnds(mcl, locator, command, (await mcl.runCommand(locator, command as never)).after as Row[]);
}

/**
 * The scope a graph is the page of: the one it names, else the global scope. A graph is deleted with its
 * scope, so a missing scope only means the global scope was never written. The owner of the page is the actor
 * whose interior the scope is.
 */
export async function graphScopeOf(mcl: MclAccess, locator: string, graphId: string): Promise<{ scopeId?: string; ownerActorId?: string }> {
  const [graph] = await rows(mcl, locator, "graph.flow_graph", { id: graphId });
  const scopeId = refId(graph?.scope) ?? refId((await rows(mcl, locator, "scflow.global_scope"))[0]);
  if (!scopeId) return {};
  const [scope] = await rows(mcl, locator, "scflow.scope", { id: scopeId });
  return { scopeId, ownerActorId: refId(scope?.owner_actor) };
}

/** The scope of a graph, and the owner of its page when the scope is the interior of an actor. */
export async function graphContext(mcl: MclAccess, locator: string, graphId: string) {
  const { scopeId, ownerActorId } = await graphScopeOf(mcl, locator, graphId);
  return { scopeId, actorId: ownerActorId };
}

/** The scopes below `root` at any depth, root included: its lanes, and the interiors of the actors in them. */
export function scopesBelow(scopes: Row[], actors: Row[], root: string): Set<string> {
  const scopeOfActor = new Map(actors.map((actor) => [String(actor.id), refId(actor.scope)]));
  const result = new Set<string>();
  const pending = [root];
  while (pending.length) {
    const id = pending.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const scope of scopes) {
      const container = refId(scope.parent_scope) ?? scopeOfActor.get(refId(scope.owner_actor) ?? "");
      if (container === id) pending.push(String(scope.id));
    }
  }
  return result;
}

/** Entity and scope palettes use this per-graph mask; type palettes stay unrestricted. */
export async function graphPaletteContext(mcl: MclAccess, locator: string, graphId: string) {
  const { scopeId, ownerActorId } = await graphScopeOf(mcl, locator, graphId);
  if (!scopeId) return undefined;
  const scopeRows = await rows(mcl, locator, "scflow.scope");
  // The global scope shows everything: no mask.
  const root = scopeRows.find((scope) => scope.id === scopeId);
  if (!root || (!refId(root.parent_scope) && !refId(root.owner_actor))) return undefined;
  const actors = await rows(mcl, locator, "scflow.actor");
  const scopes = scopesBelow(scopeRows, actors, scopeId);
  const internal = new Set(actors.filter((actor) => scopes.has(refId(actor.scope) ?? "")).map((actor) => String(actor.id)));
  const held = await rows(mcl, locator, "scflow.item_at_actor");
  const items = new Set(held.filter((h) => internal.has(refId(h.actor) ?? "") || refId(h.actor) === ownerActorId).flatMap((h) => {
    const item = refId(h.item); return item ? [item] : [];
  }));
  return { actors: new Set(internal), items, scopes, internal };
}

/** Gives a graph the scope it is the page of (null = the global scope). */
export async function setGraphScope(mcl: MclAccess, locator: string, graphId: string, scopeId: string | null) {
  if (scopeId && !(await rows(mcl, locator, "scflow.scope", { id: scopeId })).length) throw new Error("the scope of the graph does not exist");
  await runRecords(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { scope: scopeId } });
}

/** Closest actor/ancestor scope with a lane in this graph; never changes business scope. */
export function nearestScopeLane(actorId: string, actors: Map<string, Row>, lanes: Map<string, string>, scopes: ReadonlyMap<string, Row> = new Map()): string | undefined {
  const seen = new Set<string>();
  let id: string | undefined = actorId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const actor = actors.get(id);
    // The lane of its scope, else of the lanes that hold that scope, else of the actor owning the interior.
    for (let scope = refId(actor?.scope); scope; scope = refId(scopes.get(scope)?.parent_scope)) {
      const lane = lanes.get(scope);
      if (lane) return lane;
    }
    id = ownerOfScope(refId(actor?.scope), scopes);
  }
  return undefined;
}

/**
 * The lane each node of a graph is drawn in, never stored: the lane of the scope
 * of the actor of its outermost container, or of that actor's nearest ancestor.
 * The content of a container follows it.
 */
export async function nodeLanes(mcl: MclAccess, locator: string, graphId: string): Promise<{ nodes: Row[]; laneOf: Map<string, string>; rootOf: Map<string, string> }> {
  const [nodes, lanes, actors, scopeRows, held, transformations] = await Promise.all([
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    rows(mcl, locator, "scflow.actor"),
    rows(mcl, locator, "scflow.scope"),
    rows(mcl, locator, "scflow.item_at_actor"),
    rows(mcl, locator, "scflow.transformation"),
  ]);
  const scopeById = new Map(scopeRows.map((s) => [String(s.id), s]));
  const containers = containerOf(actors, scopeRows);
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  const laneOfScope = new Map(lanes.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  const nodeOfActor = new Map(nodes.flatMap((n) => {
    const actor = (n.kind ?? "actor") === "actor" ? refId(n.actor) : undefined;
    return actor ? [[actor, n] as [string, Row]] : [];
  }));
  const ownerOf = (n: Row): string | undefined => {
    if ((n.kind ?? "actor") === "actor") return containers.get(refId(n.actor) ?? "");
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
    const lane = nearestScopeLane(refId(root.actor) ?? "", byId, laneOfScope, scopeById);
    if (lane) laneOf.set(String(node.id), lane);
  }
  return { nodes, laneOf, rootOf };
}
