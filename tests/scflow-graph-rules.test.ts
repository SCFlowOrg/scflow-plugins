import { expect, test } from "bun:test";
import { ensureGraph, placeActors } from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";

async function setup() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<any>;
  await exec("scflow/create_actor_type", { name: "Plant" });
  const a = await exec("scflow/create_actor", { type: "Plant", name: "A" });
  const b = await exec("scflow/create_actor", { type: "Plant", name: "B" });
  const first = await ensureGraph(mcl, locator, "First", "left-to-right", "first");
  const second = await ensureGraph(mcl, locator, "Second", "left-to-right", "second");
  const [nodeA] = await placeActors(mcl, locator, first, [a.id], { x: 0, y: 0 });
  const [nodeB] = await placeActors(mcl, locator, second, [b.id], { x: 0, y: 0 });
  expect(nodeA && nodeB).toBeTruthy();
  return { exec, a, b, first, second };
}

test("a business entity has one edge record per graph", async () => {
  const { exec, a, b, first, second } = await setup();
  const flow = await exec("scflow/create_flow", { source: a.id, destination: b.id });
  await exec("graph/create_graph_edge", { graph: first, kind: "flow", flow: flow.id });
  await expect(exec("graph/create_graph_edge", { graph: first, kind: "flow", flow: flow.id })).rejects.toThrow(/edge_flow_unique/);
  await expect(exec("graph/create_graph_edge", { graph: second, kind: "flow", flow: flow.id })).resolves.toBeDefined();
  const type = await exec("scflow/create_flow_type", { name: "Delivery", domain: "physical" });
  const key = { graph: first, kind: "flow_group", actor: a.id, other_actor: b.id, flow_type: type.id };
  await exec("graph/create_graph_edge", key);
  await expect(exec("graph/create_graph_edge", key)).rejects.toThrow(/edge_group_type_unique/);
});

test("an actor has one node per graph, and may have one in each graph", async () => {
  const { exec, a, first, second } = await setup();
  await expect(exec("graph/create_graph_node", { graph: first, actor: a.id })).rejects.toThrow(/actor_node_unique/);
  await expect(exec("graph/create_graph_node", { graph: second, actor: a.id })).resolves.toBeDefined();
});

test("a scope has one lane per graph", async () => {
  const { exec, first, second } = await setup();
  const scope = await exec("scflow/create_scope", { name: "Europe" });
  await exec("graph/create_graph_lane", { graph: first, scope: scope.id });
  await expect(exec("graph/create_graph_lane", { graph: first, scope: scope.id })).rejects.toThrow(/lane_scope_unique/);
  await expect(exec("graph/create_graph_lane", { graph: second, scope: scope.id })).resolves.toBeDefined();
});

test("a note has one callout per graph", async () => {
  const { exec, a, first } = await setup();
  const note = await exec("scflow/add_note", { annotated: a.id, content: "n" });
  await exec("graph/create_graph_annotation", { graph: first, note: note.id });
  await expect(exec("graph/create_graph_annotation", { graph: first, note: note.id })).rejects.toThrow(/annotation_note_unique/);
});

test("the parameters refuse what a body used to check", async () => {
  const { exec } = await setup();
  await expect(exec("graph/style_actor_type", { type: "Plant" })).rejects.toThrow(/parameters/);
  await expect(exec("graph/style_actor_type", { type: "Nope", color: "#000" })).rejects.toThrow(/designates no instance/);
  await expect(exec("graph/place_node", { actor: "A", x: "left", y: 0 })).rejects.toThrow(/parameters/);
  await expect(exec("graph/place_node", { actor: "Nope", x: 0, y: 0 })).rejects.toThrow(/designates no instance/);
  await expect(exec("graph/set_graph_orientation", { orientation: "up" })).rejects.toThrow(/parameters/);
});
