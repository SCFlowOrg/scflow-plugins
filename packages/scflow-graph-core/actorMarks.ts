/**
 * The marks beside a held item, on the upstream side for what comes in and on the downstream side for what goes out:
 * on the graph of an actor, the other actors and the sources, demands and gaps; on the graph of an actor or of a
 * network, the routes of its route-end flows; on the graph of a route, the sources, demands and gaps of the items of the
 * route. They are derived at each read and never stored. The marks of a side step off a link of the graph that would
 * run through them.
 */
import type { MclAccess } from "@scfloworg/core";
import { balanceOf } from "@scfloworg/module-scflow-core";
import { graphDomains } from "./domains";
import { productItemsOf } from "./productGraph";
import type { GraphEdgeView } from "./edges";
import { graphContext } from "./context";
import { pick, refId, type GraphNodeView } from "./index";
import { readWithEnds, runRecords as run } from "./modelActions";

type Row = Record<string, unknown>;

/** A mark is smaller than a node, and this far from its held item. */
const MARK = { width: 110, height: 40, gap: 30 };
/** The size of a node that declares none. */
const NODE_WIDTH = 120;
/** Between two marks of a side, and between a link and the marks that stepped off it. */
const MARK_SPACE = { between: 6, link: 8 };
/** A gap is loud, the outside of the network quiet, another actor in between. */
const COLOR = { actors: "#0ea5e9", routes: "#7c3aed", declared: "#94a3b8", missing: "#dc2626" };
const LABEL = { in: { declared: "Source", missing: "Missing source" }, out: { declared: "Demand", missing: "Missing destination" } } as const;

const query = async (mcl: MclAccess, locator: string, schema: string) => {
  const command = { kind: "query", schema };
  return readWithEnds(mcl, locator, command, await run(mcl, locator, command));
};

/**
 * The marks of the held items among `nodes` and their dashed links; none on the graph of a product. `drawn` gives the
 * edges of the graph: a route with an edge there tells its route-end flows itself, so they get no mark.
 */
