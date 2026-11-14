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
  await exec("scflow/create_actor_type", { display_name: "Plant" });
  await exec("scflow/create_item_type", { display_name: "Goods", domain: "physical" });
  await exec("scflow/create_item", { type: "Goods", display_name: "Box" });
  const heldNodeOwners = async () => {
    const held = new Map((await query("scflow.item_at_actor")).map((h) => [String(h.id), refId(h.actor)]));
    const names = new Map((await query("scflow.actor")).map((a) => [String(a.id), (a.display_name as Record<string, string>).en]));
    return (await query("graph.graph_node")).filter((n) => n.kind === "item_at_actor").map((n) => names.get(held.get(refId(n.item_at_actor) ?? "") ?? "")).sort();
  };
  return { exec, query, heldNodeOwners };
}

test("a flow carrying an item between leaf actors adds no item box", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "A" });
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "B" });
  await f.exec("scflow/create_flow", { source: "A", destination: "B", item: "Box" });
  expect((await f.query("scflow.item_at_actor")).length).toBe(2);
  expect(await f.heldNodeOwners()).toEqual([]);
});

test("a flow carrying an item to an actor with child actors shows the item there", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "A" });
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "B" });
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "B1", parent_actor: "B" });
  await f.exec("scflow/create_flow", { source: "A", destination: "B", item: "Box" });
  expect(await f.heldNodeOwners()).toEqual(["B"]);
});

test("an explicit holding on a leaf actor still shows the item", async () => {
  const f = await fixture();
  await f.exec("scflow/create_actor", { type: "Plant", display_name: "A" });
  await f.exec("scflow/hold_item", { actor: "A", item: "Box" });
  expect(await f.heldNodeOwners()).toEqual(["A"]);
});
