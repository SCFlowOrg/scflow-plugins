/**
 * The graph of a product: a graph with `graph_product` records follows those items. Its content is the lineage of the
 * items and its positions come from dagre, both computed from the model at each read: it has no node record.
 *
 * A held item of the lineage gets a marker on each side where the model leaves it open (no entry, no exit) or
 * declares the outside (a source, a demand). The balance is judged on the whole model, so a branch that is not
 * drawn never opens one.
 */
import { edgeDrawn, lineLinks, nodeTransformations } from "./transformations";
import * as dagre from "@dagrejs/dagre";
import type { MclAccess } from "@scfloworg/core";
import { balanceOf } from "@scfloworg/module-scflow-core";
import { FLOW_DOMAINS, graphDomains } from "./domains";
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

/** How the graph of a product is drawn; along the flows when it says nothing. */
export async function productLayoutOf(mcl: MclAccess, locator: string, graphId: string): Promise<"flow" | "bom"> {
  return (await query(mcl, locator, "graph.flow_graph")).find((g) => g.id === graphId)?.product_layout === "bom" ? "bom" : "flow";
}

/** A side of a held item that leads outside what is modelled: declared, or missing. */
export interface Boundary {
  held: string;
  direction: "in" | "out";
  missing: boolean;
  /** The source or the demand the side stands for; none when it is missing. */
  declaration?: string;
}

