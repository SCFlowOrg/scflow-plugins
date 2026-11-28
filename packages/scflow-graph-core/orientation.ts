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
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH } from "./placement";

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
