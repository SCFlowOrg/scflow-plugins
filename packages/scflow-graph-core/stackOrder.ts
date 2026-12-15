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
