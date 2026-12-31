import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, actorMarks, createEdge, createRouteThroughActors, ensureGraph, executeModelAction, geometryWrites, groupByTags, edgeTargetOf, interiorOf, placeActors,
  placeRouteContent, projectAnnotations, projectEdges, projectNodes, routeLinkOf, showNote,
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
  expect(held.map((n) => [n.heldItemId, n.ownerIsRoute])).toEqual([[s.onRoad, true]]);
  expect(await placeRouteContent(s.mcl, s.locator, graph, s.route)).toEqual([]);
  // From the box of a stop into the route: a flow of the route.
  const stop = nodes.find((n) => n.kind === "actor" && n.label === "A")!;
  await createEdge(s.mcl, s.locator, graph, stop.id, held[0]!.id);
  const flows = await s.run({ kind: "query", schema: "scflow.flow" });
  expect(flows).toEqual([expect.objectContaining({ route: s.route })]);
});

test("a route edge shows the icon of its route type, as the graph or the edge says", async () => {
  const s = await setup();
  const icon = async () => (await s.drawn())[0]!.icon;
  // The route type chose no icon: the one of its domains.
  expect(await icon()).toBe("truck");
  await s.act("graph/set_edge_labels", { graph: s.graph, route_icons: false });
  expect(await icon()).toBeUndefined();
  const choose = async (route_icon: string) => {
    for (const write of geometryWrites((await s.drawn())[0]!, { route_icon })) await s.act("graph/shape_edge", { graph: s.graph, ...edgeTargetOf(write.edge), ...write.input });
  };
  await choose("shown");
  expect(await icon()).toBe("truck");
  await s.act("graph/set_edge_labels", { graph: s.graph, route_icons: true });
  await choose("hidden");
  expect(await icon()).toBeUndefined();
  await choose("graph");
  expect(await icon()).toBe("truck");
});

test("grouped route edges show the icon their routes share", async () => {
  const s = await setup();
  const [a, b] = s.actors as [string, string];
  const c = String((await s.act("scflow/create_actor", { name: "C", type: (await s.run({ kind: "query", schema: "scflow.actor_type" }))[0]!.id })).id);
  await placeActors(s.mcl, s.locator, s.graph, [c], { x: 0, y: 200 });
  for (const id of [a, c]) await s.run({ kind: "update", schema: "scflow.actor", filters: { id }, input: { tags: ["from"] } });
  const road = String((await s.run({ kind: "query", schema: "scflow.route_type" }))[0]!.id);
  const second = await createRouteThroughActors(s.mcl, s.locator, road, [c, b], "en");
  await s.act("graph/set_tag_grouping", { graph: s.graph, tag: "from", grouped: true });
  const merged = async () => {
    const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
    return (await groupByTags(s.mcl, s.locator, s.graph, { nodes, edges: await s.drawn() }, "en")).edges.map((e) => [e.merged, e.icon]);
  };
  expect(await merged()).toEqual([[true, "truck"]]);
  const rail = await s.act("scflow/create_route_type", { name: "Data", domains: ["information"] });
  await s.run({ kind: "update", schema: "scflow.route", filters: { id: second }, input: { route_type: rail.id } });
  // Grouped edges of different route types are not all one edge: each shows its own icon.
  expect((await merged()).map(([, icon]) => icon).sort()).toEqual(["server", "truck"]);
});

test("a route type chooses the label and the icon of its edges, unless the graph shows nothing or the edge chose", async () => {
  const s = await setup();
  const type = String((await s.run({ kind: "query", schema: "scflow.route_type" }))[0]!.id);
  const drawn = async () => { const [edge] = await s.drawn(); return [edge!.label, edge!.icon]; };
  const shape = async (input: Row) => {
    for (const write of geometryWrites((await s.drawn())[0]!, input)) await s.act("graph/shape_edge", { graph: s.graph, ...edgeTargetOf(write.edge), ...write.input });
  };
  const named = (await drawn())[0];
  expect(named).toContain("Road");
  await s.act("graph/style_route_type", { type, label_content: "route", route_icon: "hidden" });
  expect((await drawn())[0]).not.toBe(named);
  expect((await drawn())[1]).toBeUndefined();
  // The edge wins over its type.
  await shape({ label_content: "type", route_icon: "shown" });
  expect(await drawn()).toEqual([named, "truck"]);
  await shape({ label_content: "graph", route_icon: "graph" });
  // A graph that shows nothing wins over the type, not over the edge.
  await s.act("graph/style_route_type", { type, label_content: "type", route_icon: "graph" });
  await s.act("graph/set_edge_labels", { graph: s.graph, route_labels: "none", route_icons: false });
  expect((await drawn())[0]).not.toContain("Road");
  expect((await drawn())[1]).toBeUndefined();
  await shape({ label_content: "type", route_icon: "shown" });
  expect(await drawn()).toEqual([named, "truck"]);
});

test("a note on a route targets a leg that draws it", async () => {
  const s = await setup();
  const note = await s.act("scflow/add_note", { annotated: s.route, content: "Weekly" });
  await showNote(s.mcl, s.locator, s.graph, String(note.id));
  const [leg] = await s.drawn();
  expect(await projectAnnotations(s.mcl, s.locator, s.graph, "en")).toEqual([expect.objectContaining({ noteId: note.id, target: { type: "edge", id: leg!.id } })]);
});

test("the inside of a route holds its held items, its transformations and the flows that travel on it", async () => {
  const s = await setup();
  const flow = await s.act("scflow/create_flow", { from_held_item: s.atA, to_held_item: s.onRoad, route: s.route });
  const type = await s.act("scflow/create_transformation_type", { name: "Packing" });
  const [pack] = await s.run({ kind: "create", schema: "scflow.transformation", input: { name: "Pack", holder: s.route, type: type.id } });
  expect((await interiorOf(s.mcl, s.locator, [s.route])).sort()).toEqual([s.onRoad, String(pack!.id), String(flow.id)].sort());
});
