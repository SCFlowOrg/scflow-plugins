/**
 * The bill of materials of the items a graph follows: each item with, below it, what the transformations that make it
 * consume. A component used twice is repeated under each parent. Flows are not drawn: they only tell where a consumed
 * item is made, or comes from.
 */

export interface BomModel {
  held: readonly { id: string; item: string; holder: string }[];
  flows: readonly { from: string; to: string; bidirectional?: boolean }[];
  lines: readonly { transformation: string; role: "consumed" | "produced"; held: string }[];
  /** Whether an item is one a bill of materials lists. */
  listed: (item: string) => boolean;
}

export interface BomNode {
  /** The path from the root: unique, and the same from one read to the next. */
  key: string;
  parent?: string;
  /** `variant`: one of the several ways the item above it is obtained. */
  kind: "item" | "variant";
  item: string;
  /** Item: a held item it stands for, the one consumed for a component. */
  held?: string;
  /** Variant: one of its transformations; none when it comes as it is. */
  transformation?: string;
  /** Who makes it, or where it comes from; empty on an item that has variants, which say it. */
  holders: string[];
  /** A component made, or coming from, elsewhere than where its parent consumes it. */
  elsewhere?: boolean;
}

/** A way an item is obtained: its components, each with the held items that consume it, and who does. */
interface Way {
  components: Map<string, string[]>;
  holders: Set<string>;
  transformation?: string;
}

export function bomTree(model: BomModel, items: readonly string[]): BomNode[] {
  const heldById = new Map(model.held.map((h) => [h.id, h]));
  const incoming = new Map<string, string[]>();
  const enter = (from: string, to: string) => (incoming.get(to) ?? incoming.set(to, []).get(to)!).push(from);
  for (const flow of model.flows) {
    enter(flow.from, flow.to);
    if (flow.bidirectional) enter(flow.to, flow.from);
  }
  const consumed = new Map<string, string[]>();
  const makers = new Map<string, string[]>();
  for (const line of model.lines) {
    if (line.role === "consumed") (consumed.get(line.transformation) ?? consumed.set(line.transformation, []).get(line.transformation)!).push(line.held);
    else (makers.get(line.held) ?? makers.set(line.held, []).get(line.held)!).push(line.transformation);
  }

  /** The ways to obtain what some held items hold, looked for up the flows that bring it. */
  const waysOf = (start: readonly string[]): Way[] => {
    const seen = new Set<string>();
    const queue = [...start];
    const ways = new Map<string, Way>();
    const way = (components: Map<string, string[]>, holder: string, transformation?: string) => {
      const key = [...components.keys()].sort().join("|");
      const found = ways.get(key) ?? ways.set(key, { components, holders: new Set(), transformation }).get(key)!;
      found.holders.add(holder);
    };
    while (queue.length) {
      const id = queue.shift()!;
      const held = heldById.get(id);
      if (!held || seen.has(id)) continue;
      seen.add(id);
      const from = incoming.get(id) ?? [];
      queue.push(...from);
      const made = makers.get(id) ?? [];
      for (const transformation of made) {
        const components = new Map<string, string[]>();
        for (const input of consumed.get(transformation) ?? []) {
          const item = heldById.get(input)?.item;
          if (item && model.listed(item)) (components.get(item) ?? components.set(item, []).get(item)!).push(input);
        }
        way(components, held.holder, transformation);
      }
      if (!from.length && !made.length) way(new Map(), held.holder);
    }
    // A held item nothing makes nor brings, beside one that is made, is only unused: it is no way to obtain the item.
    const all = [...ways.values()];
    const transformed = all.filter((w) => w.transformation);
    return transformed.length && start.length > 1 ? transformed : all;
  };

  const out: BomNode[] = [];
  const expand = (node: BomNode, start: readonly string[], ancestors: ReadonlySet<string>, consumer?: string) => {
    const ways = waysOf(start);
    const holders = [...new Set(ways.flatMap((w) => [...w.holders]))];
    if (consumer && holders.length && !holders.includes(consumer)) node.elsewhere = true;
    // An item among its own ancestors is shown once more, and not opened again.
    const again = ancestors.has(node.item);
    const below = (parent: BomNode, way: Way) => {
      for (const [item, inputs] of way.components) {
        const child: BomNode = { key: `${parent.key}/${item}`, parent: parent.key, kind: "item", item, held: inputs[0], holders: [] };
        out.push(child);
        expand(child, inputs, new Set([...ancestors, node.item]), heldById.get(inputs[0]!)?.holder);
      }
    };
    if (ways.length <= 1 || again) {
      node.holders = holders;
      if (!again && ways[0]) below(node, ways[0]);
      return;
    }
    ways.forEach((way, index) => {
      const variant: BomNode = { key: `${node.key}/~${index}`, parent: node.key, kind: "variant", item: node.item, holders: [...way.holders], transformation: way.transformation };
      out.push(variant);
      below(variant, way);
    });
  };

  for (const item of items) {
    const held = model.held.filter((h) => h.item === item).map((h) => h.id);
    const root: BomNode = { key: item, kind: "item", item, held: held[0], holders: [] };
    out.push(root);
    expand(root, held, new Set());
  }
  return out;
}

/** The places of a tree drawn from the top: the leaves side by side, each parent over the middle of its children. */
export function bomPlaces(nodes: readonly BomNode[], step: { x: number; y: number }): Map<string, { x: number; y: number }> {
  const children = new Map<string, string[]>();
  for (const node of nodes) if (node.parent) (children.get(node.parent) ?? children.set(node.parent, []).get(node.parent)!).push(node.key);
  const places = new Map<string, { x: number; y: number }>();
  let column = 0;
  const place = (key: string, depth: number): number => {
    const own = (children.get(key) ?? []).map((child) => place(child, depth + 1));
    const x = own.length ? (own[0]! + own[own.length - 1]!) / 2 : column++ * step.x;
    places.set(key, { x: Math.round(x), y: depth * step.y });
    return x;
  };
  for (const node of nodes) if (!node.parent) place(node.key, 0);
  return places;
}
