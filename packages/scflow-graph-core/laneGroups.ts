/**
 * Lane groups and the stacking of lanes: a group is the name shared by the scopes
 * of its lanes, written on each lane of a graph, and `group_index` orders the lanes inside it. A group is a block of
 * lanes that touch, side by side (stacked when the lanes are horizontal), so
 * ordering them means giving each lane its position in every graph.
 */
import type { MclAccess } from "@scfloworg/core";
import { executeModelAction, runRecords as run } from "./modelActions";
import { nodeLanes } from "./context";
import { LANE_GAP } from "./placement";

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

export interface LaneBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlaps = (a: LaneBox, b: LaneBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * The geometry the lanes of a graph take after a change: each group touching
 * (`arrangeLaneGroups`), horizontal lanes with one left edge and one length, and
 * the lanes that a changed lane would newly cover pushed away, a group moving as a
 * whole: a lane that was entirely below a vertical lane (right of a horizontal one)
 * goes further that way, the others go after it along the stacking direction (right
 * for vertical lanes, down for horizontal ones). `before` is the geometry before the change; a lane
 * absent from it is new. Returns the lanes that differ from the ones given; `dx`
 * and `dy` are how far the content of a lane moves: an edge moved to align the
 * lanes moves no content.
 */
export function settleLaneGeometry(lanes: readonly GroupLane[], horizontal: boolean, before: ReadonlyMap<string, LaneBox>): LaneMove[] {
  const work = lanes.map((lane) => ({ ...lane, dx: 0, dy: 0 }));
  const byId = new Map(work.map((lane) => [lane.id, lane]));
  for (const move of arrangeLaneGroups(lanes, horizontal)) Object.assign(byId.get(move.id)!, move);
  if (horizontal && work.length) {
    const left = Math.min(...work.map((lane) => lane.x));
    const right = Math.max(...work.map((lane) => lane.x + lane.width));
    for (const lane of work) {
      lane.x = left;
      lane.width = right - left;
    }
  }
  const along = horizontal ? "y" : "x";
  const size = horizontal ? "height" : "width";
  const changed = (lane: GroupLane) => {
    const was = before.get(lane.id);
    return !was || was.x !== lane.x || was.y !== lane.y || was.width !== lane.width || was.height !== lane.height;
  };
  const coveredBefore = (a: GroupLane, b: GroupLane) => {
    const first = before.get(a.id), second = before.get(b.id);
    return !!first && !!second && overlaps(first, second);
  };
  const blocks = new Map<string, typeof work>();
  for (const lane of work) {
    const key = lane.group || `lane:${lane.id}`;
    blocks.set(key, [...(blocks.get(key) ?? []), lane]);
  }
  const start = (block: typeof work) => Math.min(...block.map((lane) => lane[along]));
  // At one position, the lanes that were there stay and new ones go after them.
  const added = (block: typeof work) => Number(block.every((lane) => !before.has(lane.id) || lane.joining));
  // A lane beside another across the stacking stays beside it: it moves across, not along.
  const across = horizontal ? "x" : "y";
  const depth = horizontal ? "width" : "height";
  const beyondBefore = (lower: GroupLane, upper: GroupLane) => {
    const first = before.get(lower.id), second = before.get(upper.id);
    return !!first && !!second && first[across] >= second[across] + second[depth];
  };
  // Lanes only move one way, so this ends.
  for (let moved = true; moved;) {
    moved = false;
    for (const lane of work) {
      for (const other of work) {
        if (!overlaps(lane, other) || !beyondBefore(lane, other)) continue;
        const shift = other[across] + other[depth] + LANE_GAP - lane[across];
        for (const member of blocks.get(lane.group || `lane:${lane.id}`)!) {
          member[across] += shift;
          member[horizontal ? "dx" : "dy"] += shift;
        }
        moved = true;
      }
    }
  }
  const settled: typeof work = [];
  for (const block of [...blocks.values()].sort((a, b) => start(a) - start(b) || added(a) - added(b))) {
    // Pushing a block past one lane may put it over another one: until nothing is newly covered.
    for (let shift = -1; shift !== 0;) {
      shift = 0;
      for (const lane of block) {
        for (const other of settled) {
          if (!overlaps(lane, other) || coveredBefore(lane, other) || (!changed(lane) && !changed(other))) continue;
          shift = Math.max(shift, other[along] + other[size] + LANE_GAP - lane[along]);
        }
      }
      for (const lane of block) {
        lane[along] += shift;
        lane[horizontal ? "dy" : "dx"] += shift;
      }
    }
    settled.push(...block);
  }
  return work.filter((lane) => {
    const given = lanes.find((entry) => entry.id === lane.id)!;
    return given.x !== lane.x || given.y !== lane.y || given.width !== lane.width || given.height !== lane.height;
  }).map(({ id, x, y, width, height, dx, dy }) => ({ id, x, y, width, height, dx, dy }));
}

const refId = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Row).id === "string" ? (value as Row).id as string : undefined;

/** The group and the index a lane holds: they only draw lanes together, and belong to the lane of its graph. */
export function laneGroupOf(lane: Row | undefined): { group: string; index: number } {
  return { group: typeof lane?.group === "string" ? lane.group : "", index: Number(lane?.group_index ?? 1) || 1 };
}

