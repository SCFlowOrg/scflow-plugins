import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, refId, executeModelAction } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument, withoutGrid } from "./helpers/runtime";

// A make-to-order company: goods go one way, orders and money come back.
test("the first network of a graph lays the physical chain side by side, information above and money below", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await withoutGrid(mcl, locator, await ensureGraph(mcl, locator, "Graph", "left-to-right"));
  // A new network graph shows the physical domain only: this test reads them all.
  await executeModelAction(mcl, locator, "graph/set_domains", { graph, domains: [] });
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];

  await runtime.history.begin(docId, "batch");
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical", "information", "financial"] });
  for (const name of ["Plan", "Finance", "Deliver", "Make", "Source"]) await exec("scflow/create_scope", { name });
  for (const [name, scope] of [["Planning", "Plan"], ["Accounting", "Finance"], ["Customer", "Deliver"], ["Plant", "Make"], ["Supplier", "Source"]]) {
    await exec("scflow/create_actor", { type: "Site", name, scope });
  }
  for (const [name, domain] of [["Good", "physical"], ["Order", "information"], ["Money", "financial"]]) {
    await exec("scflow/create_item_type", { name: `${name} type`, domain });
    await exec("scflow/create_item", { name, type: `${name} type` });
  }
  for (const [source, destination, item] of [
    ["Supplier", "Plant", "Good"], ["Plant", "Customer", "Good"],
    ["Customer", "Planning", "Order"], ["Planning", "Plant", "Order"], ["Planning", "Supplier", "Order"],
    ["Customer", "Accounting", "Money"], ["Accounting", "Supplier", "Money"],
  ]) await exec("scflow/create_flow", { source, destination, item });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);

  const [actors, scopes, nodes, lanes] = await Promise.all([query("scflow.actor"), query("scflow.scope"), query("graph.graph_node"), query("graph.graph_lane")]);
  const at = (name: string) => nodes.find((node) => refId(node.actor) === actors.find((actor) => actor.name === name)!.id)!;
  const lane = (name: string) => lanes.find((entry) => refId(entry.scope) === scopes.find((scope) => (scope.name.en ?? scope.name) === name)!.id)!;
  expect(at("Supplier").x).toBeLessThan(at("Plant").x);
  expect(at("Plant").x).toBeLessThan(at("Customer").x);
  expect([lane("Source").y, lane("Deliver").y]).toEqual([lane("Make").y, lane("Make").y]);
  // The chain is one group, its lanes touching in the order of the flows; the others stay out of it.
  expect(["Source", "Make", "Deliver", "Plan", "Finance"].map((name) => lane(name).group)).toEqual(["G1", "G1", "G1", "", ""]);
  expect(lane("Make").x).toBe(lane("Source").x + lane("Source").width);
  expect(lane("Deliver").x).toBe(lane("Make").x + lane("Make").width);
  expect(lane("Plan").y + lane("Plan").height).toBeLessThanOrEqual(lane("Make").y);
  expect(lane("Finance").y).toBeGreaterThanOrEqual(lane("Make").y + lane("Make").height);
});
