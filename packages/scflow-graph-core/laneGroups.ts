/**
 * Lane groups: a group is the name shared by the scopes of its lanes, and
 * `group_index` orders the lanes inside it. A group is a block of lanes that touch,
 * side by side, so ordering them means giving each lane its x in every graph.
 */
import type { MclAccess } from "@scfloworg/core";
import { executeModelAction, runRecords as run } from "./modelActions";
import { nodeLanes } from "./context";

type Row = Record<string, unknown>;

export interface GroupLane {
  id: string;
  group: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The lane just joined the group: the block stays where it was and the lane goes beside it. */
  joining?: boolean;
}

export interface LaneMove {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
}

/**
 * The lanes of each group laid side by side and touching, as the shell snaps them, by `group_index` then by current
 * x: the block keeps its left edge and its top, the lanes share the tallest
 * height. A lane that just joined does not anchor the block: it snaps beside it,
 * top-aligned, as a shift-drag does. A horizontal graph is the transpose: the lanes are rows. Only the lanes that change are returned.
 */
export function arrangeLaneGroups(lanes: readonly GroupLane[], horizontal = false): LaneMove[] {
  if (horizontal) {
    // Horizontal lanes are the transposed vertical ones: arrange the transpose, then transpose back.
    const flip = (lane: GroupLane): GroupLane => ({ ...lane, x: lane.y, y: lane.x, width: lane.height, height: lane.width });
    return arrangeLaneGroups(lanes.map(flip), false).map((m) => ({ id: m.id, x: m.y, y: m.x, width: m.height, height: m.width, dx: m.dy, dy: m.dx }));
  }
  const groups = new Map<string, GroupLane[]>();
  for (const lane of lanes) if (lane.group) groups.set(lane.group, [...(groups.get(lane.group) ?? []), lane]);
  const moves: LaneMove[] = [];
  for (const members of groups.values()) {
    const ordered = [...members].sort((a, b) => a.index - b.index || a.x - b.x || a.id.localeCompare(b.id));
    const anchor = members.some((lane) => !lane.joining) ? members.filter((lane) => !lane.joining) : members;
    const top = Math.min(...anchor.map((lane) => lane.y));
    const height = Math.max(...members.map((lane) => lane.height));
    let x = Math.min(...anchor.map((lane) => lane.x));
    for (const lane of ordered) {
      if (lane.x !== x || lane.y !== top || lane.height !== height) moves.push({ id: lane.id, x, y: top, width: lane.width, height, dx: x - lane.x, dy: top - lane.y });
      x += lane.width;
    }
  }
  return moves;
}

const refId = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Row).id === "string" ? (value as Row).id as string : undefined;

/** The group and the index a scope holds: business attributes of the scope (`scope.group`, `scope.group_index`). */
export function laneGroupOf(scope: Row | undefined): { group: string; index: number } {
  return { group: typeof scope?.group === "string" ? scope.group : "", index: Number(scope?.group_index ?? 1) || 1 };
}

/**
 * Lays the grouped lanes of every graph in order, moving the nodes of a lane
 * with it. Run by the actions that change a group or an index; a gesture that
 * already computed the geometry does not.
 */
export async function arrangeGroupedLanes(mcl: MclAccess, locator: string, joined: readonly string[] = []): Promise<void> {
  const [scopes, lanes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane" }),
  ]);
  const graphs = new Map((await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" })).map((graph) => [String(graph.id), graph]));
  const scopeById = new Map(scopes.map((scope) => [String(scope.id), scope]));
  const byGraph = new Map<string, GroupLane[]>();
  for (const lane of lanes) {
    const graph = refId(lane.graph);
    const scope = scopeById.get(refId(lane.scope) ?? "");
    if (!graph || !scope) continue;
    byGraph.set(graph, [...(byGraph.get(graph) ?? []), {
      id: String(lane.id), ...laneGroupOf(scope), joining: joined.includes(String(scope.id)),
      x: Number(lane.x ?? 0), y: Number(lane.y ?? 0), width: Number(lane.width ?? 0), height: Number(lane.height ?? 0),
    }]);
  }
  for (const [graph, members] of byGraph) {
    const moves = arrangeLaneGroups(members, graphs.get(graph)?.lane_orientation === "horizontal");
    if (!moves.length) continue;
    const { nodes, laneOf } = await nodeLanes(mcl, locator, graph);
    for (const move of moves) {
      await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: move.id }, input: { x: move.x, y: move.y, width: move.width, height: move.height } });
      if (!move.dx && !move.dy) continue;
      for (const node of nodes.filter((entry) => laneOf.get(String(entry.id)) === move.id)) {
        await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: { x: Number(node.x ?? 0) + move.dx, y: Number(node.y ?? 0) + move.dy } });
      }
    }
  }
}

/**
 * The index a scope takes when it is put in `group`: the one asked for, or the
 * next after the lanes already there, so it goes at the end of the block. A
 * scope already in the group keeps its own.
 */
export async function indexInGroup(mcl: MclAccess, locator: string, scopeId: string, group: string, asked?: number): Promise<{ index?: number; joins: boolean }> {
  if (!group) return { index: asked, joins: false };
  const scopes = await run(mcl, locator, { kind: "query", schema: "scflow.scope" });
  const own = laneGroupOf(scopes.find((scope) => scope.id === scopeId));
  const joins = own.group !== group;
  if (asked !== undefined || !joins) return { index: asked, joins };
  const others = scopes.filter((scope) => scope.id !== scopeId && laneGroupOf(scope).group === group).map((scope) => laneGroupOf(scope).index);
  return { index: Math.max(0, ...others) + 1, joins };
}

/**
 * After a gesture placed lanes in groups by position: each group takes the
 * indexes 1..n of its lanes in their order on the graph, so that the next
 * arrangement keeps them where the gesture put them.
 */
export async function reindexGroupsByPosition(mcl: MclAccess, locator: string, graphId: string): Promise<void> {
  const [scopes, lanes, [graph]] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
  ]);
  const along = graph?.lane_orientation === "horizontal" ? "y" : "x";
  const groups = new Map<string, { scope: string; at: number }[]>();
  for (const lane of lanes) {
    const scope = scopes.find((entry) => entry.id === refId(lane.scope));
    const { group } = laneGroupOf(scope);
    if (scope && group) groups.set(group, [...(groups.get(group) ?? []), { scope: String(scope.id), at: Number(lane[along] ?? 0) }]);
  }
  for (const members of groups.values()) {
    for (const [i, member] of members.sort((a, b) => a.at - b.at).entries()) {
      if (laneGroupOf(scopes.find((scope) => scope.id === member.scope)).index !== i + 1) {
        await executeModelAction(mcl, locator, "graph/set_lane_group", { id: member.scope, group_index: i + 1, arrange: false });
      }
    }
  }
}

/**
 * The names of the groups a shift-drag creates. The shell hands each group an id of
 * its own; the one of a group that already exists is its name, any other id is a new
 * group. The user never types the name of a new group, so it is `G1`, `G2`, ...: the
 * first not already the group of a scope. Returns the name to write for each id.
 */
export async function nameGroupsOfGesture(mcl: MclAccess, locator: string, groupIds: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const used = new Set((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).map((scope) => laneGroupOf(scope).group).filter(Boolean));
  const names = new Map<string, string>();
  for (const id of groupIds) {
    if (!id || names.has(id)) continue;
    if (used.has(id)) { names.set(id, id); continue; }
    let n = 1;
    while (used.has(`G${n}`)) n++;
    names.set(id, `G${n}`);
    used.add(`G${n}`);
  }
  return names;
}
