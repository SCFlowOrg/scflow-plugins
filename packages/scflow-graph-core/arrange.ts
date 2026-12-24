/**
 * `graph/arrange`: places every first-level node of a graph again. The column of
 * an actor is its level, computed from the depth of the edges (the one the flow
 * layout gets), unless a cell gives it; a row orders the actors of a column. The
 * lane of an actor stays the one of its scope, and the content of a container
 * moves with it. The page of an interior with no lane is laid out as one network
 * instead: its actors, and the items and transformations of its owner.
 */
import * as dagre from "@dagrejs/dagre";
import type { MclAccess } from "@scfloworg/core";
import { graphScopeOf, nodeLanes } from "./context";
import { projectEdges } from "./edges";
import { graphGridOf, snapPoint, snapSize } from "./grid";
import { graphDirection, laneOrientationOf, projectNodes, refId, type GraphNodeView } from "./index";
import { laneGroupOf, nameGroupsOfGesture, writeLaneGroup } from "./laneGroups";
import { runRecords as run } from "./modelActions";
import { LANE_HEADER, NODE_GAP, NODE_SIZE } from "./placement";
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP, laneBand, materialLevels, NODE_STEP, type LaneBand, type LevelLink } from "./placement";

type Row = Record<string, unknown>;

/** The source of every node that receives nothing, so that dagre ranks what comes in in the first column. */
const ENTRY = "entry";

/**
 * The positions of the first-level nodes of the page of an interior, by dagre over the edges drawn between them, kept
 * where the page stands. Physical and service flows follow the direction of the graph; a page that moves nothing
 * physical reads the other way, as information goes back up the chain.
 */
function layInterior(
  top: GraphNodeView[], sizes: ReadonlyMap<string, { width: number; height: number }>, views: GraphNodeView[],
  edges: ReadonlyArray<{ source: string; target: string; domain?: string }>, rightToLeft: boolean,
): Map<string, { x: number; y: number }> {
  if (!top.length) return new Map();
  const parent = new Map(views.map((node) => [node.id, node.parentId]));
  const rootOf = (id: string) => {
    let at = id;
    while (parent.get(at)) at = parent.get(at)!;
    return at;
  };
  const physical = edges.some((edge) => edge.domain === "physical" || edge.domain === "service");
  const layout = new dagre.graphlib.Graph({ multigraph: true });
  layout.setGraph({ rankdir: physical === rightToLeft ? "RL" : "LR", nodesep: NODE_STEP.y - NODE_SIZE.height, ranksep: NODE_STEP.x - NODE_SIZE.width });
  layout.setDefaultEdgeLabel(() => ({}));
  for (const node of top) layout.setNode(node.id, { ...sizes.get(node.id)! });
  const receives = new Set<string>();
  edges.forEach((edge, index) => {
    const from = rootOf(edge.source), to = rootOf(edge.target);
    if (from === to || !layout.hasNode(from) || !layout.hasNode(to)) return;
    receives.add(to);
    layout.setEdge(from, to, {}, String(index));
  });
  layout.setNode(ENTRY, { width: 1, height: 1 });
  for (const node of top) if (!receives.has(node.id)) layout.setEdge(ENTRY, node.id, { weight: 100 }, `${ENTRY}:${node.id}`);
  dagre.layout(layout);
  const dx = Math.min(...top.map((node) => node.x)) - Math.min(...top.map((node) => layout.node(node.id).x));
  const dy = Math.min(...top.map((node) => node.y)) - Math.min(...top.map((node) => layout.node(node.id).y));
  return new Map(top.map((node) => [node.id, { x: Math.round(layout.node(node.id).x + dx), y: Math.round(layout.node(node.id).y + dy) }]));
}

/** A cell of the logical grid of a graph: a column along its direction, a row across it. */
export interface ArrangeCell {
  actor: string;
  column?: number;
  row?: number;
}

