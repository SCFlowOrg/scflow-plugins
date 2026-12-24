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
