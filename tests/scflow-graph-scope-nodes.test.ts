/**
 * A scope below the first level of a page is closed and drawn as a scope node; the flows of what it holds are
 * drawn to it, and a flow that stays inside it is not drawn.
 */
import { expect, test } from "bun:test";
import {
  addCreatedToGraph, classifyEdge, describeGraph, edgeFlowRows, ensureGraph, projectEdges, projectLanes, projectNodes, shapeEdge, snapshotModel,
} from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";
import { writeRecords } from "./helpers/records";

type Row = Record<string, unknown>;

/**
 * Global scope: a `Supplier` outside every lane, and the lane `Make` with the actor `Press`. Below Make, the closed scope
 * `Cell` holds `C1`, `C2` and `C3`, whose interior holds `Deep`.
 */
async function plant() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Row) => runtime.runModelAction(docId, id, params) as Promise<Row>;
  const run = async (command: Row) => (await writeRecords(mcl, locator, command)).after as Row[];
  const before = await snapshotModel(mcl, locator);
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  for (const name of ["Part A", "Part B", "Part C", "Part D", "Part E"]) await exec("scflow/create_item", { name, type: "Part" });
  const global = await ensureGraph(mcl, locator, "Global", "left-to-right", "graph:Global");
  const make = await exec("scflow/create_scope", { name: "Make" });
  const cell = await exec("scflow/create_scope", { name: "Cell", parent_scope: make.id });
  await exec("graph/style_scope", { scope: "Cell", color: "#16a34a" });
  await exec("scflow/create_actor", { type: "Site", name: "Supplier" });
  await exec("scflow/create_actor", { type: "Site", name: "Press", scope: make.id });
  for (const name of ["C1", "C2", "C3"]) await exec("scflow/create_actor", { type: "Site", name, scope: cell.id });
  const inside = await exec("scflow/create_scope", { name: "C3 inside", owner_actor: "C3" });
  await exec("scflow/create_actor", { type: "Site", name: "Deep", scope: inside.id });
  const delivery = await exec("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  const flow = async (source: string, destination: string, item: string, extra: Row = {}) => String((await exec("scflow/create_flow", { source, destination, item, ...extra }))["id"]);
  await addCreatedToGraph(mcl, locator, global, before);
  const lanes = await projectLanes(mcl, locator, global, "en");
  const scopeNode = async () => (await run({ kind: "create", schema: "graph.graph_node", input: { graph: global, kind: "scope", scope: cell.id, x: 400, y: 100 } }))[0]!;
  const nodes = () => projectNodes(mcl, locator, global, "en");
  const edges = () => projectEdges(mcl, locator, global, "en");
  return { exec, run, mcl, locator, global, make: String(make.id), cell: String(cell.id), delivery, flow, lanes, scopeNode, nodes, edges };
}

test("a scope below a lane is drawn as a scope node, with the look of its lane and the number of its actors", async () => {
  const f = await plant();
  // Nothing draws a closed scope until it is placed; its actors have no node of their own.
  expect((await f.nodes()).map((n) => n.label).sort()).toEqual(["Press", "Supplier"]);
  await f.scopeNode();
  const nodes = await f.nodes();
  const node = nodes.find((n) => n.kind === "scope")!;
  // C1, C2, C3 and Deep, which sits in the interior of C3.
  expect(node).toMatchObject({ label: "Cell (4)", scopeId: f.cell, actorCount: 4, x: 400, y: 100, style: { icon: "container", shape: "round-rectangle" } });
  expect(node.width).toBeUndefined();
  expect(node.laneId).toBe(f.lanes.find((lane) => lane.scopeId === f.make)!.id);
  // The color is the one of the lane style of its scope.
  expect(node.style.color).toBe("#16a34a");
  expect(node.ownerActorId).toBeUndefined();
  expect(node.itemAtActorId).toBeUndefined();
});

