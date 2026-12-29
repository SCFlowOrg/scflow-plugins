import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, actorMarks, createEdge, createRouteThroughActors, ensureGraph, executeModelAction, placeActors,
  placeRouteContent, projectEdges, projectNodes, routeLinkOf,
} from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
type Row = Record<string, any>;

/** Actors A and B in one graph, a route through them, and a part held by A and by the route. */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as Row[];
  const act = <T = Row>(id: string, params: Row) => executeModelAction<T>(mcl, locator, id, params);
  const plant = await act("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const actors = [] as string[];
  for (const name of ["A", "B"]) actors.push(String((await act("scflow/create_actor", { name, type: plant.id })).id));
  const graph = await ensureGraph(mcl, locator);
  const nodes = await placeActors(mcl, locator, graph, actors, { x: 0, y: 0 }) as [string, string];
  const road = await act("scflow/create_route_type", { name: "Road", domains: ["physical"] });
  const route = await createRouteThroughActors(mcl, locator, String(road.id), actors, "en");
  const part = await act("scflow/create_item_type", { name: "Part", domain: "physical" });
  const bolt = String((await act("scflow/create_item", { name: "Bolt", type: part.id })).id);
  const atA = String((await act("scflow/hold_item", { holder: actors[0], item: bolt })).id);
  const onRoad = String((await act("scflow/hold_item", { holder: route, item: bolt })).id);
  const drawn = () => projectEdges(mcl, locator, graph, "en");
  const marks = async () => actorMarks(mcl, locator, graph, await projectNodes(mcl, locator, graph, "en"), "en", await drawn());
  const routeGraph = () => ensureGraph(mcl, locator, "Road", "left-to-right", `route:${route}:1`, undefined, [], route);
  return { mcl, locator, run, act, graph, actors, nodes, route, bolt, atA, onRoad, drawn, marks, routeGraph };
}

test("a route with no flow is drawn; one whose flows are all shown on items is hidden and marked on the held item", async () => {
  const s = await setup();
  expect((await s.drawn()).map((e) => e.kind)).toEqual(["route_leg"]);
  expect((await s.marks()).nodes).toEqual([]);
  await s.act("scflow/create_flow", { from_held_item: s.atA, to_held_item: s.onRoad, route: s.route });
  // The box of A shows nothing: the flow is behind the route.
  expect((await s.drawn()).map((e) => e.kind)).toEqual(["route_leg"]);
  await s.run({ kind: "create", schema: "graph.graph_node", input: { graph: s.graph, kind: "held_item", held_item: s.atA, x: 0, y: 0 } });
  expect((await s.drawn()).filter((e) => e.kind === "route_leg")).toEqual([]);
  expect((await s.marks()).nodes).toEqual([expect.objectContaining({ linkedRoutes: [expect.objectContaining({ id: s.route })] })]);
});

test("two plain actors can be linked by a route", async () => {
  const s = await setup();
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  expect(routeLinkOf(nodes, s.nodes[0], s.nodes[1])).toEqual(s.actors as [string, string]);
  expect(routeLinkOf(nodes, s.nodes[0], s.nodes[0])).toBeFalsy();
});

test("the graph of a route shows its content and its stops in outline, once, and a link there is a flow of the route", async () => {
  const s = await setup();
  const graph = await s.routeGraph();
  await placeRouteContent(s.mcl, s.locator, graph, s.route);
  const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
  expect(nodes.filter((n) => n.kind === "actor").map((n) => [n.label, n.outline])).toEqual([["A", true], ["B", true]]);
  const held = nodes.filter((n) => n.kind === "held_item");
  expect(held.filter((n) => n.ownerIsRoute).map((n) => n.heldItemId)).toEqual([s.onRoad]);
  expect(await placeRouteContent(s.mcl, s.locator, graph, s.route)).toEqual([]);
  // From the box of a stop into the route: a flow of the route.
  const stop = nodes.find((n) => n.kind === "actor" && n.label === "A")!;
  await createEdge(s.mcl, s.locator, graph, stop.id, held.find((n) => n.heldItemId === s.onRoad)!.id);
  const flows = await s.run({ kind: "query", schema: "scflow.flow" });
  expect(flows).toEqual([expect.objectContaining({ route: s.route })]);
});

test("the box of a stop shows the held items of its actor the route does not use yet, and takes a flow from them", async () => {
  const s = await setup();
  const graph = await s.routeGraph();
  await placeRouteContent(s.mcl, s.locator, graph, s.route);
  const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
  const held = nodes.filter((n) => n.kind === "held_item");
  expect(held.map((n) => n.heldItemId).sort()).toEqual([s.atA, s.onRoad].sort());
  const at = (heldId: string) => held.find((n) => n.heldItemId === heldId)!;
  expect(at(s.atA).parentId).toBe(nodes.find((n) => n.kind === "actor" && n.label === "A")!.id);
  await createEdge(s.mcl, s.locator, graph, at(s.atA).id, at(s.onRoad).id);
  expect(await s.run({ kind: "query", schema: "scflow.flow" })).toEqual([expect.objectContaining({ from_held_item: s.atA, to_held_item: s.onRoad, route: s.route })]);
});