export async function actorMarks(
  mcl: MclAccess, locator: string, graphId: string, nodes: readonly GraphNodeView[], language: string,
  drawn: readonly GraphEdgeView[] = [],
): Promise<{ nodes: GraphNodeView[]; edges: GraphEdgeView[] }> {
  const { actorId, routeId } = await graphContext(mcl, locator, graphId);
  const out = { nodes: [] as GraphNodeView[], edges: [] as GraphEdgeView[] };
  if ((await productItemsOf(mcl, locator, graphId)).length) return out;
  const [held, flows, conversions, lines, sources, demands, actors, items, itemTypes, flowTypes, graphs, routes] = await Promise.all(
    ["scflow.held_item", "scflow.flow", "scflow.conversion", "scflow.transformation_line", "scflow.source", "scflow.demand", "scflow.actor", "scflow.item", "scflow.item_type", "scflow.flow_type", "graph.flow_graph", "scflow.route"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const heldById = byId(held), actorById = byId(actors), itemById = byId(items), itemTypeById = byId(itemTypes), flowTypeById = byId(flowTypes);
  const shown = new Set<string>(await graphDomains(mcl, locator, graphId));
  const ends = (row: Row) => ({ from_held_item: refId(row.from_held_item) ?? "", to_held_item: refId(row.to_held_item) ?? "" });
  const onHeld = (row: Row) => ({ held_item: refId(row.held_item) ?? "" });
  // Judged on the whole model, so hiding a domain never opens a gap.
  const open = new Map(balanceOf({
    heldItems: held.map((h) => ({ id: String(h.id), holder: refId(h.holder) ?? "", item: refId(h.item) ?? "" })),
    flows: flows.map((f) => ({ ...ends(f), bidirectional: f.bidirectional === true })),
    conversions: conversions.map(ends),
    lines: lines.map((l) => ({ held_item: refId(l.held_item) ?? "", role: String(l.role) })),
    sources: sources.map(onHeld),
    demands: demands.map(onHeld),
  }).map((h) => [h.id, h.missing]));

  const domainOfFlow = (flow: Row) => String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "");
  const routeById = byId(routes);
  /** A route with an edge on this graph. */
  const withEdge = new Set(drawn.flatMap((edge) => (edge.kind === "route_leg" && edge.routeId ? [edge.routeId] : [])));
  /** The routes of the shown route-end flows that reach a held item from one side, with their names. */
  const fed = (heldId: string, direction: "in" | "out") => {
    const found = flows.flatMap((flow) => {
      const domain = domainOfFlow(flow);
      const route = refId(flow.route);
      if (!route || withEdge.has(route) || (domain && !shown.has(domain))) return [];
      const { from_held_item: from, to_held_item: to } = ends(flow);
      const [mine, theirs] = direction === "in" ? [to, from] : [from, to];
      const other = mine === heldId ? theirs : flow.bidirectional === true && theirs === heldId ? mine : "";
      return refId(heldById.get(other)?.holder) === route ? [{ id: route, flow: String(flow.id) }] : [];
    });
    const list = [...new Set(found.map((entry) => entry.id))].map((id) => ({ id, name: pick(routeById.get(id)?.name, language) })).sort((a, b) => a.name.localeCompare(b.name));
    return { list, flowIds: found.map((entry) => entry.flow) };
  };
  const named = (list: Array<{ name: string }>) => (list.length === 1 ? list[0]!.name : `${list.length}: ${list.map((entry) => entry.name).join(", ")}`);

  /** The other actors of the shown flows that reach a held item from one side, with their names. */
  const linked = (heldId: string, direction: "in" | "out") => {
    const found = flows.flatMap((flow) => {
      const domain = String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "");
      if (domain && !shown.has(domain)) return [];
      const { from_held_item: from, to_held_item: to } = ends(flow);
      const [mine, theirs] = direction === "in" ? [to, from] : [from, to];
      const other = mine === heldId ? theirs : flow.bidirectional === true && theirs === heldId ? mine : "";
      const actor = refId(heldById.get(other)?.holder);
      return actor && actor !== actorId && actorById.has(actor) ? [{ id: actor, flow: String(flow.id) }] : [];
    });
    const list = [...new Set(found.map((entry) => entry.id))].map((id) => ({ id, name: pick(actorById.get(id)!.name, language) })).sort((a, b) => a.name.localeCompare(b.name));
    return { list, flowIds: found.map((entry) => entry.flow) };
  };

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  /**
   * How far the marks of a side move from the level of their node: off the links to the content on that side, away
   * from the way those links go; 0 when none runs through them.
   */
  const stepOff = (node: GraphNodeView, side: number, count: number): number => {
    const half = (count * (MARK.height + MARK_SPACE.between) - MARK_SPACE.between) / 2;
    const near = (node.width ?? NODE_WIDTH) / 2 + MARK.gap;
    const slopes = drawn.flatMap((edge) => {
      const otherId = edge.source === node.id ? edge.target : edge.target === node.id ? edge.source : undefined;
      const other = otherId ? nodeById.get(otherId) : undefined;
      if (!other) return [];
      const reach = side * (other.x - node.x);
      if (reach <= near) return [];
      const slope = (other.y - node.y) / reach;
      const [low, high] = [slope * near, slope * Math.min(reach, near + MARK.width)].sort((a, b) => a - b) as [number, number];
      return low < half && high > -half ? [slope] : [];
    });
    if (!slopes.length) return 0;
    return (slopes.reduce((sum, slope) => sum + slope, 0) > 0 ? -1 : 1) * (half + MARK_SPACE.link);
  };

  const mirrored = graphs.find((graph) => graph.id === graphId)?.orientation === "right-to-left";
  for (const node of nodes) {
    const heldId = node.kind === "held_item" ? node.heldItemId : undefined;
    if (!heldId) continue;
    for (const direction of ["in", "out"] as const) {
      // On the graph of a route, the boxes have no mark, and the other ends of its flows are drawn.
      if (routeId && !node.ownerIsRoute) continue;
      const none = { list: [], flowIds: [] };
      const others = actorId ? linked(heldId, direction) : none;
      const through = routeId ? none : fed(heldId, direction);
      // Sources, demands and gaps are told on the graph of an actor and of a route.
      const inside = !!actorId || !!routeId;
      // One mark per declaration: several sources of a held item are told apart, and removed one at a time.
      const declared = inside ? (direction === "in" ? sources : demands).filter((row) => refId(row.held_item) === heldId).map((row) => String(row.id)) : [];
      const missing = inside && !declared.length && !!open.get(heldId)?.includes(direction === "in" ? "entry" : "exit");
      const marks: Array<Partial<GraphNodeView> & { id: string; label: string; color: string }> = [
        ...(others.list.length ? [{ id: "actors", color: COLOR.actors, linkedActors: others.list, flowIds: others.flowIds, label: named(others.list) }] : []),
        ...(through.list.length ? [{ id: "routes", color: COLOR.routes, linkedRoutes: through.list, flowIds: through.flowIds, label: named(through.list) }] : []),
        ...declared.map((declarationId) => ({ id: `boundary:${declarationId}`, color: COLOR.declared, missing: false, label: LABEL[direction].declared, declarationId })),
        ...(missing ? [{ id: "boundary", color: COLOR.missing, missing, label: LABEL[direction].missing }] : []),
      ];
      const side = (direction === "in") === mirrored ? 1 : -1;
      const step = marks.length ? stepOff(node, side, marks.length) : 0;
      marks.forEach(({ id, color, ...mark }, rank) => {
        const view: GraphNodeView = {
          ...mark, id: `mark:${direction}:${id}:${node.id}`, kind: "boundary", boundaryOf: node.id, boundaryHeld: heldId, direction,
          // The mark is in the box of the actor.
          ...(node.parentId ? { parentId: node.parentId } : {}),
          width: MARK.width, height: MARK.height,
          x: node.x + side * ((node.width ?? NODE_WIDTH) / 2 + MARK.gap + MARK.width / 2),
          y: node.y + step + (rank - (marks.length - 1) / 2) * (MARK.height + MARK_SPACE.between),
          style: { color, icon: "", shape: id.startsWith("boundary") ? (missing ? "round-rectangle" : "ellipse") : "hexagon" },
        };
        const [source, target] = direction === "in" ? [view.id, node.id] : [node.id, view.id];
        out.nodes.push(view);
        out.edges.push({ id: `edge:${view.id}`, kind: "boundary", source, target, domain: "", label: "", bidirectional: false, routing: "straight", taxiTurn: 0.5, curveDistance: 40, depth: 0, lineStyle: "dashed", color } as GraphEdgeView);
      });
    }
  }
  return out;
}
