/** Presentation-only placement: cycles share a band; the condensed graph has finite levels. */
export function actorLevels(ids: string[], flows: Array<{ source: string; target: string }>): Map<string, number> {
  const allowed = new Set(ids);
  const next = new Map(ids.map((id) => [id, new Set<string>()]));
  const previous = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const { source, target } of flows) {
    if (!allowed.has(source) || !allowed.has(target)) continue;
    next.get(source)?.add(target);
    previous.get(target)?.add(source);
  }
  const seen = new Set<string>();
  const order: string[] = [];
  // Iterative finishing-order DFS avoids stack overflow on long chains.
  for (const root of ids) {
    if (seen.has(root)) continue;
    const stack: Array<[string, boolean]> = [[root, false]];
    while (stack.length) {
      const entry = stack.pop();
      if (!entry) break;
      const [id, finished] = entry;
      if (finished) { order.push(id); continue; }
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push([id, true]);
      for (const child of next.get(id) ?? []) if (!seen.has(child)) stack.push([child, false]);
    }
  }
  const component = new Map<string, number>();
  let count = 0;
  for (const root of order.reverse()) {
    if (component.has(root)) continue;
    const stack = [root];
    while (stack.length) {
      const id = stack.pop();
      if (id === undefined || component.has(id)) continue;
      component.set(id, count);
      for (const parent of previous.get(id) ?? []) stack.push(parent);
    }
    count++;
  }
  const links = Array.from({ length: count }, () => new Set<number>());
  const incoming = Array.from({ length: count }, () => 0);
  for (const { source, target } of flows) {
    const a = component.get(source), b = component.get(target);
    if (a === undefined || b === undefined || a === b || links[a]?.has(b)) continue;
    links[a]?.add(b);
    incoming[b] = (incoming[b] ?? 0) + 1;
  }
  const levels = Array.from({ length: count }, () => 0);
  const queue = incoming.flatMap((degree, id) => degree === 0 ? [id] : []);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === undefined) continue;
    for (const child of links[id] ?? []) {
      levels[child] = Math.max(levels[child] ?? 0, (levels[id] ?? 0) + 1);
      incoming[child] = (incoming[child] ?? 0) - 1;
      if (incoming[child] === 0) queue.push(child);
    }
  }
  return new Map(ids.map((id) => [id, levels[component.get(id) ?? 0] ?? 0]));
}

/**
 * Scopes in the order of the flows between them, upstream first: a scope whose actors send to another comes
 * before it. Scopes with no flow between them, and scopes of one cycle, keep the order they were given.
 */
export function scopesAlongFlow(scopeIds: string[], links: Array<{ source: string; target: string }>): string[] {
  const levels = actorLevels(scopeIds, links);
  const order = new Map(scopeIds.map((id, index) => [id, index]));
  return [...scopeIds].sort((a, b) => (levels.get(a) ?? 0) - (levels.get(b) ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

export const DEFAULT_LANE_WIDTH = 480;
export const DEFAULT_LANE_HEIGHT = 200;
export const LANE_GAP = 50;