/**
 * The places of what a box holds, when it is first drawn: in columns, along the flows. Pure: it knows ids, links and
 * sides, not actors or graphs.
 */
import { actorLevels, contentGrid, NODE_GAP, NODE_SIZE, NODE_STEP, type LevelLink } from "./placement";
import { orderStacks } from "./stackOrder";

export interface ContentLayout {
  /** From the position of the actor node to the centre of each box. */
  slots: Map<string, { x: number; y: number }>;
  columns: number;
  /** Size of the actor node, margins included. */
  width: number;
  height: number;
}

export interface ContentFlows {
  /** Every held item and transformation of the actor, drawn or not: an undrawn one still orders the others. */
  all: readonly string[];
  /** Conversions and transformation lines between them. */
  links: readonly LevelLink[];
  /** What a flow with the outside brings in, and takes out. */
  inputs: ReadonlySet<string>;
  outputs: ReadonlySet<string>;
}

export interface ContentLayoutOptions {
  rightToLeft?: boolean;
  /** A box that may not be wider wraps its columns, in reading order. */
  maxColumns?: number;
}

/**
 * Places `ids` in columns by the levels their links give: what only comes in goes first, what only goes out last, and
 * what both comes in and goes out with no link in the middle. What nothing orders takes the free places. With nothing
 * to order, the grid of `contentGrid`.
 */
export function contentLayout(ids: readonly string[], flows: ContentFlows, { rightToLeft = false, maxColumns = Infinity }: ContentLayoutOptions = {}): ContentLayout {
  const { all, links, inputs, outputs } = flows;
  const linked = new Set(links.flatMap(({ source, target }) => [source, target]));
  const feeds = new Set(links.map(({ source }) => source));
  const levels = actorLevels([...all], links);
  const deepest = Math.max(0, ...[...linked].map((id) => levels.get(id) ?? 0));
  const last = Math.max(deepest, inputs.size && outputs.size ? 1 : 0);
  const columnOf = (id: string): number | undefined => {
    if (outputs.has(id) && !feeds.has(id) && (linked.has(id) || !inputs.has(id))) return last;
    if (linked.has(id)) return levels.get(id) ?? 0;
    if (inputs.has(id)) return outputs.has(id) ? Math.floor(last / 2) : 0;
    return undefined;
  };
  const ordered = ids.filter((id) => columnOf(id) !== undefined);
  const free = ids.filter((id) => columnOf(id) === undefined);
  const used = [...new Set(ordered.map((id) => columnOf(id)!))].sort((a, b) => a - b);
  const stacks = new Map(used.map((column) => [String(column), ordered.filter((id) => columnOf(id) === column)]));
  const sorted = orderStacks(stacks, new Map(ordered.map((id) => [id, columnOf(id)!])), links);
  const wanted = used.length ? Math.max(used.length, free.length ? contentGrid(ids.length).columns : 0) : contentGrid(ids.length).columns;
  const columns = Math.max(1, Math.min(wanted, maxColumns));
  const cells = new Map<string, { column: number; row: number }>();
  const taken = new Set<string>();
  const set = (id: string, column: number, row: number) => {
    cells.set(id, { column, row });
    taken.add(`${column}:${row}`);
  };
  const inOrder = used.flatMap((column) => sorted.get(String(column))!);
  if (used.length > columns) inOrder.forEach((id, index) => set(id, index % columns, Math.floor(index / columns)));
  else used.forEach((column, index) => sorted.get(String(column))!.forEach((id, row) => set(id, index, row)));
  let next = 0;
  for (const id of free) {
    while (taken.has(`${next % columns}:${Math.floor(next / columns)}`)) next++;
    set(id, next % columns, Math.floor(next / columns));
  }
  const rows = Math.max(1, ...[...cells.values()].map(({ row }) => row + 1));
  const slots = new Map(ids.map((id) => {
    const { column, row } = cells.get(id)!;
    // Read from the right when the graph flows from the right; boxes nothing orders keep their grid.
    const across = rightToLeft && used.length ? columns - 1 - column : column;
    return [id, { x: NODE_GAP + across * NODE_STEP.x, y: NODE_GAP + row * NODE_STEP.y }];
  }));
  return {
    slots,
    columns,
    width: columns * NODE_SIZE.width + (columns - 1) * NODE_GAP + 2 * NODE_GAP,
    height: rows * NODE_SIZE.height + (rows - 1) * NODE_GAP + 2 * NODE_GAP,
  };
}
