import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ACTOR_GRAPH_REFUSAL, addScopeLanes, createActorsFromTypes, createScopesFromTypes, ensureGraph, addItemsToActor, projectEdges, projectLanes, projectNodes, resolveContainer, viewKeyOfActor } from "scflow-graph-core";
import { fillPage } from "../packages/scflow-graph-core/content";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

test("the graph of an actor draws its transformation linked to its items, and nothing twice", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Good", domain: "physical" });
  for (const name of ["Raw", "Part"]) await exec("scflow/create_item", { name, type: "Good" });
  await exec("scflow/create_actor", { type: "Site", name: "Plant" });
  await exec("scflow/create_transformation_type", { name: "Make" });
  await exec("scflow/define_process", { holder: "Plant", transformation_type: "Make", name: "Work of Plant", consumed_items: ["Raw"], produced_items: ["Part"] });
  const plant = (await query("scflow.actor"))[0]!;

  const graph = await ensureGraph(mcl, locator, "Inside", "left-to-right", "graph:2", String(plant.id));
  await fillPage(mcl, locator, graph);
  const nodes = await projectNodes(mcl, locator, graph, "en");
  // One input and one output: the transformation is the edge between them, with a junction on it.
  expect(nodes.filter((node) => node.kind !== "junction").map((node) => node.label).sort()).toEqual(["Part", "Raw"]);
  const x = (label: string) => nodes.find((node) => node.label === label)!.x;
  const lines = (await projectEdges(mcl, locator, graph, "en", nodes)).filter((edge) => edge.kind === "transformation_line");
  expect(lines).toHaveLength(1);
  // Raw goes in, Part comes out: the columns read along the flow.
  expect(x("Raw")).toBeLessThan(x("Part"));
  // Each box keeps the room of a node: none covers another.
  const boxes = nodes.filter((node) => node.kind !== "junction");
  for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) {
    expect(Math.abs(a.x - b.x) >= 120 || Math.abs(a.y - b.y) >= 60).toBe(true);
  }
  // Opening the graph again adds nothing twice.
  await fillPage(mcl, locator, graph, true);
  expect(await projectNodes(mcl, locator, graph, "en")).toHaveLength(nodes.length);
});

test("the graph of an actor with information alone reads against the graph, with what comes in in the first column", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await exec("scflow/create_actor_type", { name: "Department", domains: ["information"] });
  await exec("scflow/create_item_type", { name: "Data", domain: "information" });
  for (const name of ["Order", "History", "Forecast", "Stock", "Purchase", "Work order"]) await exec("scflow/create_item", { name, type: "Data" });
  await exec("scflow/create_actor", { type: "Department", name: "Planning" });
  await exec("scflow/create_transformation_type", { name: "Plan" });
  const define = (name: string, consumed_items: string[], produced: string) =>
    exec("scflow/define_process", { holder: "Planning", transformation_type: "Plan", name, consumed_items, produced_items: [produced] });
  await define("Forecasting", ["Order", "History"], "Forecast");
  await define("Purchasing", ["Forecast", "Stock"], "Purchase");
  await define("Releasing", ["Order"], "Work order");
  const planning = (await query("scflow.actor"))[0]!;

  // The graph reads right to left, as a network does: information reads left to right in it.
  const graph = await ensureGraph(mcl, locator, "Inside", "right-to-left", "graph:2", String(planning.id));
  await fillPage(mcl, locator, graph);
  const nodes = await projectNodes(mcl, locator, graph, "en");
  const x = (label: string) => nodes.find((node) => node.label === label)!.x;
  expect([x("History"), x("Stock")]).toEqual([x("Order"), x("Order")]);
  expect(x("Order")).toBeLessThan(x("Forecast"));
  expect(x("Work order")).toBeGreaterThan(x("Order"));
  expect(x("Forecast")).toBeLessThan(x("Purchase"));
});

