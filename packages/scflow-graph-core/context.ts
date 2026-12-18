import type { MclAccess } from "@scfloworg/core";
import { readWithEnds, runRecords } from "./modelActions";
import { refId } from "./index";
import { pageActors, pageLaneScopes, type LaneKind } from "./hierarchy";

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

/**
 * What the page of a graph draws, read from the model: its scope and the owner of its interior, the lanes (scopes of
 * the page below its scope, and the interiors of its actors) and the actors drawn as nodes. Never stored.
 */
export interface Page {
  scopeId?: string;
  ownerActorId?: string;
  lanes: Map<string, { kind: LaneKind; actorId?: string }>;
  actors: Set<string>;
}

export async function pageOf(mcl: MclAccess, locator: string, graphId: string): Promise<Page> {
  const { scopeId, ownerActorId } = await graphScopeOf(mcl, locator, graphId);
  const [scopes, actors] = await Promise.all([rows(mcl, locator, "scflow.scope"), rows(mcl, locator, "scflow.actor")]);
  const lanes = pageLaneScopes(scopeId, scopes, actors);
  return { scopeId, ownerActorId, lanes, actors: pageActors(scopeId, lanes, actors) };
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
    // The lane of its scope, else of the lane that holds that scope. A page stops at the interior of an actor.
    for (let scope = refId(actor?.scope); scope; scope = refId(scopes.get(scope)?.parent_scope)) {
      const lane = lanes.get(scope);
      if (lane) return lane;
    }
    id = undefined;
  }
  return undefined;
}

/**
 * The lane each node of a graph is drawn in, never stored: the lane of the scope of its actor, and of the actor that
 * holds an item or a transformation. A held item of the owner of the page has no actor node: its lane is the one it
 * names (`lane`), which is presentation.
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
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  const laneOfScope = new Map(lanes.flatMap((lane) => {
    const scope = refId(lane.scope); return scope ? [[scope, String(lane.id)] as [string, string]] : [];
  }));
  const nodeOfActor = new Map(nodes.flatMap((n) => {
    const actor = (n.kind ?? "actor") === "actor" ? refId(n.actor) : undefined;
    return actor ? [[actor, n] as [string, Row]] : [];
  }));
  const ownerOf = (n: Row): string | undefined => {
    if ((n.kind ?? "actor") === "actor") return undefined;
    const content = n.kind === "item_at_actor"
      ? held.find((h) => h.id === refId(n.item_at_actor))
      : transformations.find((t) => t.id === refId(n.transformation));
    return refId(content?.actor);
  };
  const laneOf = new Map<string, string>();
  /** The node that draws the actor of each node: itself for an actor, the actor node for what it holds. */
  const rootOf = new Map<string, string>();
  for (const node of nodes) {
    const root = nodeOfActor.get(ownerOf(node) ?? "") ?? node;
    rootOf.set(String(node.id), String(root.id));
    if (root.kind === "scope") {
      // A scope node is drawn in the lane of its container.
      const lane = laneOfScope.get(refId(scopeById.get(refId(root.scope) ?? "")?.parent_scope) ?? "");
      if (lane) laneOf.set(String(node.id), lane);
    } else if ((root.kind ?? "actor") === "actor") {
      const lane = nearestScopeLane(refId(root.actor) ?? "", byId, laneOfScope, scopeById);
      if (lane) laneOf.set(String(node.id), lane);
    } else if (root.kind === "item_at_actor" && refId(root.lane)) {
      const lane = laneOfScope.get(refId(root.lane)!);
      if (lane) laneOf.set(String(node.id), lane);
    }
  }
  return { nodes, laneOf, rootOf };
}
