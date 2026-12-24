/**
 * The graph of a product: a graph with `graph_product` records follows those items. Its content is the lineage of the
 * items and its positions come from dagre, both computed from the model at each read: it has no node record.
 *
 * A held item of the lineage gets a marker on each side where the model leaves it open (no entry, no exit) or
 * declares the outside (a source, a demand). The balance is judged on the whole model, so a branch that is not
 * drawn never opens one.
 */
import * as dagre from "@dagrejs/dagre";
import type { MclAccess } from "@scfloworg/core";
import { balanceOf } from "@scfloworg/module-scflow-core";
import { optionalGraphRows, refId } from "./index";
import { lineageOf, type Lineage, type LineageView } from "./lineage";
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

/** Which way the graph of a product looks; both when it says nothing. */
export async function productViewOf(mcl: MclAccess, locator: string, graphId: string): Promise<LineageView> {
  const view = (await query(mcl, locator, "graph.flow_graph")).find((g) => g.id === graphId)?.product_view;
  return view === "upstream" || view === "downstream" ? view : "both";
}

/** A side of a held item that leads outside what is modelled: declared, or missing. */
export interface Boundary {
  held: string;
  direction: "in" | "out";
  missing: boolean;
}

/** The lineage a graph of a product draws, and the open or declared sides of its held items. */
async function productContent(mcl: MclAccess, locator: string, graphId: string): Promise<{ lineage: Lineage; boundaries: Boundary[] } | undefined> {
  const items = await productItemsOf(mcl, locator, graphId);
  if (!items.length) return undefined;
  const [held, flows, conversions, lines, itemRows, itemTypes, sources, demands] = await Promise.all(
    ["scflow.item_at_actor", "scflow.flow", "scflow.conversion", "scflow.transformation_line", "scflow.item", "scflow.item_type", "scflow.source", "scflow.demand"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const typeOfItem = new Map(itemRows.map((i) => [String(i.id), refId(i.type) ?? ""]));
  const domainOfType = new Map(itemTypes.map((t) => [String(t.id), String(t.domain ?? "")]));
  const ends = (row: Row) => ({ id: String(row.id), from: refId(row.from_held_item) ?? "", to: refId(row.to_held_item) ?? "" });
  const onHeld = (row: Row) => ({ held_item: refId(row.held_item) ?? "" });
  const model = {
    held: held.map((h) => ({ id: String(h.id), item: refId(h.item) ?? "" })),
    flows: flows.map((f) => ({ ...ends(f), bidirectional: f.bidirectional === true })),
    conversions: conversions.map(ends),
    lines: lines.map((l) => ({
      id: String(l.id), transformation: refId(l.transformation) ?? "", role: l.role === "produced" ? "produced" as const : "consumed" as const, held: refId(l.held_item) ?? "",
    })),
    domainOf: (item: string) => domainOfType.get(typeOfItem.get(item) ?? "") ?? "",
    sources: sources.map((s) => onHeld(s).held_item),
  };
  const lineage = lineageOf(model, items, await productViewOf(mcl, locator, graphId));
  const open = new Map(balanceOf({
    heldItems: held.map((h) => ({ id: String(h.id), actor: refId(h.actor) ?? "", item: refId(h.item) ?? "" })),
    flows: model.flows.map((f) => ({ from_held_item: f.from, to_held_item: f.to, bidirectional: f.bidirectional })),
    conversions: model.conversions.map((c) => ({ from_held_item: c.from, to_held_item: c.to })),
    lines: model.lines.map((l) => ({ held_item: l.held, role: l.role })),
    sources: sources.map(onHeld),
    demands: demands.map(onHeld),
  }).map((h) => [h.id, h.missing]));
  const supplied = new Set(model.sources);
  const consumed = new Set(demands.map((d) => onHeld(d).held_item));
  const boundaries = [...lineage.held].flatMap((id): Boundary[] => [
    ...(open.get(id)?.includes("entry") || supplied.has(id) ? [{ held: id, direction: "in" as const, missing: !supplied.has(id) }] : []),
    ...(open.get(id)?.includes("exit") || consumed.has(id) ? [{ held: id, direction: "out" as const, missing: !consumed.has(id) }] : []),
  ]);
  return { lineage, boundaries };
}

/** The lineage a graph of a product draws; undefined for any other graph. */
export async function productLineage(mcl: MclAccess, locator: string, graphId: string): Promise<Lineage | undefined> {
  return (await productContent(mcl, locator, graphId))?.lineage;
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
  const content = await productContent(mcl, locator, graphId);
  if (!content) return undefined;
  const { lineage } = content;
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
  // Outside every actor: what a marker stands for is not in the model, or not inside the network.
  const markers = content.boundaries
    .filter((b) => layout.hasNode(`product:held:${b.held}`))
    .map((b) => ({ ...b, id: `product:${b.direction}:${b.held}` }));
  for (const marker of markers) layout.setNode(marker.id, { ...NODE_SIZE });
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
  for (const marker of markers) {
    const held = `product:held:${marker.held}`;
    link(...(marker.direction === "in" ? [marker.id, held] : [held, marker.id]) as [string, string], marker.id);
  }
  dagre.layout(layout);

  const at = (id: string) => ({ x: Math.round(layout.node(id).x), y: Math.round(layout.node(id).y) });
  const records: Row[] = [
    ...[...boxes].map((actor) => ({ id: actorNodeId(actor), kind: "actor", actor, ...at(actorNodeId(actor)) })),
    ...leaves.map((leaf) => ({ id: leaf.id, ...leaf.record, ...at(leaf.id) })),
    ...markers.map((m) => ({ id: m.id, kind: "boundary", item_at_actor: m.held, direction: m.direction, missing: m.missing, ...at(m.id) })),
  ];
  return { records, parentOfActor };
}