/** Spacing of the columns and of the rows, and the room around them in a lane. */
/**
 * The links between the first-level actors of a graph, as its edges are drawn,
 * each with the depth the layout gives it.
 */
export async function actorLinks(mcl: MclAccess, locator: string, graphId: string, shown?: GraphNodeView[]): Promise<LevelLink[]> {
  const nodes = shown ?? await projectNodes(mcl, locator, graphId, "en");
  const byId = new Map(nodes.map((node) => [node.id, node]));
  /** The actor of the first-level node that holds a node. */
  const rootActor = (id: string) => {
    let node = byId.get(id);
    while (node?.parentId && byId.has(node.parentId)) node = byId.get(node.parentId);
    return node?.kind === "scope" ? `scope:${node.scopeId}` : node?.actorId;
  };
  return (await projectEdges(mcl, locator, graphId, "en", nodes)).flatMap((edge) => {
    const source = rootActor(edge.source), target = rootActor(edge.target);
    return source && target && source !== target ? [{ source, target, depth: edge.depth, domain: edge.domain }] : [];
  });
}

interface Placed {
  actor: string;
  node: GraphNodeView;
  /** Lane id, `""` outside every lane. */
  region: string;
  level: number;
  slot: number;
}

/**
 * The slot of each node across the direction, region by region. A row given by a
 * cell sets the place among the rows given in the region; the other nodes of a
 * column keep their current order and stay close to the nodes they are linked to.
 */
function assignSlots(placed: Placed[], links: readonly LevelLink[], rows: ReadonlyMap<string, number>): void {
  const regions = new Set(placed.map((entry) => entry.region));
  for (const region of regions) {
    const members = placed.filter((entry) => entry.region === region);
    const ranks = [...new Set(members.flatMap((entry) => rows.get(entry.actor) ?? []))].sort((a, b) => a - b);
    const done = new Map<string, number>();
    const taken = new Set<string>();
    const settle = (entry: Placed, slot: number) => {
      let free = slot;
      while (taken.has(`${entry.level}:${free}`)) free++;
      entry.slot = free;
      taken.add(`${entry.level}:${free}`);
      done.set(entry.actor, free);
    };
    for (const entry of members) {
      const row = rows.get(entry.actor);
      if (row !== undefined) settle(entry, ranks.indexOf(row));
    }
    for (const level of [...new Set(members.map((entry) => entry.level))].sort((a, b) => a - b)) {
      let previous = -1;
      const column = members.filter((entry) => entry.level === level && !rows.has(entry.actor))
        .sort((a, b) => a.node.y - b.node.y || a.node.x - b.node.x);
      for (const entry of column) {
        const near = links.flatMap(({ source, target }) => {
          const other = source === entry.actor ? target : target === entry.actor ? source : undefined;
          const slot = other === undefined ? undefined : done.get(other);
          return slot === undefined ? [] : [slot];
        });
        const wanted = near.length ? Math.round(near.reduce((sum, slot) => sum + slot, 0) / near.length) : 0;
        settle(entry, Math.max(previous + 1, wanted));
        previous = entry.slot;
      }
    }
  }
}

/**
 * Lays out the first network of a graph as a whole when a lane goes beside the chain of the material flows
 * (`laneBand`): the lanes of the chain are grouped, when there are several, then the graph is arranged.
 */
export async function arrangeFirstNetwork(mcl: MclAccess, locator: string, graphId: string): Promise<void> {
  const [views, links, { laneOf }, lanes, horizontal] = await Promise.all([
    projectNodes(mcl, locator, graphId, "en"),
    actorLinks(mcl, locator, graphId),
    nodeLanes(mcl, locator, graphId),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    laneOrientationOf(mcl, locator, graphId).then((orientation) => orientation === "horizontal"),
  ]);
  const members = new Map<string, string[]>();
  for (const node of views) {
    const lane = laneOf.get(node.id);
    if (lane && node.kind === "actor" && !node.parentId && node.actorId) members.set(lane, [...(members.get(lane) ?? []), node.actorId]);
  }
  const held = lanes.filter((lane) => members.has(String(lane.id)));
  const chain = held.filter((lane) => laneBand(members.get(String(lane.id))!, links) === "chain");
  if (chain.length === held.length) return;
  if (chain.length > 1) {
    const along = horizontal ? "y" : "x";
    const [group] = (await nameGroupsOfGesture(mcl, locator, graphId, ["chain"])).values();
    for (const [index, lane] of [...chain].sort((a, b) => Number(a[along]) - Number(b[along])).entries()) {
      await writeLaneGroup(mcl, locator, String(lane.id), { group, group_index: index + 1 });
    }
  }
  await arrangeGraph(mcl, locator, graphId);
}

