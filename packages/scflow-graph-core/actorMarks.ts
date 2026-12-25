/**
 * The marks of the graph of an actor: beside a held item, where it comes from (entry, upstream side) and where it goes
 * (exit, downstream side) when that is outside the actor. They are derived at each read and never stored.
 */
import type { MclAccess } from "@scfloworg/core";
import { balanceOf } from "@scfloworg/module-scflow-core";
import { graphDomains } from "./domains";
import type { GraphEdgeView } from "./edges";
import { graphActorOf, pick, refId, type GraphNodeView } from "./index";
import { readWithEnds, runRecords as run } from "./modelActions";

type Row = Record<string, unknown>;

/** A mark is smaller than a node, and this far from its held item. */
const MARK = { width: 110, height: 40, gap: 30 };
/** The size of a node that declares none. */
const NODE_WIDTH = 120;
/** A gap is loud, the outside of the network quiet, another actor in between. */
const COLOR = { actors: "#0ea5e9", declared: "#94a3b8", missing: "#dc2626" };
const LABEL = { in: { declared: "Source", missing: "Missing source" }, out: { declared: "Demand", missing: "Missing destination" } } as const;

const query = async (mcl: MclAccess, locator: string, schema: string) => {
  const command = { kind: "query", schema };
  return readWithEnds(mcl, locator, command, await run(mcl, locator, command));
};

/** The marks of the held items among `nodes` and their dashed links; none on another graph than that of an actor. */
export async function actorMarks(
  mcl: MclAccess, locator: string, graphId: string, nodes: readonly GraphNodeView[], language: string,
): Promise<{ nodes: GraphNodeView[]; edges: GraphEdgeView[] }> {
  const actorId = await graphActorOf(mcl, locator, graphId);
  const out = { nodes: [] as GraphNodeView[], edges: [] as GraphEdgeView[] };
  if (!actorId) return out;
  const [held, flows, conversions, lines, sources, demands, actors, items, itemTypes, flowTypes, graphs] = await Promise.all(
    ["scflow.item_at_actor", "scflow.flow", "scflow.conversion", "scflow.transformation_line", "scflow.source", "scflow.demand", "scflow.actor", "scflow.item", "scflow.item_type", "scflow.flow_type", "graph.flow_graph"]
      .map((schema) => query(mcl, locator, schema)),
  ) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
  const byId = (rows: Row[]) => new Map(rows.map((row) => [String(row.id), row]));
  const heldById = byId(held), actorById = byId(actors), itemById = byId(items), itemTypeById = byId(itemTypes), flowTypeById = byId(flowTypes);
  const shown = new Set<string>(await graphDomains(mcl, locator, graphId));
  const ends = (row: Row) => ({ from_held_item: refId(row.from_held_item) ?? "", to_held_item: refId(row.to_held_item) ?? "" });
  const onHeld = (row: Row) => ({ held_item: refId(row.held_item) ?? "" });
  // Judged on the whole model, so hiding a domain never opens a gap.
  const open = new Map(balanceOf({
    heldItems: held.map((h) => ({ id: String(h.id), actor: refId(h.actor) ?? "", item: refId(h.item) ?? "" })),
    flows: flows.map((f) => ({ ...ends(f), bidirectional: f.bidirectional === true })),
    conversions: conversions.map(ends),
    lines: lines.map((l) => ({ held_item: refId(l.held_item) ?? "", role: String(l.role) })),
    sources: sources.map(onHeld),
    demands: demands.map(onHeld),
  }).map((h) => [h.id, h.missing]));

  /** The other actors of the shown flows that reach a held item from one side, with their names. */
  const linked = (heldId: string, direction: "in" | "out") => {
    const ids = flows.flatMap((flow) => {
      const domain = String(flowTypeById.get(refId(flow.type) ?? "")?.domain ?? itemTypeById.get(refId(itemById.get(refId(flow.item) ?? "")?.type) ?? "")?.domain ?? "");
      if (domain && !shown.has(domain)) return [];
      const { from_held_item: from, to_held_item: to } = ends(flow);
      const [mine, theirs] = direction === "in" ? [to, from] : [from, to];
      const other = mine === heldId ? theirs : flow.bidirectional === true && theirs === heldId ? mine : "";
      const actor = refId(heldById.get(other)?.actor);
      return actor && actor !== actorId && actorById.has(actor) ? [actor] : [];
    });
    return [...new Set(ids)].map((id) => ({ id, name: pick(actorById.get(id)!.name, language) })).sort((a, b) => a.name.localeCompare(b.name));
  };

  const mirrored = graphs.find((graph) => graph.id === graphId)?.orientation === "right-to-left";
  for (const node of nodes) {
    const heldId = node.kind === "item_at_actor" ? node.itemAtActorId : undefined;
    if (!heldId) continue;
    for (const direction of ["in", "out"] as const) {
      const others = linked(heldId, direction);
      const declared = (direction === "in" ? sources : demands).some((row) => refId(row.held_item) === heldId);
      const missing = !declared && !!open.get(heldId)?.includes(direction === "in" ? "entry" : "exit");
      const marks: Array<Partial<GraphNodeView> & { id: string; label: string; color: string }> = [
        ...(others.length ? [{
          id: "actors", color: COLOR.actors, linkedActors: others,
          label: others.length === 1 ? others[0]!.name : `${others.length}: ${others.map((other) => other.name).join(", ")}`,
        }] : []),
        ...(declared || missing ? [{ id: "boundary", color: missing ? COLOR.missing : COLOR.declared, missing, label: LABEL[direction][missing ? "missing" : "declared"] }] : []),
      ];
      const side = (direction === "in") === mirrored ? 1 : -1;
      marks.forEach(({ id, color, ...mark }, rank) => {
        const view: GraphNodeView = {
          ...mark, id: `mark:${direction}:${id}:${node.id}`, kind: "boundary", boundaryOf: node.id, boundaryHeld: heldId, direction,
          width: MARK.width, height: MARK.height,
          x: node.x + side * ((node.width ?? NODE_WIDTH) / 2 + MARK.gap + MARK.width / 2),
          y: node.y + (rank - (marks.length - 1) / 2) * (MARK.height + 6),
          style: { color, icon: "", shape: id === "actors" ? "hexagon" : missing ? "round-rectangle" : "ellipse" },
        };
        const [source, target] = direction === "in" ? [view.id, node.id] : [node.id, view.id];
        out.nodes.push(view);
        out.edges.push({ id: `edge:${view.id}`, kind: "boundary", source, target, domain: "", label: "", bidirectional: false, routing: "straight", taxiTurn: 0.5, curveDistance: 40, depth: 0, lineStyle: "dashed", color } as GraphEdgeView);
      });
    }
  }
  return out;
}
