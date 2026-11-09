import { expect, test } from "bun:test";
import { ensureGraph, placeActors } from "scflow-graph-core";
import { automaticLayout, layoutGraph } from "scflow-graph-layout";
import { createTestDocument } from "./helpers/runtime";

test("automatic layout separates disconnected actor nodes", () => {
  const nodes = ["a", "b", "c"].map((id) => ({ id, width: 120, height: 60 }));
  const positions = automaticLayout(nodes, []);
  expect(positions).toHaveLength(3);
  for (let i = 1; i < positions.length; i++) {
    const current = positions[i];
    const previous = positions[i - 1];
    if (!current || !previous) throw new Error("Missing placement");
    expect(Math.abs(current.position.y - previous.position.y)).toBeGreaterThanOrEqual(60);
  }
});

test("automatic layout places a source before its target", () => {
  const positions = automaticLayout(
    ["a", "b"].map((id) => ({ id, width: 120, height: 60 })),
    [{ source: "a", target: "b" }],
  );
  const a = positions.find((node) => node.id === "a");
  const b = positions.find((node) => node.id === "b");
  if (!a || !b) throw new Error("Missing placement");
  expect(b.position.x - a.position.x).toBeGreaterThanOrEqual(120);
  expect(automaticLayout([], [])).toEqual([]);
});

test("the layout tool writes positions through the action of the module", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<any>;
  await exec("scflow/create_actor_type", { display_name: "Plant" });
  const a = await exec("scflow/create_actor", { type: "Plant", display_name: "A" });
  const b = await exec("scflow/create_actor", { type: "Plant", display_name: "B" });
  const graph = await ensureGraph(mcl, locator);
  const [nodeA, nodeB] = await placeActors(mcl, locator, graph, [a.id, b.id], { x: 0, y: 0 });
  await exec("graph/create_graph_edge", { graph, source: nodeA, target: nodeB });

  const calls: string[] = [];
  const spy = { ...mcl, runCommand: mcl.runCommand.bind(mcl), runAction: (at: string, id: string, params: unknown) => { calls.push(id); return (mcl as any).runAction(at, id, params); } };
  expect((await layoutGraph(spy as never, locator, graph)).sort()).toEqual([nodeA!, nodeB!].sort());
  expect(new Set(calls)).toEqual(new Set(["graph/update_graph_node"]));

  const nodes = (await mcl.runCommand(locator, { kind: "query", schema: "graph.graph_node", filters: { graph } } as never)).after as any[];
  const x = (id: string) => nodes.find((node) => node.id === id).x;
  expect(x(nodeB!) - x(nodeA!)).toBeGreaterThanOrEqual(160);
});
