import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, ensureGraph, executeModelAction, groupFlows, namesLabel, placeActors,
  projectEdges, resetEdges, setNodeCollapsed, shapeEdge,
} from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
type Row = Record<string, any>;

/** Three actors A, B, C in one graph, item types in two domains, and a helper creating flows between them. */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as Row[];
  const act = <T = Row>(id: string, params: Row) => executeModelAction<T>(mcl, locator, id, params);
  const plant = await act("scflow/create_actor_type", { name: "Plant", domains: ["physical", "information"] });
  const actors = [] as Row[];
  for (const name of ["A", "B", "C"]) actors.push(await act("scflow/create_actor", { name: name, type: plant.id }));
  const graph = await ensureGraph(mcl, locator);
  const nodes = await placeActors(mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 });
  const part = await act("scflow/create_item_type", { name: "Part", domain: "physical" });
  const doc = await act("scflow/create_item_type", { name: "Document", domain: "information" });
  const items = new Map<string, string>();
  const item = async (name: string, type: Row) => {
    const created = await act("scflow/create_item", { name: name, type: type.id });
    for (const a of actors) await act("scflow/hold_item", { actor: a.id, item: created.id });
    items.set(name, String(created.id));
    return String(created.id);
  };
  const index = (name: string) => ["A", "B", "C"].indexOf(name);
  /** A flow from one actor to another. */
  const flow = async (from: string, to: string, itemName?: string, extra: Row = {}) => {
    const created = await act("scflow/create_flow", {
      source: actors[index(from)]!.id, destination: actors[index(to)]!.id,
      ...(itemName ? { item: items.get(itemName) ?? await item(itemName, part) } : {}), ...extra,
    });
    return String(created.id);
  };
  const edges = () => projectEdges(mcl, locator, graph, "en");
  const records = () => run({ kind: "query", schema: "graph.graph_edge", filters: { graph } });
  return { mcl, locator, run, act, graph, actors, nodes: nodes as [string, string, string], item, part, doc, flow, drawn: edges, records };
}

test("one flow is a group of one; flows between the same actors share the edge, with the directions present", async () => {
  const { flow, drawn, nodes, records } = await setup();
  const bolt = await flow("A", "B", "Bolt");
  const [single] = await drawn();
  expect(single).toMatchObject({ kind: "flow_group", source: nodes[0], target: nodes[1], bidirectional: false, label: "Bolt", domain: "physical", flowIds: [bolt] });
  const nut = await flow("A", "B", "Nut");
  let [group, ...rest] = await drawn();
  expect(rest).toEqual([]);
  expect(group).toMatchObject({ id: single!.id, label: "Bolt, Nut" });
  expect(group!.flowIds!.sort()).toEqual([bolt, nut].sort());
  // A flow the other way gives the one edge two arrows.
  const back = await flow("B", "A", "Screw");
  [group, ...rest] = await drawn();
  expect(rest).toEqual([]);
  expect(group).toMatchObject({ bidirectional: true, label: "Bolt, Nut, Screw" });
  expect(group!.flowIds).toContain(back);
  // Drawing writes no record.
  expect(await records()).toEqual([]);
});

test("untyped flows group by domain, typed flows by flow type", async () => {
  const { act, flow, drawn, item, doc } = await setup();
  await item("Order", doc);
  const delivery = await act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  const returns = await act("scflow/create_flow_type", { name: "Return", domain: "physical", direction: "reverse" });
  await flow("A", "B", "Bolt");
  await flow("A", "B", "Nut");
  await flow("A", "B", "Order");
  await flow("A", "B", "Screw", { type: delivery.id });
  await flow("B", "A", "Pallet", { type: delivery.id });
  await flow("B", "A", "Box", { type: returns.id });
  const edges = await drawn();
  expect(edges.map((e) => [e.kind, e.label, e.flowIds!.length]).sort()).toEqual([
    ["flow_group", "Bolt, Nut", 2],
    ["flow_group", "Delivery", 2],
    ["flow_group", "Order", 1],
    ["flow_group", "Return", 1],
  ]);
  expect(edges.find((e) => e.label === "Return")).toMatchObject({ depth: -1, flowTypeId: returns.id, domain: "physical" });
});

