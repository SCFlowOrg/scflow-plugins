import { expect, test } from "bun:test";
import { ensureGraph, executeModelAction, placeActors, projectEdges, shapeEdge } from "scflow-graph-core";
import { createTestDocument, withDefaultItem } from "./helpers/runtime";

test("the first edit of an edge is one undo step, which also takes its record away", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const act = (id: string, params: Record<string, unknown>) => executeModelAction<Record<string, any>>(mcl, locator, id, params);
  await act("scflow/create_actor_type", { name: "Plant" });
  const a = await act("scflow/create_actor", { type: "Plant", name: "A" });
  const b = await act("scflow/create_actor", { type: "Plant", name: "B" });
  await act("scflow/create_flow", await withDefaultItem(mcl, locator, { source: "A", destination: "B" }));
  const graph = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, graph, [a.id, b.id], { x: 0, y: 0 });
  const records = async () => (await mcl.runCommand(locator, { kind: "query", schema: "graph.graph_edge" } as never)).after;
  const [view] = await projectEdges(mcl, locator, graph, "en");

  await runtime.history.begin(docId, "edit edge");
  await shapeEdge(mcl, locator, graph, view!, { routing: "curved" });
  const { delta } = await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  expect(await records()).toHaveLength(1);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ routing: "curved", id: view!.id });

  await runtime.history.begin(docId, "undo");
  await runtime.history.revert(docId, delta);
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  expect(await records()).toHaveLength(0);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ routing: "straight", id: view!.id });
});
