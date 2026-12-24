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
 *
 * That shape is then changed only for one that crosses fewer lanes and nodes
 * than it, the ends and the lanes they are in not counted: straight, or a taxi
 * turning at the source, halfway or at the target.
 */
import type { FlowDirection } from "./index";
import { NODE_GAP, NODE_SIZE } from "./placement";

export interface RoutingNode {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  parentId?: string;
}

/** A lane, from its top left corner. */
export interface RoutingBox {
  x: number;
  y: number;
  width: number;
  height: number;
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

type Point = { x: number; y: number };

/** The points an edge goes through from the centre of its source to the one of its target. */
function pathOf({ routing, taxiTurn }: DefaultRouting, source: Point, target: Point): Point[] {
  if (routing === "straight") return [source, target];
  const x = source.x + (target.x - source.x) * taxiTurn;
  return [source, { x, y: source.y }, { x, y: target.y }, target];
}

/** Whether a segment goes inside a box; running along its border does not count. */
function crosses(a: Point, b: Point, box: RoutingBox): boolean {
  let from = 0, to = 1;
  const clips: Array<[number, number, number, number]> = [
    [a.x, b.x - a.x, box.x + 1, box.x + box.width - 1],
    [a.y, b.y - a.y, box.y + 1, box.y + box.height - 1],
  ];
  for (const [start, delta, low, high] of clips) {
    if (delta === 0) {
      if (start < low || start > high) return false;
      continue;
    }
    const [enter, leave] = [(low - start) / delta, (high - start) / delta].sort((i, j) => i - j) as [number, number];
    from = Math.max(from, enter);
    to = Math.min(to, leave);
    if (from >= to) return false;
  }
  return true;
}

const holds = (box: RoutingBox, { x, y }: Point) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

/** The room each node outside any other takes: around its content when it shows some. */
function nodeBoxes(nodes: readonly RoutingNode[]): Map<string, RoutingBox> {
  const around = (points: Point[], across: number, down: number): RoutingBox => {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const [left, top] = [Math.min(...xs) - across, Math.min(...ys) - down];
    return { x: left, y: top, width: Math.max(...xs) + across - left, height: Math.max(...ys) + down - top };
  };
  const content = new Map<string, Point[]>();
  for (const node of nodes) if (node.parentId) content.set(node.parentId, [...(content.get(node.parentId) ?? []), node]);
  return new Map(nodes.filter((node) => !node.parentId).map((node) => {
    const held = content.get(node.id);
    return [node.id, held ? around(held, NODE_GAP, NODE_GAP) : around([node], NODE_SIZE.width / 2, NODE_SIZE.height / 2)];
  }));
}

export function defaultRoutings(
  edges: readonly RoutingEdge[], nodes: readonly RoutingNode[], direction: FlowDirection, lanes: readonly RoutingBox[] = [],
): Map<string, DefaultRouting> {
  const boxes = nodeBoxes(nodes);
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
  /** `routing`, chosen for `first`, as an edge between the same two nodes draws it: the same path either way. */
  const oriented = (routing: DefaultRouting, edge: RoutingEdge, first: RoutingEdge): DefaultRouting =>
    edge.source === first.source || routing.routing === "straight" ? routing : { ...routing, taxiTurn: 1 - routing.taxiTurn };
  /** How many lanes and nodes the edge goes through with this shape, its ends and their lanes aside. */
  const crossed = (routing: DefaultRouting, edge: RoutingEdge): number => {
    const source = byId.get(edge.source), target = byId.get(edge.target);
    if (!source || !target) return 0;
    const path = pathOf(routing, source, target);
    const ends = new Set([source.id, target.id, source.parentId, target.parentId]);
    const obstacles = [
      ...[...boxes].filter(([id]) => !ends.has(id)).map(([, box]) => box),
      ...lanes.filter((lane) => !holds(lane, source) && !holds(lane, target)),
    ];
    return obstacles.filter((box) => path.slice(1).some((point, i) => crosses(path[i]!, point, box))).length;
  };
  /** The shape that crosses the least; `preferred` unless another one crosses strictly less. */
  const clearest = (preferred: DefaultRouting, first: RoutingEdge): DefaultRouting => {
    const cost = (routing: DefaultRouting) => crossed(routing, first);
    let best = preferred, least = cost(preferred);
    for (const candidate of [STRAIGHT, L_AT_SOURCE, { ...L_AT_SOURCE, taxiTurn: 0.5 }, { ...L_AT_SOURCE, taxiTurn: 1 }]) {
      const found = cost(candidate);
      if (found < least) [best, least] = [candidate, found];
    }
    return best;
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
    routing = clearest(routing, group[0]!);
    for (const edge of group) out.set(edge.id, oriented(routing, edge, group[0]!));
  }
  return out;
}
