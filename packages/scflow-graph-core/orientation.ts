/**
 * The size of the lanes of a graph that just changed orientation. Transposing
 * gives a lane the sizes of the other orientation, so each takes the sizes of its
 * new one around its content, the lanes after it keeping their gap.
 */
import type { MclAccess } from "@scfloworg/core";
import { nodeLanes } from "./context";
import { graphGridOf, snapSize } from "./grid";
import { applyLaneMoves, laneBoxes, settleLanes } from "./laneGroups";
import { runRecords as run } from "./modelActions";
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, NODE_SIZE } from "./placement";

/** The room a lane keeps after the position of its farthest node, as the placement does. */
const NODE_ROOM = 170;

export async function fitLanes(mcl: MclAccess, locator: string, graphId: string): Promise<void> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  const horizontal = graph?.lane_orientation === "horizontal";
  const grid = await graphGridOf(mcl, locator, graphId);
  const { nodes, laneOf } = await nodeLanes(mcl, locator, graphId);
  const before = await laneBoxes(mcl, locator, graphId);
  const along = horizontal ? "y" : "x";
  const size = horizontal ? "height" : "width";
  let offset = 0;
  const moves = [...before].sort(([, a], [, b]) => a[along] - b[along]).map(([id, box]) => {
    const members = nodes.filter((node) => laneOf.get(String(node.id)) === id);
    const reach = (axis: "x" | "y", extent: "width" | "height") => Math.max(0, ...members.map((node) =>
      Number(node[axis] ?? 0) - box[axis] + Math.max(NODE_ROOM, Number(node[extent] ?? 0) / 2 + 50)));
    const move = {
      id, x: box.x, y: box.y, dx: 0, dy: 0,
      width: snapSize(Math.max(horizontal ? HORIZONTAL_LANE_LENGTH : DEFAULT_LANE_WIDTH, reach("x", "width")), grid),
      height: snapSize(Math.max(DEFAULT_LANE_HEIGHT, reach("y", "height")), grid),
    };
    move[along] += offset;
    move[horizontal ? "dy" : "dx"] = offset;
    offset += move[size] - box[size];
    return move;
  });
  if (!moves.length) return;
  await applyLaneMoves(mcl, locator, graphId, moves);
  await settleLanes(mcl, locator, graphId);
}

/**
 * Mirrors the drawing of a graph from left to right, when its direction changes: lanes and nodes swap sides
 * inside the same bounds, so what a hand placed keeps its arrangement and mirroring again gives it back. A
 * curved edge bends to the other side. The callout of a note keeps its offset from its entity.
 */
export async function mirrorGraph(mcl: MclAccess, locator: string, graphId: string): Promise<void> {
  const rows = (schema: string) => run(mcl, locator, { kind: "query", schema, filters: { graph: graphId } });
  const [lanes, nodes, edges] = [await rows("graph.graph_lane"), await rows("graph.graph_node"), await rows("graph.graph_edge")];
  const spans = [
    ...lanes.map((lane) => [Number(lane.x ?? 0), Number(lane.x ?? 0) + Number(lane.width ?? 0)]),
    ...nodes.map((node) => {
      const half = (Number(node.width) || NODE_SIZE.width) / 2;
      return [Number(node.x ?? 0) - half, Number(node.x ?? 0) + half];
    }),
  ];
  if (!spans.length) return;
  const grid = await graphGridOf(mcl, locator, graphId);
  const sum = Math.min(...spans.map(([from]) => from!)) + Math.max(...spans.map(([, to]) => to!));
  // A whole number of cells keeps on the grid what stands on it.
  const axis = grid.enabled ? Math.round(sum / grid.cellSize) * grid.cellSize : sum;
  const update = (schema: string, id: unknown, input: Record<string, unknown>) =>
    run(mcl, locator, { kind: "update", schema, filters: { id: String(id) }, input });
  for (const lane of lanes) await update("graph.graph_lane", lane.id, { x: axis - Number(lane.x ?? 0) - Number(lane.width ?? 0) });
  for (const node of nodes) await update("graph.graph_node", node.id, { x: axis - Number(node.x ?? 0) });
  for (const edge of edges.filter((edge) => edge.routing === "curved")) {
    await update("graph.graph_edge", edge.id, { curve_distance: -Number(edge.curve_distance ?? 40) });
  }
}
