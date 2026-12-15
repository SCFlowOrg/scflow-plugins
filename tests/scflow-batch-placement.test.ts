import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument, withoutGrid } from "./helpers/runtime";

async function fixture() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await withoutGrid(mcl, locator, await ensureGraph(mcl, locator, "Graph", "left-to-right"));
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_scope", { name: "Main" });
  /** What the framework does around an AI batch or a macro: one transaction, prepared then committed. */
  const batch = async (steps: Array<[string, Record<string, unknown>]>, between?: () => Promise<void>) => {
    await runtime.history.begin(docId, "batch");
    for (const [id, params] of steps) await exec(id, params);
    await between?.();
    const { delta } = await runtime.history.prepare(docId);
    await runtime.history.commit(docId);
    return delta;
  };
  const chain = (n: number): Array<[string, Record<string, unknown>]> => Array.from({ length: n }, (_, i): Array<[string, Record<string, unknown>]> => [
    ["scflow/create_actor", { type: "Plant", name: `A${i}`, scope: "Main" }],
    ...(i ? [["scflow/create_flow", { source: `A${i - 1}`, destination: `A${i}` }] as [string, Record<string, unknown>]] : []),
  ]).flat();
  return { runtime, mcl, locator, docId, exec, query, batch, chain };
}

test("a batch shows its elements in the graph once, when the transaction is prepared, as one undo step", async () => {
  const f = await fixture();
  let during = -1;
  const delta = await f.batch(f.chain(4), async () => { during = (await f.query("graph.graph_node")).length; });
  expect(during).toBe(0);
  const actors = await f.query("scflow.actor");
  const nodes = await f.query("graph.graph_node");
  const x = (name: string) => Number(nodes.find((node) => refId(node.actor) === actors.find((actor) => actor.name === name)?.id)?.x);
  expect([x("A0"), x("A1"), x("A2"), x("A3")]).toEqual([120, 300, 480, 660]);
  expect(await f.query("graph.graph_edge")).toHaveLength(0);

  await f.runtime.history.begin(f.docId, "undo");
  await f.runtime.history.revert(f.docId, delta);
  await f.runtime.history.prepare(f.docId);
  await f.runtime.history.commit(f.docId);
  expect(await f.query("scflow.actor")).toHaveLength(0);
  expect(await f.query("graph.graph_node")).toHaveLength(0);
});

test("the placement work of a batch does not grow with its number of steps", async () => {
  const placements = async (n: number) => {
    const f = await fixture();
    let count = 0;
    const original = f.mcl.runCommand.bind(f.mcl);
    (f.mcl as { runCommand: unknown }).runCommand = async (locator: string, command: { kind: string; schema?: string }) => {
      if (command.kind === "query" && command.schema === "graph.flow_graph") count++;
      return original(locator, command as never);
    };
    await f.batch(f.chain(n));
    return count;
  };
  const small = await placements(3);
  expect(small).toBeGreaterThan(0);
  expect(await placements(12)).toBe(small);
});

test("an action of a module in the middle of a batch sees what the earlier steps created", async () => {
  const f = await fixture();
  await f.batch([
    ["scflow/create_actor", { type: "Plant", name: "A", scope: "Main" }],
    ["graph/place_node", { actor: "A", x: 500, y: 300 }],
    ["scflow/create_actor", { type: "Plant", name: "B", scope: "Main" }],
  ]);
  const actors = await f.query("scflow.actor");
  const nodes = await f.query("graph.graph_node");
  expect(nodes).toHaveLength(2);
  const a = nodes.find((node) => refId(node.actor) === actors.find((actor) => actor.name === "A")?.id);
  expect([a?.x, a?.y]).toEqual([500, 300]);
});

test("a rolled back batch leaves nothing to place, and the next transaction starts clean", async () => {
  const f = await fixture();
  await f.runtime.history.begin(f.docId, "batch");
  await f.exec("scflow/create_actor", { type: "Plant", name: "Lost", scope: "Main" });
  await f.runtime.history.rollback(f.docId);
  await f.batch([["scflow/create_actor", { type: "Plant", name: "Kept", scope: "Main" }]]);
  const actors = await f.query("scflow.actor");
  expect(actors.map((actor) => actor.name)).toEqual(["Kept"]);
  expect(await f.query("graph.graph_node")).toHaveLength(1);
});
