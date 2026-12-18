/** The grid of a graph: positions a graph computes are snapped to it, as the shell snaps what a user drags. */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";

export interface GraphGridView {
  enabled: boolean;
  cellSize: number;
  /** Whether the shell draws the dots; the grid snaps either way. */
  visible: boolean;
}

/** The side of a cell of the grid, the same in every graph: only the grid being on or off is a setting. */
export const GRID_CELL = 20;

export const NO_GRID: GraphGridView = { enabled: false, cellSize: GRID_CELL, visible: false };

export async function graphGridOf(mcl: MclAccess, locator: string, graphId: string): Promise<GraphGridView> {
  const [graph] = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } });
  // `grid_size` of older documents is ignored.
  // A graph without a value of `grid_visible` shows its grid.
  return { enabled: graph?.grid === true, cellSize: GRID_CELL, visible: graph?.grid_visible !== false };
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
