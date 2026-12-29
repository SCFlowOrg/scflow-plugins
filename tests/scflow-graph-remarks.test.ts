import { expect, test } from "bun:test";
import type { DocumentsApi } from "@app/kernel/plugin-api";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { actorMarks, ensureGraph, lanesFilteredOut, projectShown } from "scflow-graph-core";
import { fillPage } from "../packages/scflow-graph-core/content";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { trackNetworkGraph } from "../plugins/scflow/src/graphViews";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

async function network() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical", "information"] });
  await exec("scflow/create_item_type", { name: "Good", domain: "physical" });
  await exec("scflow/create_item_type", { name: "Data", domain: "information" });
  for (const [name, type] of [["Part", "Good"], ["Spare", "Good"], ["Frame", "Good"], ["Order", "Data"]]) await exec("scflow/create_item", { name, type });
  for (const name of ["Make", "Plan"]) await exec("scflow/create_scope", { name });
  await exec("scflow/create_actor", { type: "Site", name: "Plant", scope: "Make" });
  await exec("scflow/create_actor", { type: "Site", name: "Office", scope: "Plan" });
  for (const item of ["Part", "Spare", "Frame"]) await exec("scflow/hold_item", { holder: "Plant", item });
  await exec("scflow/hold_item", { holder: "Office", item: "Order" });
  return { mcl, locator, graph, query, exec };
}

test("closing an actor gives back the places from before its opening", async () => {
  const { graph, query, exec } = await network();
  // Through the action, as the application does: each call has its own model access.
  const setContent = (ids: string[], shown: boolean) => exec("graph/set_actor_content", { graph, actors: ids, shown });
  const actors = await query("scflow.actor");
  const places = async () => [
    ...(await query("graph.graph_lane")).map((lane) => [lane.x, lane.y, lane.width, lane.height]),
    ...(await query("graph.graph_node")).filter((node) => node.kind === "actor").map((node) => [node.x, node.y]),
  ];
  const ids = actors.map((actor) => String(actor.id));
  await setContent(ids, false);
  const closed = await places();
  for (const id of ids) await setContent([id], true);
  expect(await places()).not.toEqual(closed);
  // In the order they were opened: the one still open is opened again from the places of before.
  for (const id of ids) await setContent([id], false);
  expect(await places()).toEqual(closed);
});

test("a lane the domain filter empties is left out, and one with nothing stays", async () => {
  const { mcl, locator, graph, query } = await network();
  await writeRecords(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graph }, input: { domains: ["physical"] } });
  const emptied = await lanesFilteredOut(mcl, locator, graph, (await projectShown(mcl, locator, graph, "en")).nodes);
  const scopes = await query("scflow.scope");
  const plan = scopes.find((scope) => JSON.stringify(scope.name).includes("Plan"))!;
  const office = (await query("graph.graph_lane")).find((lane) => (lane.scope.id ?? lane.scope) === plan.id)!;
  expect([...emptied]).toEqual([String(office.id)]);
});

test("what is created goes to the last selected graph of the network", () => {
  const views = [{ key: "graph:1", typeId: "graph" }, { key: "graph:2", typeId: "graph" }, { key: "graph:3", typeId: "graph", params: { contextActor: "a" } }];
  let active = "graph:2";
  const listeners: Array<() => void> = [];
  const docs = { model: { get: () => ({ activeDocId: "doc", activeViewKey: { doc: active }, documents: [{ id: "doc", views }] }), subscribe: (listener: () => void) => (listeners.push(listener), () => {}) } } as unknown as DocumentsApi;
  const target = trackNetworkGraph(docs);
  active = "graph:3";
  for (const listener of listeners) listener();
  expect(target("doc")).toBe("graph:2");
  active = "graph:1";
  expect(target("doc")).toBe("graph:1");
});

test("arranging again moves nothing, with a lane above the chain", async () => {
  const { graph, query, exec } = await network();
  // Office only informs: its lane goes above the chain of the material flows.
  await exec("scflow/create_actor", { type: "Site", name: "Depot", scope: "Make" });
  await exec("scflow/create_flow", { source: "Plant", destination: "Depot", item: "Part" });
  await exec("scflow/create_flow", { source: "Office", destination: "Plant", item: "Order" });
  const places = async () => (await query("graph.graph_lane")).map((lane) => [lane.x, lane.y]);
  await exec("graph/arrange", { graph });
  const first = await places();
  await exec("graph/arrange", { graph });
  expect(await places()).toEqual(first);
});

test("the marks of an actor graph cover nothing", async () => {
  const { mcl, locator, exec, query } = await network();
  await exec("scflow/create_transformation_type", { name: "Make" });
  await exec("scflow/define_process", { holder: "Plant", transformation_type: "Make", name: "Assembly", consumed_items: ["Part"], produced_items: ["Frame"] });
  await exec("scflow/define_process", { holder: "Plant", transformation_type: "Make", name: "Finishing", consumed_items: ["Frame"], produced_items: ["Spare"] });
  await exec("scflow/create_actor", { type: "Site", name: "Customer" });
  // Frame leaves for the customer and also goes on to Finishing: its mark is between two columns.
  await exec("scflow/create_flow", { source: "Plant", destination: "Customer", item: "Frame" });
  const plant = (await query("scflow.actor")).find((actor) => actor.name === "Plant")!;
  const graph = await ensureGraph(mcl, locator, "Inside", "left-to-right", "graph:2", String(plant.id));
  await fillPage(mcl, locator, graph);
  const { nodes, edges } = await projectShown(mcl, locator, graph, "en");
  const marks = (await actorMarks(mcl, locator, graph, nodes, "en", edges)).nodes;
  expect(marks.length).toBeGreaterThan(0);
  for (const mark of marks) for (const node of nodes.filter((entry) => entry.kind !== "junction")) {
    expect(Math.abs(mark.x - node.x) >= (mark.width! + 120) / 2 || Math.abs(mark.y - node.y) >= (mark.height! + 60) / 2).toBe(true);
  }
});
