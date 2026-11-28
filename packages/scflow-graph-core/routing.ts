/**
 * The routing an edge is drawn with until a user shapes it. It is computed from
 * the positions of the nodes and the direction of the graph, never stored: an
 * edge placed by the layout, the assistant or a spreadsheet import follows the
 * nodes, and the first edit writes it on the edge record, which then wins.
 *
 * Conversions and transformation lines, inside one actor, are straight. Every
 * other edge is decided with the edges between the same two nodes, in either
 * direction, so that the shell spreads them side by side:
 * 1. one of them goes against the direction of the graph: all straight;
 * 2. the nodes are aligned along the flow: straight;
 * 3. the nodes are on the same level (one above the other): taxi;
 * 4. another node sits between their levels: taxi as an L, the corner at the
 *    level of the source, so the edge leaves it across the flow;
 * 5. otherwise (next level): taxi, the break halfway.
 */
import type { FlowDirection } from "./index";

export interface RoutingNode {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  parentId?: string;
}

export interface RoutingEdge {
  id: string;
  source: string;
  target: string;
  kind: string;
}

export interface DefaultRouting {
  routing: "taxi" | "straight";
  taxiTurn: number;
  taxiDirection?: "horizontal";
}

/** Below this offset across the flow, two nodes are aligned; below it along the flow, on the same level. */
const ALIGNED = 30;
const SAME_LEVEL = 40;

const STRAIGHT: DefaultRouting = { routing: "straight", taxiTurn: 0.5 };
const TAXI: DefaultRouting = { routing: "taxi", taxiTurn: 0.5 };
/** With the horizontal axis, a turn of 0 puts the corner at (source.x, target.y). */
const L_AT_SOURCE: DefaultRouting = { routing: "taxi", taxiTurn: 0, taxiDirection: "horizontal" };

const INSIDE_ACTOR = new Set(["conversion", "transformation_line"]);

export function defaultRoutings(edges: readonly RoutingEdge[], nodes: readonly RoutingNode[], direction: FlowDirection): Map<string, DefaultRouting> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const sign = direction === "right-to-left" ? -1 : 1;
  const pairs = new Map<string, RoutingEdge[]>();
  const out = new Map<string, DefaultRouting>();
  for (const edge of edges) {
    if (INSIDE_ACTOR.has(edge.kind)) { out.set(edge.id, STRAIGHT); continue; }
    const key = [edge.source, edge.target].sort().join("|");
    pairs.set(key, [...(pairs.get(key) ?? []), edge]);
  }
  /** How far the target is from the source along the flow (positive downstream) and across it. */
  const offsets = (edge: RoutingEdge) => {
    const source = byId.get(edge.source), target = byId.get(edge.target);
    if (!source || !target) return undefined;
    return { source, target, along: sign * (target.x - source.x), across: Math.abs(target.y - source.y) };
  };
  /** Another node between the levels of the two ends, neither of them nor their content. */
  const spansLevels = (source: RoutingNode, target: RoutingNode) => {
    const [from, to] = [Math.min(source.x, target.x) + SAME_LEVEL, Math.max(source.x, target.x) - SAME_LEVEL];
    const ends = new Set([source.id, target.id]);
    return nodes.some((node) => !ends.has(node.id) && !ends.has(node.parentId ?? "") && node.x > from && node.x < to);
  };
  for (const group of pairs.values()) {
    const measured = group.map(offsets);
    const first = measured[0];
    let routing: DefaultRouting;
    if (!first) routing = TAXI;
    else if (measured.some((m) => m && m.along < -SAME_LEVEL)) routing = STRAIGHT;
    else if (first.across < ALIGNED) routing = STRAIGHT;
    else if (Math.abs(first.along) < SAME_LEVEL) routing = TAXI;
    else if (spansLevels(first.source, first.target)) routing = L_AT_SOURCE;
    else routing = TAXI;
    for (const edge of group) out.set(edge.id, routing);
  }
  return out;
}
