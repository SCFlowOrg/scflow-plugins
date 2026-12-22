/**
 * The order of the nodes of a stack, to limit the crossings of the edges between stacks. A stack is the nodes of
 * one level in one lane. Pure: it knows ids, stacks and links, not actors or lanes.
 */

export interface StackLink {
  source: string;
  target: string;
}

/**
 * Orders the nodes of every stack by the mean position of their neighbours in the other stacks (the barycentre
 * heuristic), sweeping from the first level to the last and back. A position is the rank in the stack, relative to its
 * size, so stacks of different sizes compare. Ties keep the order given, which is the order of creation, and a node
 * with no neighbour keeps its position.
 */
export function orderStacks(
  stacks: ReadonlyMap<string, readonly string[]>,
  levelOf: ReadonlyMap<string, number>,
  links: readonly StackLink[],
  sweeps = 4,
): Map<string, string[]> {
  const order = new Map([...stacks].map(([key, ids]) => [key, [...ids]]));
  const stackOf = new Map([...stacks].flatMap(([key, ids]) => ids.map((id) => [id, key] as const)));
  const before = new Map<string, string[]>();
  const after = new Map<string, string[]>();
  for (const { source, target } of links) {
    const [from, to] = [stackOf.get(source), stackOf.get(target)];
    if (from === undefined || to === undefined || from === to) continue;
    before.set(target, [...(before.get(target) ?? []), source]);
    after.set(source, [...(after.get(source) ?? []), target]);
  }
  const position = new Map<string, number>();
  const rank = (key: string) => {
    const ids = order.get(key) ?? [];
    ids.forEach((id, index) => position.set(id, (index + 0.5) / ids.length));
  };
  for (const key of order.keys()) rank(key);
  const keys = [...order.keys()].sort((a, b) => (levelOf.get(order.get(a)![0]!) ?? 0) - (levelOf.get(order.get(b)![0]!) ?? 0));
  const sweep = (sequence: string[], neighbours: Map<string, string[]>) => {
    for (const key of sequence) {
      const ids = order.get(key)!;
      const centre = (id: string) => {
        const around = (neighbours.get(id) ?? []).map((other) => position.get(other)).filter((value): value is number => value !== undefined);
        return around.length ? around.reduce((total, value) => total + value, 0) / around.length : position.get(id)!;
      };
      const sorted = ids.map((id, index) => ({ id, index, centre: centre(id) })).sort((a, b) => a.centre - b.centre || a.index - b.index);
      order.set(key, sorted.map((entry) => entry.id));
      rank(key);
    }
  };
  for (let i = 0; i < sweeps; i++) {
    sweep(keys, before);
    sweep([...keys].reverse(), after);
  }
  return order;
}

/** A stack to place: its nodes in their order, and the room it may spread over along the stacks. */
export interface PlacedStack {
  ids: readonly string[];
  level: number;
  /** Where the first node of the stack may start. */
  top: number;
  /** Length of the room, the gap after the last node included. */
  height: number;
  /** Length a stack with no neighbour is spread over, at most the room. */
  spread: number;
}

/** What a node takes in its stack: its step (itself and the gap after it), and its middle from its position. */
export interface NodeExtent {
  step: number;
  middle: number;
}

/**
 * Places the nodes of every stack as close as possible to the mean height of their neighbours in the other stacks,
 * in their order, one step apart and inside the room of their stack. A node with no neighbour of known height aims at
 * the place an even spread of its stack gives it. The stacks are relaxed in turns, then aligned from the first level
 * to the last on the neighbours of the levels before, so a node with one such neighbour is at its height when there is
 * room. `fixed` gives the middles of the nodes that do not move. Returns the position of each node of the stacks.
 */