/** Writes the group and the index of a lane. */
export async function writeLaneGroup(mcl: MclAccess, locator: string, laneId: string, input: Row): Promise<void> {
  await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: laneId }, input });
}

const boxOf = (lane: Row): LaneBox => ({ x: Number(lane.x ?? 0), y: Number(lane.y ?? 0), width: Number(lane.width ?? 0), height: Number(lane.height ?? 0) });

/** The geometry of the lanes of a graph, to give to `settleLanes` after changing it. */
export async function laneBoxes(mcl: MclAccess, locator: string, graphId: string): Promise<Map<string, LaneBox>> {
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  return new Map(lanes.map((lane) => [String(lane.id), boxOf(lane)]));
}

export interface SettleOptions {
  /** The geometry before the change; the current one when absent. */
  before?: ReadonlyMap<string, LaneBox>;
  /** Lanes that just joined their group. */
  joined?: readonly string[];
}

/** Settles the lanes of one graph (`settleLaneGeometry`), moving the nodes of a lane with it. */
export async function settleLanes(mcl: MclAccess, locator: string, graphId: string, options: SettleOptions = {}): Promise<void> {
  const [lanes, [graph]] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
  ]);
  const members = lanes.map((lane): GroupLane => ({ id: String(lane.id), ...laneGroupOf(lane), joining: options.joined?.includes(String(lane.id)) ?? false, ...boxOf(lane) }));
  const before = options.before ?? new Map(lanes.map((lane) => [String(lane.id), boxOf(lane)]));
  const moves = settleLaneGeometry(members, graph?.lane_orientation === "horizontal", before);
  if (moves.length) await applyLaneMoves(mcl, locator, graphId, moves);
}

/** Writes the geometry of lanes, and moves the nodes drawn in each by its `dx` and `dy`. */
export async function applyLaneMoves(mcl: MclAccess, locator: string, graphId: string, moves: readonly LaneMove[]): Promise<void> {
  const { nodes, laneOf } = await nodeLanes(mcl, locator, graphId);
  for (const move of moves) {
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id: move.id }, input: { x: move.x, y: move.y, width: move.width, height: move.height } });
    if (!move.dx && !move.dy) continue;
    for (const node of nodes.filter((entry) => laneOf.get(String(entry.id)) === move.id)) {
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: { x: Number(node.x ?? 0) + move.dx, y: Number(node.y ?? 0) + move.dy } });
    }
  }
}

/**
 * Lays the grouped lanes of the given graphs, or of every graph, in order, moving the nodes of a lane
 * with it. Run when a group or an index changes; a gesture that already computed
 * the geometry does not.
 */
export async function arrangeGroupedLanes(mcl: MclAccess, locator: string, joined: readonly string[] = [], graphs?: readonly string[]): Promise<void> {
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" });
  for (const graphId of new Set(graphs ?? lanes.flatMap((lane) => refId(lane.graph) ?? []))) await settleLanes(mcl, locator, graphId, { joined });
}

/**
 * The index a lane takes when it is put in `group`: the one asked for, or the
 * next after the lanes of its graph already there, so it goes at the end of the
 * block. A lane already in the group keeps its own.
 */
export async function indexInGroup(mcl: MclAccess, locator: string, laneId: string, group: string, asked?: number): Promise<{ index?: number; joins: boolean }> {
  if (!group) return { index: asked, joins: false };
  const [lane] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: laneId } });
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: refId(lane?.graph) } });
  const own = laneGroupOf(lane);
  const joins = own.group !== group;
  if (asked !== undefined || !joins) return { index: asked, joins };
  const others = lanes.filter((entry) => entry.id !== laneId && laneGroupOf(entry).group === group).map((entry) => laneGroupOf(entry).index);
  return { index: Math.max(0, ...others) + 1, joins };
}

/**
 * After a gesture placed lanes in groups by position: each group takes the
 * indexes 1..n of its lanes in their order on the graph, so that the next
 * arrangement keeps them where the gesture put them.
 */
export async function reindexGroupsByPosition(mcl: MclAccess, locator: string, graphId: string): Promise<void> {
  const [lanes, [graph]] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
  ]);
  const along = graph?.lane_orientation === "horizontal" ? "y" : "x";
  const groups = new Map<string, { lane: Row; at: number }[]>();
  for (const lane of lanes) {
    const { group } = laneGroupOf(lane);
    if (group) groups.set(group, [...(groups.get(group) ?? []), { lane, at: Number(lane[along] ?? 0) }]);
  }
  for (const members of groups.values()) {
    for (const [i, member] of members.sort((a, b) => a.at - b.at).entries()) {
      if (laneGroupOf(member.lane).index !== i + 1) {
        await executeModelAction(mcl, locator, "graph/set_lane_group", { graph: graphId, id: refId(member.lane.scope), group_index: i + 1, arrange: false });
      }
    }
  }
}

/**
 * The names of the groups a shift-drag creates. The shell hands each group an id of
 * its own; the one of a group that already exists is its name, any other id is a new
 * group. The user never types the name of a new group, so it is `G1`, `G2`, ...: the
 * first not already the group of a lane of the graph. Returns the name to write for each id.
 */
export async function nameGroupsOfGesture(mcl: MclAccess, locator: string, graphId: string, groupIds: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const used = new Set((await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } })).map((lane) => laneGroupOf(lane).group).filter(Boolean));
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