async function actorGraph() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<Record<string, any>>;
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  const network = await ensureGraph(mcl, locator, "Graph", "left-to-right", "graph:1");
  const type = await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Good", domain: "physical" });
  const item = await exec("scflow/create_item", { name: "Part", type: "Good" });
  const plant = await exec("scflow/create_actor", { type: "Site", name: "Plant" });
  await exec("scflow/create_actor", { type: "Site", name: "Shop" });
  await exec("scflow/hold_item", { holder: "Plant", item: "Part", name: "In" });
  await exec("scflow/hold_item", { holder: "Plant", item: "Part", name: "Out" });
  const held = await query("scflow.held_item");
  await exec("scflow/create_transformation_type", { name: "Make" });
  const making = await exec("scflow/create_transformation", { holder: "Plant", type: "Make", name: "Work" });
  await exec("scflow/connect_transformation_line", { transformation: making.id, held_item: held[0]!.id, role: "consumed" });
  await exec("scflow/connect_transformation_line", { transformation: making.id, held_item: held[1]!.id, role: "produced" });
  await exec("scflow/create_flow", { source: "Plant", destination: "Shop", item: "Part" });
  const graph = await ensureGraph(mcl, locator, "Inside", "left-to-right", "graph:2", String(plant.id));
  return { exec, query, mcl, locator, network, graph, plant: String(plant.id), item: String(item.id), type: String(type.id) };
}

test("the graph of an actor draws its held items and transformations, and no flow with the outside", async () => {
  const f = await actorGraph();
  await fillPage(f.mcl, f.locator, f.graph);
  const nodes = await projectNodes(f.mcl, f.locator, f.graph, "en");
  expect(nodes.every((node) => (node.kind === "held_item" || node.kind === "junction") && !node.parentId)).toBe(true);
  expect(await projectLanes(f.mcl, f.locator, f.graph, "en")).toEqual([]);
  const edges = await projectEdges(f.mcl, f.locator, f.graph, "en", nodes);
  expect(edges.map((edge) => edge.kind)).toEqual(["transformation_line"]);
  expect(await viewKeyOfActor(f.mcl, f.locator, f.plant)).toBe("graph:2");
});

test("what is dropped on the graph of an actor is held by it, and it takes no actor and no scope", async () => {
  const f = await actorGraph();
  const container = await resolveContainer(f.mcl, f.locator, f.graph, undefined);
  expect(container?.actorId).toBe(f.plant);
  expect(await resolveContainer(f.mcl, f.locator, f.network, undefined)).toBeNull();
  await addItemsToActor(f.mcl, f.locator, f.graph, { itemTypeIds: [(await f.query("scflow.item_type"))[0]!.id] }, container!, { x: 0, y: 0 });
  expect((await projectNodes(f.mcl, f.locator, f.graph, "en")).map((node) => node.kind)).toEqual(["held_item"]);
  await expect(createActorsFromTypes(f.mcl, f.locator, f.graph, [f.type], { x: 0, y: 0 })).rejects.toThrow(ACTOR_GRAPH_REFUSAL);
  const scopeType = await f.exec("scflow/create_scope_type", { name: "Region" });
  await expect(createScopesFromTypes(f.mcl, f.locator, f.graph, [String(scopeType.id)], { x: 0, y: 0 }, "en")).rejects.toThrow(ACTOR_GRAPH_REFUSAL);
  const scope = await f.exec("scflow/create_scope", { name: "North" });
  await expect(addScopeLanes(f.mcl, f.locator, f.graph, [String(scope.id)], { x: 0, y: 0 })).rejects.toThrow(ACTOR_GRAPH_REFUSAL);
});

test("the graph of an actor goes with it", async () => {
  const f = await actorGraph();
  await f.exec("scflow/delete_actor", { id: f.plant, cascade: true });
  expect(await viewKeyOfActor(f.mcl, f.locator, f.plant)).toBeUndefined();
  expect((await f.query("graph.flow_graph")).map((graph) => graph.view_key)).toEqual(["graph:1"]);
});