/** The lineage a graph of a product draws, and the open or declared sides of its held items. */
async function productContent(mcl: MclAccess, locator: string, graphId: string): Promise<{ lineage: Lineage; layout: Lineage; boundaries: Boundary[] } | undefined> {
  const items = await productItemsOf(mcl, locator, graphId);
  if (!items.length) return undefined;
  const [held, flows, lines, itemRows, itemTypes, sources, demands] = await Promise.all(
    ["scflow.held_item", "scflow.flow", "scflow.transformation_line", "scflow.item", "scflow.item_type", "scflow.source", "scflow.demand"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const typeOfItem = new Map(itemRows.map((i) => [String(i.id), refId(i.type) ?? ""]));
  const domainOfType = new Map(itemTypes.map((t) => [String(t.id), String(t.domain ?? "")]));
  const ends = (row: Row) => ({ id: String(row.id), from: refId(row.from_held_item) ?? "", to: refId(row.to_held_item) ?? "" });
  const onHeld = (row: Row) => ({ held_item: refId(row.held_item) ?? "" });
  const model = {
    held: held.map((h) => ({ id: String(h.id), item: refId(h.item) ?? "" })),
    flows: flows.map((f) => ({ ...ends(f), bidirectional: f.bidirectional === true })),
    lines: lines.map((l) => ({
      id: String(l.id), transformation: refId(l.transformation) ?? "", role: l.role === "produced" ? "produced" as const : "consumed" as const, held: refId(l.held_item) ?? "",
    })),
    domainOf: (item: string) => domainOfType.get(typeOfItem.get(item) ?? "") ?? "",
    sources: sources.map((s) => onHeld(s).held_item),
  };
  const view = await productViewOf(mcl, locator, graphId);
  const lineage = lineageOf(model, items, view, await graphDomains(mcl, locator, graphId));
  // The layout covers every domain, so that filtering moves nothing.
  const layout = lineageOf(model, items, view, FLOW_DOMAINS);
  const open = new Map(balanceOf({
    heldItems: held.map((h) => ({ id: String(h.id), holder: refId(h.holder) ?? "", item: refId(h.item) ?? "" })),
    flows: model.flows.map((f) => ({ from_held_item: f.from, to_held_item: f.to, bidirectional: f.bidirectional })),
    lines: model.lines.map((l) => ({ held_item: l.held, role: l.role })),
    sources: sources.map(onHeld),
    demands: demands.map(onHeld),
  }).map((h) => [h.id, h.missing]));
  /** One side of a held item: a marker per declaration, else one for the gap. */
  const side = (id: string, direction: "in" | "out", rows: Row[], end: "entry" | "exit"): Boundary[] => {
    const declared = rows.filter((row) => onHeld(row).held_item === id);
    if (declared.length) return declared.map((row) => ({ held: id, direction, missing: false, declaration: String(row.id) }));
    return open.get(id)?.includes(end) ? [{ held: id, direction, missing: true }] : [];
  };
  const boundaries = [...layout.held].flatMap((id) => [...side(id, "in", sources, "entry"), ...side(id, "out", demands, "exit")]);
  return { lineage, layout, boundaries };
}

/** The lineage a graph of a product draws; undefined for any other graph. */
export async function productLineage(mcl: MclAccess, locator: string, graphId: string): Promise<Lineage | undefined> {
  return (await productContent(mcl, locator, graphId))?.lineage;
}

/** The nodes of a graph of a product, shaped as node records, and the node that holds each actor node. */
export interface ProductNodes {
  records: Row[];
}

const actorNodeId = (id: string) => `product:actor:${id}`;

/**
 * The actors that hold the lineage are boxes around their held items and transformations. Dagre places the whole,
 * along the reading direction of the graph.
 */
export async function productNodes(mcl: MclAccess, locator: string, graphId: string): Promise<ProductNodes | undefined> {
  const content = await productContent(mcl, locator, graphId);
  if (!content) return undefined;
  const { lineage, layout: whole } = content;
  const [graphs, held, flows, lines, transformations, actors] = await Promise.all(
    ["graph.flow_graph", "scflow.held_item", "scflow.flow", "scflow.transformation_line", "scflow.transformation", "scflow.actor"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const rankdir = graphs.find((g) => g.id === graphId)?.orientation === "right-to-left" ? "RL" : "LR";
  const actorById = new Map(actors.map((a) => [String(a.id), a]));

  // A transformation drawn as edges takes no place of its own.
  const drawnAsEdges = edgeDrawn(lines, await nodeTransformations(mcl, locator, graphId));

  const leaves = [
    ...held.filter((h) => whole.held.has(String(h.id))).map((h) => ({ id: `product:held:${h.id}`, actor: refId(h.holder) ?? "", record: { kind: "held_item", held_item: String(h.id) } })),
    ...transformations.filter((t) => whole.transformations.has(String(t.id)) && !drawnAsEdges.has(String(t.id))).map((t) => ({ id: `product:transformation:${t.id}`, actor: refId(t.holder) ?? "", record: { kind: "transformation", transformation: String(t.id) } })),
  ].filter((leaf) => actorById.has(leaf.actor));

  const boxes = new Set(leaves.map((leaf) => leaf.actor));

  const layout = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  layout.setGraph({ rankdir, nodesep: 30, ranksep: 60, edgesep: 20 });
  layout.setDefaultEdgeLabel(() => ({}));
  for (const actor of boxes) layout.setNode(actorNodeId(actor), {});
  for (const leaf of leaves) {
    layout.setNode(leaf.id, { ...NODE_SIZE });
    layout.setParent(leaf.id, actorNodeId(leaf.actor));
  }
  // Outside every actor: what a marker stands for is not in the model, or not inside the network.
  const markers = content.boundaries
    .filter((b) => layout.hasNode(`product:held:${b.held}`))
    .map((b) => ({ ...b, id: `product:${b.direction}:${b.held}${b.declaration ? `:${b.declaration}` : ""}` }));
  for (const marker of markers) layout.setNode(marker.id, { ...NODE_SIZE });
  const heldNode = (id: unknown) => `product:held:${refId(id)}`;
  const link = (from: string, to: string, name: string) => {
    if (from !== to && layout.hasNode(from) && layout.hasNode(to)) layout.setEdge(from, to, {}, name);
  };
  for (const row of flows) if (whole.flows.has(String(row.id))) link(heldNode(row.from_held_item), heldNode(row.to_held_item), String(row.id));
  const inside = lines.filter((line) => whole.lines.has(String(line.id)));
  const nodeOfLineEnd = (id: string) => (layout.hasNode(`product:held:${id}`) ? `product:held:${id}` : `product:transformation:${id}`);
  lineLinks(inside, drawnAsEdges).forEach(({ source, target }, index) => link(nodeOfLineEnd(source), nodeOfLineEnd(target), `line:${index}`));
  for (const marker of markers) {
    const held = `product:held:${marker.held}`;
    link(...(marker.direction === "in" ? [marker.id, held] : [held, marker.id]) as [string, string], marker.id);
  }
  dagre.layout(layout);

  const at = (id: string) => ({ x: Math.round(layout.node(id).x), y: Math.round(layout.node(id).y) });
  // Placed with everything, drawn with the lineage in the shown domains.
  const drawn = new Set([...lineage.held].map((id) => `product:held:${id}`).concat([...lineage.transformations].map((id) => `product:transformation:${id}`)));
  // A closed actor keeps its place and draws nothing of what it holds.
  const closed = new Set((await optionalGraphRows(mcl, locator, "graph.graph_node"))
    .filter((row) => refId(row.graph) === graphId && row.closed === true).map((row) => refId(row.actor) ?? ""));
  const inLineage = leaves.filter((leaf) => drawn.has(leaf.id));
  const shownLeaves = inLineage.filter((leaf) => !closed.has(leaf.actor));
  const records: Row[] = [
    ...[...new Set(inLineage.map((leaf) => leaf.actor))].map((actor) => ({ id: actorNodeId(actor), kind: "actor", actor, ...(closed.has(actor) ? { closed: true } : {}), ...at(actorNodeId(actor)) })),
    ...shownLeaves.map((leaf) => ({ id: leaf.id, ...leaf.record, ...at(leaf.id) })),
    ...markers.filter((m) => shownLeaves.some((leaf) => leaf.id === `product:held:${m.held}`)).map((m) => ({ id: m.id, kind: "boundary", held_item: m.held, direction: m.direction, missing: m.missing, ...(m.declaration ? { declaration: m.declaration } : {}), ...at(m.id) })),
  ];
  return { records };
}