export function alignStacks(
  stacks: readonly PlacedStack[],
  extentOf: (id: string) => NodeExtent,
  links: readonly StackLink[],
  fixed: ReadonlyMap<string, number> = new Map(),
  sweeps = 4,
): Map<string, number> {
  const ordered = [...stacks].sort((a, b) => a.level - b.level);
  const stackOf = new Map(ordered.flatMap((stack) => stack.ids.map((id) => [id, stack] as const)));
  const before = new Map<string, string[]>();
  const after = new Map<string, string[]>();
  for (const { source, target } of links) {
    if (stackOf.get(source) === stackOf.get(target)) continue;
    before.set(target, [...(before.get(target) ?? []), source]);
    after.set(source, [...(after.get(source) ?? []), target]);
  }
  const total = (ids: readonly string[]) => ids.reduce((sum, id) => sum + extentOf(id).step, 0);
  const spread = new Map<string, number>();
  for (const { ids, top, spread: over } of ordered) {
    const slack = Math.max(0, over - total(ids)) / (ids.length + 1);
    let at = top + slack;
    for (const id of ids) {
      spread.set(id, at);
      at += extentOf(id).step + slack;
    }
  }
  const position = new Map(spread);
  const middleOf = (id: string) => {
    const at = position.get(id);
    return at === undefined ? fixed.get(id) : at + extentOf(id).middle;
  };
  const place = ({ ids, top, height }: PlacedStack, upstreamFirst: boolean) => {
    // Taking the steps of the nodes above from each aim leaves values that only have to keep their order.
    let above = 0;
    const blocks: Array<{ sum: number; count: number }> = [];
    for (const id of ids) {
      const upstream = before.get(id) ?? [];
      const around = upstreamFirst && upstream.some((other) => middleOf(other) !== undefined) ? upstream : [...upstream, ...(after.get(id) ?? [])];
      const middles = around.map(middleOf).filter((value): value is number => value !== undefined);
      const aim = middles.length ? middles.reduce((sum, value) => sum + value, 0) / middles.length - extentOf(id).middle : spread.get(id)!;
      blocks.push({ sum: aim - above, count: 1 });
      above += extentOf(id).step;
      // Two blocks out of order share their mean.
      while (blocks.length > 1 && blocks.at(-2)!.sum / blocks.at(-2)!.count > blocks.at(-1)!.sum / blocks.at(-1)!.count) {
        const last = blocks.pop()!;
        blocks.at(-1)!.sum += last.sum;
        blocks.at(-1)!.count += last.count;
      }
    }
    const room = top + Math.max(0, height - total(ids));
    let offset = 0;
    let index = 0;
    for (const block of blocks) {
      const start = Math.min(room, Math.max(top, block.sum / block.count));
      for (let i = 0; i < block.count; i++) {
        const id = ids[index++]!;
        position.set(id, Math.round(start + offset));
        offset += extentOf(id).step;
      }
    }
  };
  for (let i = 0; i < sweeps; i++) {
    for (const stack of ordered) place(stack, false);
    for (const stack of [...ordered].reverse()) place(stack, false);
  }
  for (const stack of ordered) place(stack, true);
  return position;
}

/** The crossings between the edges of two neighbouring stacks, for a test or a comparison: pairs of links that swap. */
export function crossings(order: ReadonlyMap<string, readonly string[]>, links: readonly StackLink[]): number {
  const rank = new Map([...order].flatMap(([key, ids]) => ids.map((id, index) => [id, { key, index }] as const)));
  const used = links.filter((l) => rank.has(l.source) && rank.has(l.target) && rank.get(l.source)!.key !== rank.get(l.target)!.key);
  let count = 0;
  for (const [i, a] of used.entries()) for (const b of used.slice(i + 1)) {
    const [as, at, bs, bt] = [rank.get(a.source)!, rank.get(a.target)!, rank.get(b.source)!, rank.get(b.target)!];
    if (as.key !== bs.key || at.key !== bt.key) continue;
    if ((as.index - bs.index) * (at.index - bt.index) < 0) count++;
  }
  return count;
}
