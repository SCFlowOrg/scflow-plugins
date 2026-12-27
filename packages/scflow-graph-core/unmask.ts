/**
 * Showing a domain again moves nothing that was visible: what comes back keeps its place, unless it would cover
 * something there, and then it goes further down, to the first free place.
 */
import { GRID_CELL } from "./grid";
import type { GraphNodeView } from "./index";
import { NODE_GAP, NODE_SIZE } from "./placement";

interface Box { left: number; right: number; top: number; bottom: number }

/** A node is placed by its middle; a box covers what it holds, one margin around. */
function boxOf(node: GraphNodeView, held: readonly GraphNodeView[]): Box {
  if (held.length) {
    const boxes = held.map((child) => boxOf(child, []));
    return {
      left: Math.min(...boxes.map((box) => box.left)) - NODE_GAP,
      right: Math.max(...boxes.map((box) => box.right)) + NODE_GAP,
      top: Math.min(...boxes.map((box) => box.top)) - NODE_GAP,
      bottom: Math.max(...boxes.map((box) => box.bottom)) + NODE_GAP,
    };
  }
  const width = node.width || NODE_SIZE.width;
  const height = node.height || NODE_SIZE.height;
  return { left: node.x - width / 2, right: node.x + width / 2, top: node.y - height / 2, bottom: node.y + height / 2 };
}

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The new positions of the nodes that come back over something visible before, with what their boxes hold. */
export function freeRevealed(before: readonly GraphNodeView[], after: readonly GraphNodeView[]): Array<{ id: string; position: { x: number; y: number } }> {
  const shown = new Set(before.map((node) => node.id));
  // Marks are computed, they follow the node they stand by.
  const nodes = after.filter((node) => node.kind !== "boundary");
  const heldBy = (node: GraphNodeView) => nodes.filter((child) => child.parentId === node.id);
  const top = nodes.filter((node) => !node.parentId);
  const taken = top.filter((node) => shown.has(node.id)).map((node) => boxOf(node, heldBy(node)));
  const moves: Array<{ id: string; position: { x: number; y: number } }> = [];
  for (const node of top.filter((node) => !shown.has(node.id))) {
    const held = heldBy(node);
    const box = boxOf(node, held);
    let down = 0;
    while (taken.some((other) => overlap({ ...box, top: box.top + down, bottom: box.bottom + down }, other))) down += GRID_CELL;
    taken.push({ ...box, top: box.top + down, bottom: box.bottom + down });
    if (down) for (const moved of [node, ...held]) moves.push({ id: moved.id, position: { x: moved.x, y: moved.y + down } });
  }
  return moves;
}
