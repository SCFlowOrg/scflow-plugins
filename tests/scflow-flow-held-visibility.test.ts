import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

async function fixture() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_item_type", { name: "Goods", domain: "physical" });
  await exec("scflow/create_item", { type: "Goods", name: "Box" });
  const heldNodeOwners = async () => {
    const held = new Map((await query("scflow.item_at_actor")).map((h) => [String(h.id), refId(h.actor)]));
    const names = new Map((await query("scflow.actor")).map((a) => [String(a.id), a.name as string]));
    return (await query("graph.graph_node")).filter((n) => n.kind === "item_at_actor").map((n) => names.get(held.get(refId(n.item_at_actor) ?? "") ?? "")).sort();
  };
  return { exec, query, heldNodeOwners };
}

test("a flow carrying an item between leaf actors adds no item box", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", name: "A" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "B" });
  await f.exec("scflow/create_flow", { source: "A", destination: "B", item: "Box" });
  expect((await f.query("scflow.item_at_actor")).length).toBe(2);
  expect(await f.heldNodeOwners()).toEqual([]);
});

test("a flow carrying an item to an actor with an interior draws no item on the page above", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", name: "A" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "B" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "B1", inside: "B" });
  await f.exec("scflow/create_flow", { source: "A", destination: "B", item: "Box" });
  // B stays a plain node: an interior does not open it.
  expect(await f.heldNodeOwners()).toEqual([]);
});

test("an explicit holding on a leaf actor still shows the item", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", name: "A" });
  await f.exec("scflow/hold_item", { actor: "A", item: "Box" });
  expect(await f.heldNodeOwners()).toEqual(["A"]);
});

/** A supplier delivers a raw material to a plant, which ships two products to a customer through a centre. */
async function plantModel(f: Awaited<ReturnType<typeof fixture>>, transformationFirst = false) {
  for (const name of ["Raw", "Finished 1", "Finished 2"]) await f.exec("scflow/create_item", { type: "Goods", name });
  for (const name of ["Supplier", "Plant", "Centre", "Customer"]) await f.exec("scflow/create_actor", { type: "Plant", name });
  await f.exec("scflow/create_transformation_type", { name: "Assembly" });
  const transform = () => f.exec("scflow/create_transformation", { name: "Assemble", type: "Assembly", actor: "Plant" });
  if (transformationFirst) await transform();
  await f.exec("scflow/create_flow", { source: "Supplier", destination: "Plant", item: "Raw" });
  for (const item of ["Finished 1", "Finished 2"]) {
    await f.exec("scflow/create_flow", { source: "Plant", destination: "Centre", item });
    await f.exec("scflow/create_flow", { source: "Centre", destination: "Customer", item });
  }
  if (!transformationFirst) await transform();
}

test.each([false, true])("a transforming plant shows the raw material and its two products (transformation first: %p)", async (first) => {
  const f = await fixture();
  await plantModel(f, first);
  // Three held items of the plant; the supplier, the centre and the customer stay plain nodes.
  expect(await f.heldNodeOwners()).toEqual(["Plant", "Plant", "Plant"]);
});

test("an item given to a plain actor opens it, and it shows what its flows carry", async () => {
  const f = await fixture();
  await f.exec("scflow/create_item", { type: "Goods", name: "Raw" });
  for (const name of ["A", "B"]) await f.exec("scflow/create_actor", { type: "Plant", name });
  await f.exec("scflow/create_flow", { source: "A", destination: "B", item: "Raw" });
  await f.exec("scflow/hold_item", { actor: "B", item: "Box" });
  expect(await f.heldNodeOwners()).toEqual(["B", "B"]);
});
