import { GRID_CELL } from "./grid";

/**
 * Standard size of a node that holds nothing, and the gap between two nodes (edge to edge, both axes): the only place
 * these values are written. They are the ones the framework gives (`ctx.graphs.nodeSize`); the plugin checks it at setup.
 */
export const NODE_SIZE = { width: 120, height: 60 };
export const NODE_GAP = 60;

/** Whether the standard size and the gap of the framework are the ones this package places with. */
export function matchesNodeMetrics(framework: { width: number; height: number; gap: number }): boolean {
  return framework.width === NODE_SIZE.width && framework.height === NODE_SIZE.height && framework.gap === NODE_GAP;
}
/** Height of the header of a lane, which sits on top of a vertical lane and on the left of a horizontal one. */
export const LANE_HEADER = 36;

export interface ContentGrid {
  columns: number;
  rows: number;
  /** Size of the actor node, margins included. */
  width: number;
  height: number;
}

/**
 * The room an actor node takes from what it holds, its held items and transformations laid out side by side in a grid
 * of standard nodes, one gap apart and one gap from the border: as square as possible, wider than tall.
 */
export function contentGrid(count: number): ContentGrid {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / columns));
  return {
    columns,
    rows,
    width: columns * NODE_SIZE.width + (columns - 1) * NODE_GAP + 2 * NODE_GAP,
    height: rows * NODE_SIZE.height + (rows - 1) * NODE_GAP + 2 * NODE_GAP,
  };
}

/** Where the node number `index` of an actor node holding `count` goes, from the top left corner of the node. */
export function contentSlot(index: number, count: number): { x: number; y: number } {
  const { columns } = contentGrid(count);
  return {
    x: NODE_GAP + (index % columns) * (NODE_SIZE.width + NODE_GAP),
    y: NODE_GAP + Math.floor(index / columns) * (NODE_SIZE.height + NODE_GAP),
  };
}
/** A flow between two things to level, with the depth the layout gives it (depth.ts); 1 when absent. */
export interface LevelLink {
  source: string;
  target: string;
  depth?: number;
  /** Flow domain of the link; absent when unknown. */
  domain?: string;
}

/** The domains along which goods and work move; the others come back against them. */
const MATERIAL = new Set(["physical", "service"]);

/**
 * The links that give the levels: once something physical moves, the physical and service ones only, because
 * information and money flow both ways and close cycles. A main domain chosen on the graph already gives no
 * level to the others, so every link is kept then.
 */
export function materialLinks<T extends LevelLink>(links: readonly T[], mainDomain = ""): readonly T[] {
  if (mainDomain || !links.some((link) => link.domain === "physical" && link.depth !== 0)) return links;
  return links.filter((link) => MATERIAL.has(link.domain ?? ""));
}

/**
 * Levels from the material links (`materialLinks`). A node on none of them takes the mean level of the nodes it
 * exchanges with.
 */
export function materialLevels(ids: string[], links: readonly LevelLink[], mainDomain = "", fixed: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const core = materialLinks(links, mainDomain);
  const levels = actorLevels(ids, core, fixed);
  if (core === links) return levels;
  const anchored = new Set([...core.flatMap(({ source, target }) => [source, target]), ...fixed.keys()]);
  const pending = new Set(ids.filter((id) => !anchored.has(id)));
  // Those next to the chain first, then those next to them.
  for (let grew = true; grew;) {
    const found = [...pending].flatMap((id) => {
      const near = links.flatMap(({ source, target }) => {
        const other = source === id ? target : target === id ? source : undefined;
        return other !== undefined && anchored.has(other) ? [levels.get(other) ?? 0] : [];
      });
      return near.length ? [[id, Math.round(near.reduce((a, b) => a + b, 0) / near.length)] as const] : [];
    });
    for (const [id, level] of found) {
      levels.set(id, level);
      anchored.add(id);
      pending.delete(id);
    }
    grew = found.length > 0;
  }
  return levels;
}

/** Where the lane of a scope goes: in the chain of the material flows, or beside it. */
export type LaneBand = "above" | "chain" | "below";

/**
 * A scope whose actors move nothing physical, in a network that does, sits beside the chain: below when it mostly
 * exchanges money, above when it mostly exchanges information.
 */
export function laneBand(members: readonly string[], links: readonly LevelLink[]): LaneBand {
  const own = new Set(members);
  if (!links.some((link) => link.domain === "physical")) return "chain";
  const mine = links.filter(({ source, target }) => own.has(source) || own.has(target));
  if (!mine.length || mine.some((link) => MATERIAL.has(link.domain ?? ""))) return "chain";
  const count = (domain: string) => mine.filter((link) => link.domain === domain).length;
  return count("financial") >= count("information") && count("financial") > 0 ? "below" : "above";
}