/** Places the first-level actors of a graph; `cells` fix the column or the row of some of them. */
export async function arrangeGraph(mcl: MclAccess, locator: string, graphId: string, cells: readonly ArrangeCell[] = []): Promise<{ nodes: number }> {
  const views = await projectNodes(mcl, locator, graphId, "en");
  // A scope node is placed like an actor, under the key `scope:<id>`, with the edges that reach it.
  const keyOf = (node: GraphNodeView) => (node.kind === "scope" ? `scope:${node.scopeId}` : node.actorId!);
  const roots = views.filter((node) => (node.kind === "scope" && node.scopeId) || (node.kind === "actor" && !node.parentId && node.actorId));
  const actorIds = roots.map(keyOf);
  const columns = new Map<string, number>();
  const rows = new Map<string, number>();
  for (const cell of cells) {
    if (!actorIds.includes(cell.actor)) throw new Error("a cell names an actor drawn inside another one: only first-level actors have a cell");
    if (cell.column !== undefined) columns.set(cell.actor, cell.column);
    if (cell.row !== undefined) rows.set(cell.actor, cell.row);
  }
  const links = await actorLinks(mcl, locator, graphId, views);
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  const levels = materialLevels(actorIds, links, String(graph?.main_domain ?? ""), columns);
  const { nodes: records, laneOf, rootOf } = await nodeLanes(mcl, locator, graphId);
  const placed: Placed[] = roots.map((node) => ({ actor: keyOf(node), node, region: laneOf.get(node.id) ?? "", level: levels.get(keyOf(node)) ?? 0, slot: 0 }));
  assignSlots(placed, links, rows);

  // A container takes the room of its content, so the spacing follows the largest one.
  const extent = (node: GraphNodeView, along: "x" | "y", size: "width" | "height") => {
    const record = records.find((entry) => entry.id === node.id);
    const content = records.filter((entry) => entry.id !== node.id && rootOf.get(String(entry.id)) === node.id);
    const reach = content.map((entry) => 2 * Math.abs(Number(entry[along] ?? 0) - Number(record?.[along] ?? 0)) + (along === "x" ? NODE_SIZE.width : NODE_SIZE.height));
    return Math.max(node[size] ?? 0, ...reach);
  };
  const stepX = Math.max(NODE_STEP.x, ...roots.map((node) => extent(node, "x", "width") + NODE_GAP));
  const stepY = Math.max(NODE_STEP.y, ...roots.map((node) => extent(node, "y", "height") + NODE_GAP));

  const grid = await graphGridOf(mcl, locator, graphId);
  const snap = (value: number) => (grid.enabled ? Math.round(value / grid.cellSize) * grid.cellSize : value);
  const rightToLeft = await graphDirection(mcl, locator, graphId) === "right-to-left";
  const horizontal = await laneOrientationOf(mcl, locator, graphId) === "horizontal";
  const [lanes, scopes] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "scflow.scope" }),
  ]);
  // Cells speak of actors and their levels: with them, the columns stay the ones they name.
  if (!lanes.length && !cells.length && (await graphScopeOf(mcl, locator, graphId)).ownerActorId) {
    const top = views.filter((node) => !node.parentId);
    const sizes = new Map(top.map((node) => [node.id, { width: extent(node, "x", "width"), height: extent(node, "y", "height") }]));
    const at = layInterior(top, sizes, views, await projectEdges(mcl, locator, graphId, "en", views), rightToLeft);
    for (const node of top) {
      const to = snapPoint(at.get(node.id)!, grid);
      for (const record of records.filter((entry) => rootOf.get(String(entry.id)) === node.id)) {
        const input = record.id === node.id ? to : { x: Number(record.x ?? 0) + to.x - node.x, y: Number(record.y ?? 0) + to.y - node.y };
        await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(record.id) }, input });
      }
    }
    return { nodes: top.length };
  }
  const groupOf = (lane: Row) => laneGroupOf(lane);
  // The lanes keep their order across the graph; the lanes of a group stay together, by their position in it.
  const cross = horizontal ? "y" : "x";
  const at = (lane: Row) => Number(lane[cross] ?? 0);
  const blockOf = (lane: Row) => groupOf(lane).group || `lane:${String(lane.id)}`;
  const blockStart = new Map<string, number>();
  for (const lane of lanes) blockStart.set(blockOf(lane), Math.min(at(lane), blockStart.get(blockOf(lane)) ?? Infinity));
  const ordered = [...lanes].sort((a, b) => blockStart.get(blockOf(a))! - blockStart.get(blockOf(b))!
    || blockOf(a).localeCompare(blockOf(b)) || groupOf(a).index - groupOf(b).index || at(a) - at(b));

  const origin = (along: "x" | "y", margin: number) => {
    if (lanes.length) return Math.min(...lanes.map((lane) => Number(lane[along] ?? 0)));
    return roots.length ? Math.min(...roots.map((node) => node[along])) - margin : 0;
  };
  // The edges of the lanes go on the grid. Sizes are rounded up and positions add them, so the lanes of a group still touch.
  const left = snap(origin("x", NODE_GAP));
  const top = snap(origin("y", NODE_GAP));
  const gap = snapSize(LANE_GAP, grid);
  // A node is placed by its centre, and a lane keeps its margin below its header.
  const spanX = (low: number, high: number) => (horizontal ? LANE_HEADER : 0) + NODE_GAP * 2 + NODE_SIZE.width + (high - low) * stepX;
  const spanY = (slot: number) => (horizontal ? 0 : LANE_HEADER) + NODE_GAP * 2 + NODE_SIZE.height + slot * stepY;
  const maxLevel = Math.max(0, ...placed.map((entry) => entry.level));
  const membersOf = (region: string) => placed.filter((entry) => entry.region === region);
  const highestSlot = (members: Placed[]) => Math.max(0, ...members.map((entry) => entry.slot));
  const positions = new Map<string, { x: number; y: number }>();
  /** The nodes of one region from `x`/`y`, its columns counted from `low` to `high`. */
  const lay = (members: Placed[], x: number, y: number, low: number, high: number, header = true) => {
    const headerX = header && horizontal ? LANE_HEADER : 0, headerY = header && !horizontal ? LANE_HEADER : 0;
    for (const entry of members) {
      const column = rightToLeft ? high - entry.level : entry.level - low;
      positions.set(entry.node.id, snapPoint({ x: x + headerX + NODE_GAP + NODE_SIZE.width / 2 + column * stepX, y: y + headerY + NODE_GAP + NODE_SIZE.height / 2 + entry.slot * stepY }, grid));
    }
  };

  // A lane of a group stays in the chain, where its group is.
  const bandOf = (lane: Row): LaneBand => (groupOf(lane).group ? "chain" : laneBand(membersOf(String(lane.id)).map((entry) => entry.actor), links));

  const boxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
  let bottom = top;
  let previous: string | undefined;
  if (horizontal) {
    // Rows: every lane has the same left edge and width, so the columns run through all of them.
    const width = snapSize(Math.max(HORIZONTAL_LANE_LENGTH, spanX(0, maxLevel)), grid);
    let y = top;
    const rank = { above: 0, chain: 1, below: 2 };
    for (const lane of [...ordered].sort((a, b) => rank[bandOf(a)] - rank[bandOf(b)])) {
      if (previous !== undefined && previous !== blockOf(lane)) y += gap;
      previous = blockOf(lane);
      const members = membersOf(String(lane.id));
      const height = snapSize(Math.max(DEFAULT_LANE_HEIGHT, spanY(highestSlot(members))), grid);
      boxes.push({ id: String(lane.id), x: left, y, width, height });
      lay(members, left, y, 0, maxLevel);
      y += height;
    }
    bottom = y;
  } else {
    // Columns side by side: each lane holds its own levels, and all share one height.
    const beside = ordered.filter((lane) => bandOf(lane) !== "chain");
    // With no chain to sit beside, every lane is side by side.
    const chain = beside.length < ordered.length ? ordered.filter((lane) => !beside.includes(lane)) : ordered;
    const height = snapSize(Math.max(DEFAULT_LANE_HEIGHT, ...chain.map((lane) => spanY(highestSlot(membersOf(String(lane.id)))))), grid);
    let x = left;
    /** Where each level of the chain stands. */
    const columnAt = new Map<number, number>();
    for (const lane of chain) {
      if (previous !== undefined && previous !== blockOf(lane)) x += gap;
      previous = blockOf(lane);
      const members = membersOf(String(lane.id));
      const low = members.length ? Math.min(...members.map((entry) => entry.level)) : 0;
      const high = Math.max(low, ...members.map((entry) => entry.level));
      const width = snapSize(Math.max(DEFAULT_LANE_WIDTH, spanX(low, high)), grid);
      boxes.push({ id: String(lane.id), x, y: top, width, height });
      lay(members, x, top, low, high);
      for (const entry of members) columnAt.set(entry.level, positions.get(entry.node.id)!.x);
      x += width;
    }
    if (ordered.length) bottom = top + height;
    // The other lanes go above and below, over the column of their level, a further row when one is taken.
    for (const lane of beside.filter((lane) => !chain.includes(lane))) {
      const members = membersOf(String(lane.id));
      const low = Math.min(...members.map((entry) => entry.level));
      const high = Math.max(...members.map((entry) => entry.level));
      const width = snapSize(spanX(low, high), grid);
      const tall = snapSize(spanY(highestSlot(members)), grid);
      const level = Math.round(members.reduce((total, entry) => total + entry.level, 0) / members.length);
      const near = [...columnAt.keys()].sort((a, b) => Math.abs(a - level) - Math.abs(b - level))[0];
      const at = snap(near === undefined ? left : columnAt.get(near)! - NODE_GAP - NODE_SIZE.width / 2);
      const above = bandOf(lane) === "above";
      let y = above ? top - gap - tall : top + height + gap;
      while (boxes.some((box) => at < box.x + box.width && box.x < at + width && y < box.y + box.height && box.y < y + tall)) y += above ? -(tall + gap) : tall + gap;
      boxes.push({ id: String(lane.id), x: at, y, width, height: tall });
      lay(members, at, y, low, high);
      bottom = Math.max(bottom, y + tall);
    }
  }
  const loose = membersOf("");
  lay(loose, left, lanes.length ? bottom + gap : top, 0, maxLevel, false);

  for (const box of boxes) {
    const { id, ...geometry } = box;
    await run(mcl, locator, { kind: "update", schema: "graph.graph_lane", filters: { id }, input: geometry });
  }
  for (const root of roots) {
    const to = positions.get(root.id);
    if (!to) continue;
    const dx = to.x - root.x, dy = to.y - root.y;
    for (const record of records.filter((entry) => rootOf.get(String(entry.id)) === root.id)) {
      const input = record.id === root.id ? to : { x: Number(record.x ?? 0) + dx, y: Number(record.y ?? 0) + dy };
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(record.id) }, input });
    }
  }
  return { nodes: roots.length };
}