test("the flows of what a scope holds fall back to its node: one edge per type, with the number of flows", async () => {
  const f = await plant();
  await f.scopeNode();
  const typed = { type: f.delivery.id };
  const first = await f.flow("Supplier", "C1", "Part A", typed);
  const second = await f.flow("Supplier", "C2", "Part B", typed);
  const third = await f.flow("Supplier", "C3", "Part C", typed);
  // Deep is in the interior of C3, which is in Cell: its flow with C3 stays inside the scope.
  const deep = await f.flow("C3", "Deep", "Part D", typed);
  const back = await f.flow("C2", "Supplier", "Part B", typed);
  const internal = await f.flow("C1", "C2", "Part E");
  const untyped = await f.flow("Press", "C1", "Part A");
  const nodes = await f.nodes();
  const supplier = nodes.find((n) => n.label === "Supplier")!, press = nodes.find((n) => n.label === "Press")!, cell = nodes.find((n) => n.kind === "scope")!;
  const edges = await f.edges();
  // The flow inside the scope is not drawn.
  expect(edges.flatMap((e) => e.flowIds ?? [])).not.toContain(internal);
  expect(edges.flatMap((e) => e.flowIds ?? [])).not.toContain(deep);
  expect(edges).toHaveLength(2);
  const delivery = edges.find((e) => e.flowTypeId === String(f.delivery.id))!;
  expect(delivery).toMatchObject({ kind: "flow_group", source: supplier.id, target: cell.id, label: "Delivery ×4", bidirectional: true });
  expect(delivery.flowIds!.sort()).toEqual([first, second, third, back].sort());
  expect(delivery.groupKey!.actor === f.cell || delivery.groupKey!.otherActor === f.cell).toBe(true);
  expect(delivery.groupKey!.actorIsScope === true || delivery.groupKey!.otherIsScope === true).toBe(true);
  const other = edges.find((e) => e.id !== delivery.id)!;
  expect(other).toMatchObject({ source: press.id, target: cell.id, flowIds: [untyped], label: "Part A" });
  // The table of the flows gives the real ends.
  const rows = await edgeFlowRows(f.mcl, f.locator, delivery.flowIds!, "en");
  expect(rows.map((row) => row.direction).sort()).toEqual(["C2 → Supplier", "Supplier → C1", "Supplier → C2", "Supplier → C3"]);
});

test("an untyped edge with several flows shows the first names, then the rest", async () => {
  const f = await plant();
  await f.scopeNode();
  for (const [index, item] of ["Part A", "Part B", "Part C", "Part D", "Part E"].entries()) await f.flow("Supplier", ["C1", "C2", "C3", "C1", "C2"][index]!, item);
  const [edge] = await f.edges();
  expect(edge!.label).toBe("Part A, Part B, Part C +2 ×5");
});

test("a flow to a closed scope without a node is not drawn, and a flow on a scope node is refused", async () => {
  const f = await plant();
  await f.flow("Supplier", "C1", "Part A");
  expect(await f.edges()).toEqual([]);
  await f.scopeNode();
  const nodes = await f.nodes();
  const supplier = nodes.find((n) => n.label === "Supplier")!, cell = nodes.find((n) => n.kind === "scope")!;
  expect(await f.edges()).toHaveLength(1);
  expect(classifyEdge(nodes, supplier.id, cell.id)).toBeNull();
  expect(classifyEdge(nodes, cell.id, supplier.id)).toBeNull();
});

test("the legs of a route fall back to scope nodes, and a leg inside one node is not drawn", async () => {
  const f = await plant();
  await f.scopeNode();
  await f.exec("scflow/create_route_type", { name: "Road", domain: "physical" });
  const route = await f.exec("scflow/create_route", { name: "Milk run", route_type: "Road" });
  for (const actor of ["Supplier", "C1", "C2", "Press"]) await f.exec("scflow/add_route_stop", { route: route.id, actor });
  const nodes = await f.nodes();
  const supplier = nodes.find((n) => n.label === "Supplier")!, press = nodes.find((n) => n.label === "Press")!, cell = nodes.find((n) => n.kind === "scope")!;
  const legs = (await f.edges()).filter((e) => e.kind === "route_leg");
  // Supplier to C1 and C2 to Press; C1 to C2 stays inside the scope.
  expect(legs.map((e) => [e.source, e.target])).toEqual([[supplier.id, cell.id], [cell.id, press.id]]);
});

test("the record of an edge to a scope node is keyed by the scope, and the description names the scope node", async () => {
  const f = await plant();
  await f.scopeNode();
  await f.flow("Supplier", "C1", "Part A");
  const [edge] = await f.edges();
  const record = await shapeEdge(f.mcl, f.locator, f.global, edge!, { routing: "straight" });
  const [row] = await f.run({ kind: "query", schema: "graph.graph_edge", filters: { graph: f.global } });
  expect(row).toMatchObject({ id: record, kind: "flow_group" });
  expect([row!.scope, row!.other_scope].filter(Boolean)).toEqual([f.cell]);
  const [again] = await f.edges();
  expect(again).toMatchObject({ id: edge!.id, recordId: record, routing: "straight" });
  const description = await describeGraph(f.mcl, f.locator, f.global);
  expect(description.nodes.find((n) => n.label === "Cell (4)")!.key).toEqual({ scope: expect.any(String) });
  expect(description.edges).toHaveLength(1);
});
