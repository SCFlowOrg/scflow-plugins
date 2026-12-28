/**
 * Moving an end of a drawn flow: which nodes may take it, and which end of each
 * flow an end of the edge is. The move itself is `scflow/update_flow`.
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords } from "./modelActions";
import { refId, type GraphNodeView } from "./index";
import type { GraphEdgeView } from "./edges";

type Row = Record<string, unknown>;

/** The flows with their holders (`source`, `destination`), which are derived from their held items. */
export const flowsWithEnds = (mcl: MclAccess, locator: string) => runRecords(mcl, locator, { kind: "query", schema: "scflow.flow" });

/** The end of a flow drawn on `node`: its held item on a held item box, its holder on an actor. */
export function flowSideAt(flow: Row, node: GraphNodeView): "from" | "to" | undefined {
  if (node.kind === "held_item") {
    return refId(flow.from_held_item) === node.heldItemId ? "from" : refId(flow.to_held_item) === node.heldItemId ? "to" : undefined;
  }
  return refId(flow.source) === node.actorId ? "from" : refId(flow.destination) === node.actorId ? "to" : undefined;
}

/** The flows an edge draws one by one: the edges whose ends can be moved. */
export const flowsOfEdge = (edge: GraphEdgeView): string[] =>
  edge.kind === "flow" && edge.flowId ? [edge.flowId] : edge.kind === "flow_group" ? edge.flowIds ?? [] : [];

/**
 * The nodes that may take each end of an edge: an actor, or a held item of the
 * item of every flow, that all the flows of the edge can move to. A flow whose
 * other end stays on a route only goes to the actors of its stops.
 */
export function reconnectTargets(edge: GraphEdgeView, nodes: GraphNodeView[], flows: Map<string, Row>, held: Map<string, Row>, routeStops: readonly Row[]): { source: string[]; target: string[] } | undefined {
  const members = flowsOfEdge(edge).map((id) => flows.get(id)).filter((flow): flow is Row => !!flow);
  if (!members.length) return undefined;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const stops = new Map<string, Set<string>>();
  for (const stop of routeStops) {
    const route = refId(stop.route) ?? "";
    stops.set(route, (stops.get(route) ?? new Set()).add(refId(stop.actor) ?? ""));
  }
  const targets = (from: string, to: string): string[] => {
    const moved = byId.get(from);
    if (!moved) return [];
    const sides = members.map((flow) => ({ flow, side: flowSideAt(flow, moved) }));
    if (sides.some((entry) => !entry.side)) return [];
    return nodes.filter((node) => {
      if (node.id === from || node.id === to) return false;
      const holder = node.kind === "held_item" ? refId(held.get(node.heldItemId ?? "")?.holder) : node.kind === "actor" ? node.actorId : undefined;
      if (!holder) return false;
      return sides.every(({ flow, side }) => {
        const stays = refId(side === "from" ? flow.destination : flow.source) ?? "";
        const onRoute = stops.get(stays);
        if (onRoute && !onRoute.has(holder)) return false;
        if (node.kind === "actor") return holder !== stays && holder !== refId(side === "from" ? flow.source : flow.destination);
        return refId(held.get(node.heldItemId!)?.item) === refId(flow.item)
          && node.heldItemId !== refId(flow.from_held_item) && node.heldItemId !== refId(flow.to_held_item);
      });
    }).map((node) => node.id);
  };
  const out = { source: targets(edge.source, edge.target), target: targets(edge.target, edge.source) };
  return out.source.length || out.target.length ? out : undefined;
}
