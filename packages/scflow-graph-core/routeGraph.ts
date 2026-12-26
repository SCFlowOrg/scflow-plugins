/**
 * The graph of a route: the inside of one route and, around it, the actors of its stops in outline. Its nodes are
 * records, as on the graph of an actor. A position once set stays; `graph/arrange` computes them all again.
 */
import type { MclAccess } from "@scfloworg/core";
import { graphGridOf, snapPoint } from "./grid";
import { runRecords as run } from "./modelActions";
import { actorLevels, NODE_GAP, NODE_SIZE } from "./placement";

type Row = Record<string, unknown>;

const refOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).id ?? "") : "");

/** The actors of the stops of a route, once each, in the order of the stops. */
export async function routeStopActors(mcl: MclAccess, locator: string, routeId: string): Promise<string[]> {
  const stops = await run(mcl, locator, { kind: "query", schema: "scflow.route_stop" });
  const own = stops.filter((stop) => refOf(stop.route) === routeId).sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0));
  return [...new Set(own.map((stop) => refOf(stop.actor)))];
}

const rowsOf = (mcl: MclAccess, locator: string, schema: string) => run(mcl, locator, { kind: "query", schema });

/**
 * Adds to the graph of a route what it lacks: the box of each stop actor, the held items the route touches there, and
 * what the route holds and transforms. With `arrange`, every node of the graph is also placed again. Returns the ids
 * of the new nodes.
 */