/**
 * Links pointing the way they push: a negative depth is traversed backwards and
 * a depth of 0 gives no level. `weight` is the number of levels it spans.
 */
export function forwardLinks(links: readonly LevelLink[]): Array<{ source: string; target: string; weight: number }> {
  return links.flatMap(({ source, target, depth = 1 }) => {
    if (depth === 0) return [];
    return [depth < 0 ? { source: target, target: source, weight: -depth } : { source, target, weight: depth }];
  });
}

/**
 * Presentation-only placement: cycles share a band; the condensed graph has
 * finite levels. A level given in `fixed` is kept: the links into it give it
 * nothing, and the others are placed around it.
 */
export function actorLevels(ids: string[], links: readonly LevelLink[], fixed: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const allowed = new Set(ids);
  const pushing = forwardLinks(links).filter(({ source, target }) => allowed.has(source) && allowed.has(target) && source !== target);
  const flows = pushing.filter(({ target }) => !fixed.has(target));
  const next = new Map(ids.map((id) => [id, new Set<string>()]));
  const previous = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const { source, target } of flows) {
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
  const spans = Array.from({ length: count }, () => new Map<number, number>());
  const incoming = Array.from({ length: count }, () => 0);
  for (const { source, target, weight } of flows) {
    const a = component.get(source), b = component.get(target);
    if (a === undefined || b === undefined || a === b) continue;
    if (!spans[a]!.has(b)) incoming[b] = (incoming[b] ?? 0) + 1;
    spans[a]!.set(b, Math.max(weight, spans[a]!.get(b) ?? 0));
  }
  const levels = Array.from({ length: count }, () => 0);
  // A fixed actor has no link into it, so it is a component of its own.
  const pinned = new Set<number>();
  for (const [id, level] of fixed) {
    const own = component.get(id);
    if (own === undefined) continue;
    levels[own] = level;
    pinned.add(own);
  }
  const fed = new Set<number>(incoming.flatMap((degree, id) => (degree > 0 ? [id] : [])));
  const queue = incoming.flatMap((degree, id) => degree === 0 ? [id] : []);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    if (!fed.has(id) && !pinned.has(id)) {
      // Fed only by nothing, but feeding a fixed actor: it goes just before it.
      const before = pushing.flatMap(({ source, target, weight }) => {
        const at = fixed.get(target);
        return component.get(source) === id && at !== undefined ? [at - weight] : [];
      });
      if (before.length) levels[id] = Math.max(0, Math.min(...before));
    }
    for (const [child, weight] of spans[id] ?? []) {
      levels[child] = Math.max(levels[child] ?? 0, (levels[id] ?? 0) + weight);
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
export function scopesAlongFlow(scopeIds: string[], links: readonly LevelLink[]): string[] {
  const levels = actorLevels(scopeIds, links);
  const order = new Map(scopeIds.map((id, index) => [id, index]));
  return [...scopeIds].sort((a, b) => (levels.get(a) ?? 0) - (levels.get(b) ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

/** Distance between the centres of two neighbours: one standard node and one gap, along a row and along a column. */
export const NODE_STEP = { x: NODE_SIZE.width + NODE_GAP, y: NODE_SIZE.height + NODE_GAP };
/**
 * Size of a lane holding `nodes` nodes one `step` apart, with its two margins, rounded up to
 * the grid: its step is always 20, so a lane has the same size whether it is snapped or not.
 */
const laneSpan = (nodes: number, step: number, margin: number, size: number, header = 0) => Math.ceil((header + margin * 2 + (nodes - 1) * step + size) / GRID_CELL) * GRID_CELL;
/** A vertical lane holds 2 nodes across and 2 down. */
export const DEFAULT_LANE_WIDTH = laneSpan(2, NODE_STEP.x, NODE_GAP, NODE_SIZE.width);
/** Every lane holds 2 nodes down. */
export const DEFAULT_LANE_HEIGHT = laneSpan(2, NODE_STEP.y, NODE_GAP, NODE_SIZE.height, LANE_HEADER);
/** The shortest length of a horizontal lane, 3 nodes across: the columns of the graph run along it. */
export const HORIZONTAL_LANE_LENGTH = laneSpan(3, NODE_STEP.x, NODE_GAP, NODE_SIZE.width, LANE_HEADER);
export const LANE_GAP = 50;