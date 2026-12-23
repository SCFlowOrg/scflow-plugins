/**
 * The graph of a product: a graph with `graph_product` records follows those items. Its content is the lineage of the
 * items and its positions come from dagre, both computed from the model at each read: it has no node record.
 */
import * as dagre from "@dagrejs/dagre";
import type { MclAccess } from "@scfloworg/core";
import { optionalGraphRows, refId } from "./index";
import { lineageOf, type Lineage } from "./lineage";
import { readWithEnds, runRecords as run } from "./modelActions";
import { NODE_SIZE } from "./placement";

type Row = Record<string, unknown>;

/** The items a graph follows; none for any other graph. */
export async function productItemsOf(mcl: MclAccess, locator: string, graphId: string): Promise<string[]> {
  const rows = await optionalGraphRows(mcl, locator, "graph.graph_product");
  return rows.filter((row) => refId(row.graph) === graphId).flatMap((row) => refId(row.item) ?? []);
}

/** The graphs of products of a document. */
export async function productGraphIds(mcl: MclAccess, locator: string): Promise<Set<string>> {
  return new Set((await optionalGraphRows(mcl, locator, "graph.graph_product")).flatMap((row) => refId(row.graph) ?? []));
}

const query = async (mcl: MclAccess, locator: string, schema: string) => {
  const command = { kind: "query", schema };
  return readWithEnds(mcl, locator, command, (await mcl.runCommand(locator, command as never)).after as Row[]);
};

/** The lineage a graph of a product draws; undefined for any other graph. */
export async function productLineage(mcl: MclAccess, locator: string, graphId: string): Promise<Lineage | undefined> {
  const items = await productItemsOf(mcl, locator, graphId);
  if (!items.length) return undefined;
  const [held, flows, conversions, lines, itemRows, itemTypes] = await Promise.all(
    ["scflow.item_at_actor", "scflow.flow", "scflow.conversion", "scflow.transformation_line", "scflow.item", "scflow.item_type"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[]];
  const typeOfItem = new Map(itemRows.map((i) => [String(i.id), refId(i.type) ?? ""]));
  const domainOfType = new Map(itemTypes.map((t) => [String(t.id), String(t.domain ?? "")]));
  const ends = (row: Row) => ({ id: String(row.id), from: refId(row.from_held_item) ?? "", to: refId(row.to_held_item) ?? "" });
  return lineageOf({
    held: held.map((h) => ({ id: String(h.id), item: refId(h.item) ?? "" })),
    flows: flows.map((f) => ({ ...ends(f), bidirectional: f.bidirectional === true })),
    conversions: conversions.map(ends),
    lines: lines.map((l) => ({
      id: String(l.id), transformation: refId(l.transformation) ?? "", role: l.role === "produced" ? "produced" as const : "consumed" as const, held: refId(l.held_item) ?? "",
    })),
    domainOf: (item) => domainOfType.get(typeOfItem.get(item) ?? "") ?? "",
  }, items);
}

/** The nodes of a graph of a product, shaped as node records, and the node that holds each actor node. */
export interface ProductNodes {
  records: Row[];
  parentOfActor: Map<string, string>;
}

const actorNodeId = (id: string) => `product:actor:${id}`;

/**
 * The actors that hold the lineage are boxes around their held items and transformations, the interior of an actor
 * inside its box. Dagre places the whole, along the reading direction of the graph.
 */
export async function productNodes(mcl: MclAccess, locator: string, graphId: string): Promise<ProductNodes | undefined> {
  const lineage = await productLineage(mcl, locator, graphId);
  if (!lineage) return undefined;
  const [graphs, held, flows, conversions, lines, transformations, actors, scopes] = await Promise.all(
    ["graph.flow_graph", "scflow.item_at_actor", "scflow.flow", "scflow.conversion", "scflow.transformation_line", "scflow.transformation", "scflow.actor", "scflow.scope"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const rankdir = graphs.find((g) => g.id === graphId)?.orientation === "right-to-left" ? "RL" : "LR";
  const actorById = new Map(actors.map((a) => [String(a.id), a]));
  const scopeById = new Map(scopes.map((s) => [String(s.id), s]));
  /** The actor whose interior holds this one, through the scopes of that interior. */
  const ownerAbove = (actorId: string): string | undefined => {
    const seen = new Set<string>();
    for (let id = refId(actorById.get(actorId)?.scope); id && !seen.has(id); id = refId(scopeById.get(id)?.parent_scope)) {
      seen.add(id);
      const owner = refId(scopeById.get(id)?.owner_actor);
      if (owner) return owner;
    }
    return undefined;
  };

  const leaves = [
    ...held.filter((h) => lineage.held.has(String(h.id))).map((h) => ({ id: `product:held:${h.id}`, actor: refId(h.actor) ?? "", record: { kind: "item_at_actor", item_at_actor: String(h.id) } })),
    ...transformations.filter((t) => lineage.transformations.has(String(t.id))).map((t) => ({ id: `product:transformation:${t.id}`, actor: refId(t.actor) ?? "", record: { kind: "transformation", transformation: String(t.id) } })),
  ].filter((leaf) => actorById.has(leaf.actor));

  const boxes = new Set<string>();
  const parentOfActor = new Map<string, string>();
  for (const leaf of leaves) {
    for (let actor: string | undefined = leaf.actor; actor && !boxes.has(actor); actor = ownerAbove(actor)) {
      boxes.add(actor);
      const owner = ownerAbove(actor);
      if (owner) parentOfActor.set(actor, actorNodeId(owner));
    }
  }

  const layout = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  layout.setGraph({ rankdir, nodesep: 30, ranksep: 60, edgesep: 20 });
  layout.setDefaultEdgeLabel(() => ({}));
  for (const actor of boxes) layout.setNode(actorNodeId(actor), {});
  for (const leaf of leaves) {
    layout.setNode(leaf.id, { ...NODE_SIZE });
    layout.setParent(leaf.id, actorNodeId(leaf.actor));
  }
  for (const [actor, parent] of parentOfActor) layout.setParent(actorNodeId(actor), parent);
  const heldNode = (id: unknown) => `product:held:${refId(id)}`;
  const link = (from: string, to: string, name: string) => {
    if (from !== to && layout.hasNode(from) && layout.hasNode(to)) layout.setEdge(from, to, {}, name);
  };
  for (const [rows, kept] of [[flows, lineage.flows], [conversions, lineage.conversions]] as const) {
    for (const row of rows) if (kept.has(String(row.id))) link(heldNode(row.from_held_item), heldNode(row.to_held_item), String(row.id));
  }
  for (const line of lines) {
    if (!lineage.lines.has(String(line.id))) continue;
    const ends = [heldNode(line.held_item), `product:transformation:${refId(line.transformation)}`] as const;
    const [from, to] = line.role === "produced" ? [ends[1], ends[0]] : ends;
    link(from, to, String(line.id));
  }
  dagre.layout(layout);

  const at = (id: string) => ({ x: Math.round(layout.node(id).x), y: Math.round(layout.node(id).y) });
  const records: Row[] = [
    ...[...boxes].map((actor) => ({ id: actorNodeId(actor), kind: "actor", actor, ...at(actorNodeId(actor)) })),
    ...leaves.map((leaf) => ({ id: leaf.id, ...leaf.record, ...at(leaf.id) })),
  ];
  return { records, parentOfActor };
}
