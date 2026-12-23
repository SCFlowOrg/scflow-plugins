/**
 * The strict lineage of items, walked from held item to held item through flows, conversions and transformations.
 * Upstream holds only what leads to a held item of an item followed, downstream only what such a held item
 * becomes: neither turns sideways, so co-products and the other uses of a component are left out. Pure.
 */
export interface LineageModel {
  held: readonly { id: string; item: string }[];
  flows: readonly { id: string; from: string; to: string; bidirectional?: boolean }[];
  conversions: readonly { id: string; from: string; to: string }[];
  /** `role`: whether the transformation consumes or produces the held item. */
  lines: readonly { id: string; transformation: string; role: "consumed" | "produced"; held: string }[];
  /** The flow domain of an item; `""` when unknown. */
  domainOf: (item: string) => string;
}

/** The entities of a lineage, by id. */
export interface Lineage {
  held: Set<string>;
  transformations: Set<string>;
  flows: Set<string>;
  conversions: Set<string>;
  lines: Set<string>;
}

interface Arc {
  from: string;
  to: string;
  schema?: "flows" | "conversions" | "lines";
  id?: string;
}

/** A transformation is a step between what it consumes and what it produces; its key cannot be a held item id. */
const step = (transformation: string) => `t:${transformation}`;

/** The lineage of `items`, kept in the flow domains of those items. */
export function lineageOf(model: LineageModel, items: readonly string[]): Lineage {
  const followed = new Set(items);
  const domains = new Set(items.map(model.domainOf));
  const allowed = new Set(model.held.filter((h) => domains.has(model.domainOf(h.item))).map((h) => h.id));
  const usable = (key: string) => key.startsWith("t:") || allowed.has(key);
  const arcs: Arc[] = [
    ...model.flows.flatMap((f): Arc[] => [
      { from: f.from, to: f.to, schema: "flows", id: f.id },
      ...(f.bidirectional ? [{ from: f.to, to: f.from, schema: "flows" as const, id: f.id }] : []),
    ]),
    ...model.conversions.map((c): Arc => ({ from: c.from, to: c.to, schema: "conversions", id: c.id })),
    ...model.lines.map((l): Arc => (l.role === "produced"
      ? { from: step(l.transformation), to: l.held, schema: "lines", id: l.id }
      : { from: l.held, to: step(l.transformation), schema: "lines", id: l.id })),
  ].filter((arc) => usable(arc.from) && usable(arc.to));

  const seeds = model.held.filter((h) => followed.has(h.item)).map((h) => h.id);
  const reach = (from: "from" | "to", to: "from" | "to") => {
    const next = new Map<string, string[]>();
    for (const arc of arcs) (next.get(arc[from]) ?? next.set(arc[from], []).get(arc[from])!).push(arc[to]);
    const seen = new Set(seeds);
    const pending = [...seeds];
    while (pending.length) {
      for (const key of next.get(pending.pop()!) ?? []) {
        if (!seen.has(key)) {
          seen.add(key);
          pending.push(key);
        }
      }
    }
    return seen;
  };
  const sides = [reach("to", "from"), reach("from", "to")];

  const lineage: Lineage = { held: new Set(), transformations: new Set(), flows: new Set(), conversions: new Set(), lines: new Set() };
  for (const key of new Set(sides.flatMap((side) => [...side]))) {
    if (key.startsWith("t:")) lineage.transformations.add(key.slice(2));
    else lineage.held.add(key);
  }
  // An arc belongs to one side whole: one from upstream to downstream that goes round the items is a sideway.
  for (const arc of arcs) {
    if (arc.schema && sides.some((side) => side.has(arc.from) && side.has(arc.to))) lineage[arc.schema].add(arc.id!);
  }
  return lineage;
}
