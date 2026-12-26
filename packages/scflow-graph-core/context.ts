import type { MclAccess } from "@scfloworg/core";
import { readWithEnds, runRecords } from "./modelActions";
import { refId } from "./index";
import { routeStopActors } from "./routeGraph";

type Row = Record<string, unknown>;
async function rows(mcl: MclAccess, locator: string, schema: string, filters?: Record<string, unknown>): Promise<Row[]> {
  const command = { kind: "query", schema, ...(filters ? { filters } : {}) };
  return readWithEnds(mcl, locator, command, (await mcl.runCommand(locator, command as never)).after as Row[]);
}

/** The actor a graph shows the inside of; none for a graph of the network. */
export async function graphActorOf(mcl: MclAccess, locator: string, graphId: string): Promise<string | undefined> {
  const [graph] = await rows(mcl, locator, "graph.flow_graph", { id: graphId });
  return refId(graph?.actor);
}

/** The route a graph shows the inside of; none for another graph. */
export async function graphRouteOf(mcl: MclAccess, locator: string, graphId: string): Promise<string | undefined> {
  const [graph] = await rows(mcl, locator, "graph.flow_graph", { id: graphId });
  return refId(graph?.route);
}

/** The context of a graph: one actor, one route, or the network. */
export async function graphContext(mcl: MclAccess, locator: string, graphId: string) {
  return { actorId: await graphActorOf(mcl, locator, graphId), routeId: await graphRouteOf(mcl, locator, graphId) };
}

/**
 * What a graph can draw, read from the model and never stored: on a graph of the network every actor and, as lanes,
 * every scope; on the graph of an actor neither, only what that actor holds and transforms; on the graph of a route the
 * actors of its stops, and what the route holds and transforms.
 */
export interface Page {
  actorId?: string;
  routeId?: string;
  lanes: Set<string>;
  actors: Set<string>;
}

export async function pageOf(mcl: MclAccess, locator: string, graphId: string): Promise<Page> {
  const actorId = await graphActorOf(mcl, locator, graphId);
  if (actorId) return { actorId, lanes: new Set(), actors: new Set() };
  const routeId = await graphRouteOf(mcl, locator, graphId);
  if (routeId) return { routeId, lanes: new Set(), actors: new Set(await routeStopActors(mcl, locator, routeId)) };
  const [scopes, actors] = await Promise.all([rows(mcl, locator, "scflow.scope"), rows(mcl, locator, "scflow.actor")]);
  const ids = (list: Row[]) => new Set(list.map((row) => String(row.id)));
  return { lanes: ids(scopes), actors: ids(actors) };
}

/** The mask of what a placement adds by itself to the graph of an actor. A network graph has none. */
export async function graphPaletteContext(mcl: MclAccess, locator: string, graphId: string) {
  const actorId = await graphActorOf(mcl, locator, graphId);
  if (!actorId) return undefined;
  const held = await rows(mcl, locator, "scflow.held_item");
  const items = new Set(held.filter((h) => refId(h.holder) === actorId).flatMap((h) => {
    const item = refId(h.item); return item ? [item] : [];
  }));
  return { actors: new Set<string>(), items, scopes: new Set<string>(), internal: new Set<string>() };
}

/** The lane of the scope of an actor in this graph, when it has one. */
export function scopeLaneOf(actorId: string, actors: Map<string, Row>, lanes: Map<string, string>): string | undefined {
  return lanes.get(refId(actors.get(actorId)?.scope) ?? "");
}

/**
 * The lane each node of a graph is drawn in, never stored: the lane of the scope of its actor, and of the actor that
 * holds an item or a transformation.
 */
export async function nodeLanes(mcl: MclAccess, locator: string, graphId: string): Promise<{ nodes: Row[]; laneOf: Map<string, string>; rootOf: Map<string, string> }> {
  const [nodes, lanes, actors, held, transformations] = await Promise.all([
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    runRecords(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    rows(mcl, locator, "scflow.actor"),
    rows(mcl, locator, "scflow.held_item"),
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
  const holderOf = (n: Row): string | undefined => {
    if ((n.kind ?? "actor") === "actor") return undefined;
    const content = n.kind === "held_item"
      ? held.find((h) => h.id === refId(n.held_item))
      : transformations.find((t) => t.id === refId(n.transformation));
    return refId(content?.holder);
  };
  const laneOf = new Map<string, string>();
  /** The node that draws the actor of each node: itself for an actor, the actor node for what it holds. */
  const rootOf = new Map<string, string>();
  for (const node of nodes) {
    const root = nodeOfActor.get(holderOf(node) ?? "") ?? node;
    rootOf.set(String(node.id), String(root.id));
    if ((root.kind ?? "actor") === "actor") {
      const lane = scopeLaneOf(refId(root.actor) ?? "", byId, laneOfScope);
      if (lane) laneOf.set(String(node.id), lane);
    }
  }
  return { nodes, laneOf, rootOf };
}
