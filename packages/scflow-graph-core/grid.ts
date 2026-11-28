/** The grid of a graph: positions a graph computes are snapped to it, as the shell snaps what a user drags. */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";

export interface GraphGridView {
  enabled: boolean;
  cellSize: number;
}

export const NO_GRID: GraphGridView = { enabled: false, cellSize: 20 };

export async function graphGridOf(mcl: MclAccess, locator: string, graphId: string): Promise<GraphGridView> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  const size = Number(graph?.grid_size);
  return { enabled: graph?.grid === true, cellSize: size > 0 ? size : NO_GRID.cellSize };
}

/** A size rounded up to whole cells of the grid; the size itself without a grid. */
export function snapSize(size: number, grid: GraphGridView): number {
  return grid.enabled ? Math.ceil(size / grid.cellSize) * grid.cellSize : size;
}

/** The grid point closest to a position; the position itself without a grid. */
export function snapPoint(point: { x: number; y: number }, grid: GraphGridView): { x: number; y: number } {
  if (!grid.enabled) return { x: point.x, y: point.y };
  const snap = (value: number) => Math.round(value / grid.cellSize) * grid.cellSize;
  return { x: snap(point.x), y: snap(point.y) };
}