test("the geometry of a group is created on its first edit and keyed by the actors and the type or domain", async () => {
  const { mcl, locator, graph, act, run, actors, flow, drawn, records } = await setup();
  const bolt = await flow("A", "B", "Bolt");
  const [group] = await drawn();
  const id = await shapeEdge(mcl, locator, graph, group!, { taxi_turn: 0.2 });
  const [after] = await drawn();
  expect(after).toMatchObject({ id: group!.id, recordId: id, taxiTurn: 0.2, routing: "straight" });
  const [record] = await records();
  expect(record).toMatchObject({ kind: "flow_group", domain: "physical" });
  expect([record!.actor, record!.other_actor].sort()).toEqual([actors[0]!.id, actors[1]!.id].sort());
  expect(record).not.toHaveProperty("source");
  // A second edit reuses the record.
  expect(await shapeEdge(mcl, locator, graph, after!, { taxi_turn: 1.7 })).toBe(id);
  expect((await drawn())[0]!.taxiTurn).toBe(1);
  // The record follows the business key: the flow is deleted and another created.
  await run({ kind: "delete", schema: "scflow.flow", filters: { id: bolt } });
  expect(await drawn()).toEqual([]);
  await flow("B", "A", "Nut");
  expect((await drawn())[0]).toMatchObject({ recordId: id, taxiTurn: 1 });
  // A typed flow is another edge, with its own geometry.
  const delivery = await act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  await flow("A", "B", "Screw", { type: delivery.id });
  const typed = (await drawn()).find((e) => e.flowTypeId === delivery.id)!;
  expect(typed.recordId).toBeUndefined();
  await shapeEdge(mcl, locator, graph, typed, { routing: "curved" });
  expect((await records()).map((r) => r.kind)).toEqual(["flow_group", "flow_group"]);
  await resetEdges(mcl, locator, await drawn());
  expect(await records()).toEqual([]);
});

test("a deleted flow type leaves its geometry unused, and its flows join the group of their domain", async () => {
  const { mcl, locator, graph, act, flow, drawn } = await setup();
  const delivery = await act("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  await flow("A", "B", "Bolt", { type: delivery.id });
  await shapeEdge(mcl, locator, graph, (await drawn())[0]!, { routing: "curved" });
  await act("scflow/delete_flow_type", { id: delivery.id });
  expect((await drawn())[0]).toMatchObject({ domain: "physical", routing: "straight", label: "Bolt" });
});

test("a route is drawn as its legs and always hides its flows", async () => {
  const { act, flow, drawn, nodes } = await setup();
  const bolt = await flow("A", "B", "Bolt");
  const nut = await flow("A", "B", "Nut");
  const road = await act("scflow/create_route_type", { name: "Road", domain: "physical" });
  const shuttle = await act("scflow/create_route_from_flows", { flows: [bolt, nut], route_type: road.id, name: "Shuttle", bidirectional: true });
  const legs = await drawn();
  expect(legs).toHaveLength(1);
  expect(legs[0]).toMatchObject({ kind: "route_leg", routeId: shuttle.id, routeTypeId: road.id, source: nodes[0], target: nodes[1], bidirectional: true, label: "Road" });
  expect(legs[0]!.flowIds!.sort()).toEqual([bolt, nut].sort());
});

test("a round trip is a chain of legs; a stop at a folded actor falls back to its parent", async () => {
  const { mcl, locator, act, actors, drawn, nodes } = await setup();
  const road = await act("scflow/create_route_type", { name: "Road", domain: "physical" });
  const milkRun = await act("scflow/create_route", { name: "Milk run", route_type: road.id });
  // C is inside A, so that the legs stay in their level: A -> B, B -> A, then A -> C, which enters the interior of A.
  const interior = await act("scflow/create_scope", { name: "A interior", owner_actor: actors[0]!.id });
  await act("scflow/update_actor", { id: actors[2]!.id, scope: interior.id });
  for (const a of [actors[0], actors[1], actors[0], actors[2]]) await act("scflow/add_route_stop", { route: milkRun.id, actor: a!.id });
  const legs = await drawn();
  expect(legs.map((e) => [e.source, e.target])).toEqual([[nodes[0], nodes[1]], [nodes[1], nodes[0]], [nodes[0], nodes[2]]]);
  expect(legs.every((e) => e.kind === "route_leg" && !e.bidirectional)).toBe(true);
  // A folded: the leg A -> C becomes A -> A and is dropped.
  await setNodeCollapsed(mcl, locator, nodes[0]!, true);
  const folded = await drawn();
  expect(folded.map((e) => [e.source, e.target])).toEqual([[nodes[0], nodes[1]], [nodes[1], nodes[0]]]);
});

test("the pure grouping makes one group per pair of actors and type or domain, and labels names shortly", () => {
  const drawn = (flowId: string, sourceActor: string, targetActor: string, flowTypeId?: string) =>
    ({ flowId, source: `n${sourceActor}`, target: `n${targetActor}`, sourceActor, targetActor, onItem: false, flowTypeId, domain: "physical", bidirectional: false });
  const result = groupFlows(
    [drawn("f1", "b", "a"), drawn("f2", "a", "b"), drawn("f3", "a", "b"), drawn("f4", "a", "b", "t")],
    [], () => undefined,
  );
  expect(result.lines).toEqual([]);
  expect(result.groups.map((g) => [g.key, g.source, g.target, g.bidirectional, g.flowIds])).toEqual([
    [{ actor: "a", otherActor: "b", flowTypeId: undefined, domain: "physical" }, "na", "nb", true, ["f1", "f2", "f3"]],
    [{ actor: "a", otherActor: "b", flowTypeId: "t", domain: "" }, "na", "nb", false, ["f4"]],
  ]);
  expect(namesLabel(["d", "a", "c", "b", "a"])).toBe("a, b, c…");
});
