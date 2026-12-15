import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, executeModelAction, refId, type FlowDirection } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument, withoutGrid } from "./helpers/runtime";

async function fixture(direction: FlowDirection = "left-to-right") {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await withoutGrid(mcl, locator, await ensureGraph(mcl, locator, "Graph", direction));
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  /** One transaction, as an import or an AI batch: everything is placed together. */
  const batch = async (steps: Array<[string, Record<string, unknown>]>) => {
    await runtime.history.begin(docId, "batch");
    for (const [id, params] of steps) await exec(id, params);
    await runtime.history.prepare(docId);
    await runtime.history.commit(docId);
  };
  const actor = (name: string): [string, Record<string, unknown>] => ["scflow/create_actor", { type: "Plant", name }];
  const flow = (source: string, destination: string): [string, Record<string, unknown>] => ["scflow/create_flow", { source, destination }];
  const position = async (name: string) => {
    const actors = await query("scflow.actor");
    const node = (await query("graph.graph_node")).find((n) => refId(n.actor) === actors.find((a) => a.name === name)?.id);
    return [Number(node?.x), Number(node?.y)];
  };
  return { query, batch, actor, flow, position, mcl, locator, graph };
}

const diamond = (f: Awaited<ReturnType<typeof fixture>>) => [
  ...["A", "B", "C", "D", "E"].map(f.actor),
  f.flow("A", "B"), f.flow("A", "C"), f.flow("B", "D"), f.flow("C", "D"),
];

test("actors without a scope, created together, follow the levels of their flows instead of one column", async () => {
  const f = await fixture();
  await f.batch(diamond(f));
  expect(await f.position("A")).toEqual([120, 90]);
  expect(await f.position("B")).toEqual([300, 90]);
  expect(await f.position("C")).toEqual([300, 210]);
  // The stack of D is one node high against two: D is spread, between B and C.
  expect(await f.position("D")).toEqual([480, 150]);
  expect(await f.position("E")).toEqual([120, 210]);
});

test("the levels run the other way when the graph flows right to left", async () => {
  const f = await fixture("right-to-left");
  await f.batch(diamond(f));
  expect(await f.position("A")).toEqual([480, 90]);
  expect(await f.position("D")).toEqual([120, 150]);
});

test("a node moved by hand stays and is not stacked on, and a later actor extends the levels", async () => {
  const f = await fixture();
  await f.batch(diamond(f));
  const nodes = await f.query("graph.graph_node");
  const actors = await f.query("scflow.actor");
  const idOf = (name: string) => String(nodes.find((n) => refId(n.actor) === actors.find((a) => a.name === name)?.id)?.id);
  await executeModelAction(f.mcl, f.locator, "graph/place_node", { graph: f.graph, actor: "E", x: 500, y: 500 });
  await f.batch([f.actor("F"), f.flow("D", "F")]);
  expect(await f.position("E")).toEqual([500, 500]);
  expect(await f.position("F")).toEqual([660, 90]);
  expect(await f.position("A")).toEqual([120, 90]);
});

test("an actor downstream of a node placed by hand lands beyond it, on the side the flow goes", async () => {
  for (const [direction, beyond] of [["left-to-right", 700 + 120], ["right-to-left", 700 - 120]] as const) {
    const f = await fixture(direction);
    await f.batch([f.actor("Hand")]);
    const nodes = await f.query("graph.graph_node");
    await executeModelAction(f.mcl, f.locator, "graph/place_node", { graph: f.graph, actor: refId(nodes[0]?.actor)!, x: 700, y: 300 });
    await f.batch([f.actor("Next"), f.flow("Hand", "Next")]);
    const [x] = await f.position("Next");
    expect(direction === "left-to-right" ? x! >= beyond : x! <= beyond).toBe(true);
  }
});
