/**
 * The room a container takes, from what it holds: its child actors, held items and transformations, laid out
 * side by side in a grid of standard nodes, one gap apart and one gap from the border. Pure.
 */

/** Standard size of a node that holds nothing, and the gap between two nodes (edge to edge, both axes). */
export const NODE_SIZE = { width: 120, height: 60 };
export const NODE_GAP = 60;
/** Height of the header of a lane, which sits on top of a vertical lane and on the left of a horizontal one. */
export const LANE_HEADER = 36;

export interface ContainerGrid {
  columns: number;
  rows: number;
  /** Size of the container, margins included. */
  width: number;
  height: number;
}

/** The grid of a container holding `count` nodes: as square as possible, wider than tall. */
export function containerGrid(count: number): ContainerGrid {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / columns));
  return {
    columns,
    rows,
    width: columns * NODE_SIZE.width + (columns - 1) * NODE_GAP + 2 * NODE_GAP,
    height: rows * NODE_SIZE.height + (rows - 1) * NODE_GAP + 2 * NODE_GAP,
  };
}

/** Where the node number `index` of a container holding `count` goes, from the top left corner of the container. */
export function containerSlot(index: number, count: number): { x: number; y: number } {
  const { columns } = containerGrid(count);
  return {
    x: NODE_GAP + (index % columns) * (NODE_SIZE.width + NODE_GAP),
    y: NODE_GAP + Math.floor(index / columns) * (NODE_SIZE.height + NODE_GAP),
  };
}
