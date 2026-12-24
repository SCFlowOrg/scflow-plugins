import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, projectEdges, projectNodes, refId } from "scflow-graph-core";
import { fillPage } from "../packages/scflow-graph-core/content";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

test("the page of an interior draws the transformations of its actors and of its owner, with their lines", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Good", domain: "physical" });
  for (const name of ["Raw", "Part"]) await exec("scflow/create_item", { name, type: "Good" });
  await exec("scflow/create_actor", { type: "Site", name: "Plant" });
  await exec("scflow/create_actor", { type: "Site", name: "Line", inside: "Plant" });
  await exec("scflow/create_transformation_type", { name: "Make" });
  for (const actor of ["Line", "Plant"]) await exec("scflow/define_process", { actor, transformation_type: "Make", name: `Work of ${actor}`, consumed_items: ["Raw"], produced_items: ["Part"] });
  const plant = (await query("scflow.actor")).find((actor) => actor.name === "Plant")!;
  const interior = (await query("scflow.scope")).find((scope) => refId(scope.owner_actor) === plant.id)!;

  const graph = await ensureGraph(mcl, locator, "Inside", "left-to-right", "graph:2", String(interior.id));
  await fillPage(mcl, locator, graph);
  const nodes = await projectNodes(mcl, locator, graph, "en");
  const node = (label: string) => nodes.find((entry) => entry.label === label)!;
  expect(node("Work of Line").parentId).toBe(node("Line").id);
  expect(node("Work of Plant")).toBeDefined();
  expect(node("Work of Plant").parentId).toBeUndefined();
  const lines = (await projectEdges(mcl, locator, graph, "en", nodes)).filter((edge) => edge.kind === "transformation_line");
  expect(lines.filter((edge) => [edge.source, edge.target].includes(node("Work of Plant").id))).toHaveLength(2);

  // Opening the page again adds nothing twice.
  await fillPage(mcl, locator, graph, true);
  expect(await projectNodes(mcl, locator, graph, "en")).toHaveLength(nodes.length);
});

test("an actor with a transformation and no inner actor opens on it, linked to its items", async () => {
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
  await exec("scflow/define_process", { actor: "Plant", transformation_type: "Make", name: "Work of Plant", consumed_items: ["Raw"], produced_items: ["Part"] });
  // What opening an actor with no interior does first: the interior is created.
  await exec("scflow/create_scope", { name: "Plant", owner_actor: "Plant" });
  const interior = (await query("scflow.scope")).find((scope) => scope.owner_actor)!;

  const graph = await ensureGraph(mcl, locator, "Inside", "left-to-right", "graph:2", String(interior.id));
  await fillPage(mcl, locator, graph);
  const nodes = await projectNodes(mcl, locator, graph, "en");
  expect(nodes.map((node) => node.label).sort()).toEqual(["Part", "Raw", "Work of Plant"]);
  const work = nodes.find((node) => node.label === "Work of Plant")!;
  const lines = (await projectEdges(mcl, locator, graph, "en", nodes)).filter((edge) => edge.kind === "transformation_line");
  expect(lines.filter((edge) => [edge.source, edge.target].includes(work.id))).toHaveLength(2);
  // Raw goes in, Part comes out: the columns read along the flow.
  const x = (label: string) => nodes.find((node) => node.label === label)!.x;
  expect(x("Raw")).toBeLessThan(x("Work of Plant"));
  expect(x("Work of Plant")).toBeLessThan(x("Part"));
});

test("a page of information alone reads against the graph, with what comes in in the first column", async () => {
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
    exec("scflow/define_process", { actor: "Planning", transformation_type: "Plan", name, consumed_items, produced_items: [produced] });
  await define("Forecasting", ["Order", "History"], "Forecast");
  await define("Purchasing", ["Forecast", "Stock"], "Purchase");
  await define("Releasing", ["Order"], "Work order");
  await exec("scflow/create_scope", { name: "Planning", owner_actor: "Planning" });
  const interior = (await query("scflow.scope")).find((scope) => scope.owner_actor)!;

  // The graph reads right to left, as a network does: information reads left to right in it.
  const graph = await ensureGraph(mcl, locator, "Inside", "right-to-left", "graph:2", String(interior.id));
  await fillPage(mcl, locator, graph);
  const nodes = await projectNodes(mcl, locator, graph, "en");
  const x = (label: string) => nodes.find((node) => node.label === label)!.x;
  expect([x("History"), x("Stock")]).toEqual([x("Order"), x("Order")]);
  expect(x("Order")).toBeLessThan(x("Forecasting"));
  expect(x("Releasing")).toBe(x("Forecasting"));
  expect(x("Forecast")).toBeLessThan(x("Purchasing"));
  expect(x("Purchasing")).toBeLessThan(x("Purchase"));
});