export async function placeRouteContent(mcl: MclAccess, locator: string, graphId: string, routeId: string, arrange = false): Promise<string[]> {
  const [actors, held, transformations, flows, lines, records, graphs] = await Promise.all([
    routeStopActors(mcl, locator, routeId),
    rowsOf(mcl, locator, "scflow.held_item"),
    rowsOf(mcl, locator, "scflow.transformation"),
    rowsOf(mcl, locator, "scflow.flow"),
    rowsOf(mcl, locator, "scflow.transformation_line"),
    run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } }),
    run(mcl, locator, { kind: "query", schema: "graph.flow_graph", filters: { id: graphId } }),
  ]);
  const own = flows.filter((flow) => refOf(flow.route) === routeId);
  const inner = new Set(transformations.filter((t) => refOf(t.holder) === routeId).map((t) => String(t.id)));
  const innerLines = lines.filter((line) => inner.has(refOf(line.transformation)));
  const holderOf = new Map(held.map((h) => [String(h.id), refOf(h.holder)]));
  const stopSet = new Set(actors);
  /** The held items of the stop actors that the route touches. */
  const touched = new Set([
    ...own.flatMap((flow) => [refOf(flow.from_held_item), refOf(flow.to_held_item)]),
    ...innerLines.map((line) => refOf(line.held_item)),
  ].filter((id) => stopSet.has(holderOf.get(id) ?? "")));
  const recorded = new Set(records.flatMap((node) => refOf(node.held_item) || []));
  /** What each box shows: what the route touches and what was put there. */
  const boxed = new Map(actors.map((actor) => [actor, held.map((h) => String(h.id)).filter((id) => holderOf.get(id) === actor && (touched.has(id) || recorded.has(id)))]));
  const free = [
    ...held.filter((h) => refOf(h.holder) === routeId).map((h) => ({ kind: "held_item" as const, id: String(h.id) })),
    ...[...inner].map((id) => ({ kind: "transformation" as const, id })),
  ];

  // ---- the places: the givers upstream, the content of the route in the middle, the receivers downstream ----
  const gives = new Set([...own.map((flow) => holderOf.get(refOf(flow.from_held_item))), ...innerLines.filter((line) => line.role !== "produced").map((line) => holderOf.get(refOf(line.held_item)))]);
  const receives = new Set([...own.map((flow) => holderOf.get(refOf(flow.to_held_item))), ...innerLines.filter((line) => line.role === "produced").map((line) => holderOf.get(refOf(line.held_item)))]);
  const upstream = (actor: string, index: number) => (gives.has(actor) === receives.has(actor) ? index < (actors.length - 1) / 2 : gives.has(actor));
  const links = [
    ...innerLines.map((line) => {
      const [item, transformation] = [refOf(line.held_item), refOf(line.transformation)];
      return line.role === "produced" ? { source: transformation, target: item } : { source: item, target: transformation };
    }),
    ...(await rowsOf(mcl, locator, "scflow.conversion")).map((c) => ({ source: refOf(c.from_held_item), target: refOf(c.to_held_item) })),
  ].filter((link) => free.some((f) => f.id === link.source) && free.some((f) => f.id === link.target))
    .map((link) => ({ ...link, depth: 1, domain: "" }));
  const levels = actorLevels(free.map((f) => f.id), links);
  const last = Math.max(0, ...free.map((f) => levels.get(f.id) ?? 0));

  const stepY = NODE_SIZE.height + NODE_GAP;
  /** A column holds a box and its margins, and leaves room for the labels of the flows. */
  const stepX = 2 * (NODE_SIZE.width + NODE_GAP);
  interface Slot { actor?: string; ids: string[]; height: number }
  const columns: Slot[][] = Array.from({ length: last + 3 }, () => []);
  actors.forEach((actor, index) => {
    const ids = boxed.get(actor)!;
    columns[upstream(actor, index) ? 0 : last + 2]!.push({ actor, ids, height: Math.max(1, ids.length) * stepY + NODE_GAP });
  });
  for (const content of free) columns[(levels.get(content.id) ?? 0) + 1]!.push({ ids: [content.id], height: stepY });
  const heights = columns.map((column) => column.reduce((total, slot) => total + slot.height, 0));
  const tallest = Math.max(0, ...heights);

  const grid = await graphGridOf(mcl, locator, graphId);
  const mirrored = graphs[0]?.orientation === "right-to-left";
  /** Centres of the contents, and the position of each actor node. */
  const places = new Map<string, { x: number; y: number }>();
  columns.forEach((column, index) => {
    const x = NODE_SIZE.width + stepX * (mirrored ? columns.length - 1 - index : index);
    let y = NODE_SIZE.height + Math.round((tallest - heights[index]!) / 2);
    for (const slot of column) {
      slot.ids.forEach((id, i) => places.set(id, snapPoint({ x, y: y + i * stepY }, grid)));
      // A box starts one gap before what it holds; an actor the route touches nowhere is a plain node.
      if (slot.actor) places.set(slot.actor, snapPoint(slot.ids.length ? { x: x - NODE_GAP, y: y - NODE_GAP } : { x, y }, grid));
      y += slot.height;
    }
  });

  // ---- the records: what the graph lacks, then every place again on request ----
  const wanted = [
    ...actors.map((id) => ({ kind: "actor" as const, id, box: undefined as string | undefined })),
    ...[...boxed].flatMap(([box, ids]) => ids.map((id) => ({ kind: "held_item" as const, id, box }))),
    ...free.map((content) => ({ ...content, box: undefined as string | undefined })),
  ];
  const entityOf = (node: Row) => refOf(node[node.kind === "held_item" ? "held_item" : node.kind === "transformation" ? "transformation" : "actor"]);
  const drawn = new Set(records.map(entityOf));
  const at = (node: Row) => ({ x: Number(node.x ?? 0), y: Number(node.y ?? 0) });
  // A box is around what it holds: only the other nodes take room.
  const occupied = records.filter((node) => !(node.kind === "actor" && boxed.get(entityOf(node))?.length)).map(at);
  const inputs = wanted.filter((entry) => !drawn.has(entry.id)).map((entry) => {
    const beside = entry.box ? records.filter((node) => node.kind === "held_item" && holderOf.get(entityOf(node)) === entry.box).map(at) : [];
    let place = beside.length ? { x: beside[0]!.x, y: Math.max(...beside.map((p) => p.y)) + stepY } : places.get(entry.id)!;
    const container = entry.kind === "actor" && !!boxed.get(entry.id)?.length;
    if (!arrange && !container) {
      while (occupied.some((p) => Math.abs(p.x - place.x) < NODE_SIZE.width && Math.abs(p.y - place.y) < NODE_SIZE.height)) place = snapPoint({ x: place.x, y: place.y + stepY }, grid);
    }
    if (!container) occupied.push(place);
    return { graph: graphId, kind: entry.kind, [entry.kind]: entry.id, ...place };
  });
  const created = inputs.length ? await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs }) : [];
  if (arrange) {
    const repeats = new Map<string, number>();
    for (const node of [...records, ...created]) {
      const place = places.get(entityOf(node));
      if (!place) continue;
      // A held item drawn several times: its nodes one below the other.
      const rank = repeats.get(entityOf(node)) ?? 0;
      repeats.set(entityOf(node), rank + 1);
      await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: String(node.id) }, input: snapPoint({ x: place.x + rank * 24, y: place.y + rank * 24 }, grid) });
    }
  }
  return created.map((node) => String(node.id));
}
