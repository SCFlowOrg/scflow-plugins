/**
 * The layout of what a container holds, by the flow: the items that come in at the entry, the items that go out at the
 * exit, and between them the transformations and the child actors by their own flows. Columns follow the direction of
 * the graph and the nodes of a column are ordered to limit the crossings. Pure.
 */
import { NODE_GAP, NODE_SIZE } from "./containerLayout";
import { actorLevels } from "./placement";
import { orderStacks } from "./stackOrder";

export interface ContainerNode {
  id: string;
  /** Fed from outside the container: a held item a flow carries in, a child actor a flow comes to. */
  inbound?: boolean;
  /** Feeding the outside: a held item a flow carries out, a child actor a flow leaves. */
  outbound?: boolean;
}

export interface ContainerLayout {
  /** The centre of each node from the centre of the container node, along the columns and across them. */
  positions: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
}

export function layoutContainer(
  nodes: readonly ContainerNode[],
  links: ReadonlyArray<{ source: string; target: string }>,
  rightToLeft = false,
): ContainerLayout {
  const ids = nodes.map((n) => n.id);
  const known = new Set(ids);
  const inside = links.filter((l) => known.has(l.source) && known.has(l.target) && l.source !== l.target);
  const hasBefore = new Set(inside.map((l) => l.target));
  const hasAfter = new Set(inside.map((l) => l.source));
  // What comes in sits at the entry, whatever else is known of it.
  const fixed = new Map(nodes.filter((n) => n.inbound && !hasBefore.has(n.id)).map((n) => [n.id, 0] as const));
  const levels = actorLevels(ids, inside, fixed);
  // What only goes out and is linked to nothing inside sits at the exit, in the last column.
  const loose = nodes.filter((n) => n.outbound && !n.inbound && !hasBefore.has(n.id) && !hasAfter.has(n.id));
  const looseIds = new Set(loose.map((n) => n.id));
  const others = ids.filter((id) => !looseIds.has(id));
  const last = Math.max(0, ...others.map((id) => levels.get(id) ?? 0));
  for (const id of looseIds) levels.set(id, others.length ? Math.max(last, 1) : 0);
  const top = Math.max(0, ...ids.map((id) => levels.get(id) ?? 0));
  const stacks = new Map<string, string[]>();
  for (const id of ids) {
    const key = String(levels.get(id) ?? 0);
    stacks.set(key, [...(stacks.get(key) ?? []), id]);
  }
  const ordered = orderStacks(stacks, levels, inside);
  const rows = Math.max(1, ...[...ordered.values()].map((stack) => stack.length));
  const stepX = NODE_SIZE.width + NODE_GAP, stepY = NODE_SIZE.height + NODE_GAP;
  const positions = new Map<string, { x: number; y: number }>();
  for (const [key, stack] of ordered) {
    const column = rightToLeft ? top - Number(key) : Number(key);
    // A stack shorter than the tallest one is spread over the same height.
    const space = Math.round(((rows - stack.length) * stepY) / (stack.length + 1));
    stack.forEach((id, index) => positions.set(id, { x: NODE_GAP + column * stepX, y: NODE_GAP + space * (index + 1) + index * stepY }));
  }
  return {
    positions,
    width: (top + 1) * NODE_SIZE.width + top * NODE_GAP + 2 * NODE_GAP,
    height: rows * NODE_SIZE.height + (rows - 1) * NODE_GAP + 2 * NODE_GAP,
  };
}
