import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, projectLanes, projectNodes, executeModelAction } from "scflow-graph-core";
import { followsGraph, withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

test("an assistant batch that gives looks on the way is still laid out as one first network", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  // A new network graph shows the physical domain only: this test reads them all.
  await executeModelAction(mcl, locator, "graph/set_domains", { graph, domains: [] });
  runtime.registerModelActions(withGraphFollowUp(
    [...(ACTIONS as unknown as Array<{ id: string; title: string }>), { id: "graph/style_actor_type", title: "Style" }].filter(followsGraph),
  ));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  await runtime.history.begin(docId, "batch");
  await exec("scflow/create_scope_type", { name: "Process" });
  for (const name of ["Source", "Make", "Finance"]) await exec("scflow/create_scope", { name, type: "Process" });
  await exec("scflow/create_actor_type", { name: "Plant", domains: ["physical", "financial"] });
  await exec("graph/style_actor_type", { type: "Plant", shape: "none" });
  await exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await exec("scflow/create_item_type", { name: "Cash", domain: "financial" });
  await exec("scflow/create_transformation_type", { name: "Assembly" });
  const parts = ["P1", "P2", "P3", "P4", "P5", "P6"];
  for (const name of parts) await exec("scflow/create_item", { name, type: "Part" });
  await exec("scflow/create_item", { name: "Payment", type: "Cash" });
  for (const [name, scope] of [["Supplier", "Source"], ["Factory", "Make"], ["Treasury", "Finance"]]) {
    await exec("scflow/create_actor", { name, type: "Plant", scope });
  }
  await exec("scflow/define_process", { holder: "Factory", transformation_type: "Assembly", name: "Assemble", consumed_items: parts.slice(1), produced_items: ["P1"] });
  for (const item of parts.slice(1)) await exec("scflow/create_flow", { source: "Supplier", destination: "Factory", item });
  await exec("scflow/create_flow", { source: "Treasury", destination: "Supplier", item: "Payment" });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);

  const lanes = await projectLanes(mcl, locator, graph, "en");
  const lane = (title: string) => lanes.find((entry) => entry.title === title)!;
  const [source, make, finance] = [lane("Source"), lane("Make"), lane("Finance")];
  expect(make.group).toBeDefined();
  expect(source.group).toBe(make.group!);
  expect(finance.y).toBeGreaterThanOrEqual(make.y + make.height);
  // Sized on the open factory: what it shows fits in its lane, with no room wasted.
  const inside = (await projectNodes(mcl, locator, graph, "en")).filter((node) => node.parentId);
  for (const node of inside) {
    expect(node.x).toBeGreaterThan(make.x);
    expect(node.x).toBeLessThan(make.x + make.width);
    expect(node.y).toBeLessThan(make.y + make.height);
  }
  expect(make.height).toBeLessThan(1000);
});
