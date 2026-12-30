import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, refId, type FlowDirection } from "scflow-graph-core";
import { scopesAlongFlow } from "../packages/scflow-graph-core/placement";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

test("scopes come in the order of the flows between them, and keep their order without any", () => {
  expect(scopesAlongFlow(["C", "P", "S"], [{ source: "S", target: "P" }, { source: "P", target: "C" }])).toEqual(["S", "P", "C"]);
  expect(scopesAlongFlow(["B", "A", "Z"], [])).toEqual(["B", "A", "Z"]);
  expect(scopesAlongFlow(["B", "A"], [{ source: "A", target: "B" }, { source: "B", target: "A" }])).toEqual(["B", "A"]);
});

async function lanesOrder(direction: FlowDirection) {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", direction);
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Site" });
  await runtime.history.begin(docId, "import");
  // Scopes in alphabetical order, the opposite of the flow.
  for (const scope of ["Customers", "Plants", "Suppliers"]) await exec("scflow/create_scope", { name: scope });
  for (const [name, scope] of [["C1", "Customers"], ["P1", "Plants"], ["S1", "Suppliers"]]) await exec("scflow/create_actor", { type: "Site", name, scope });
  await exec("scflow/create_flow", { source: "S1", destination: "P1" });
  await exec("scflow/create_flow", { source: "P1", destination: "C1" });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const scopes = await query("scflow.scope");
  const lanes = (await query("graph.graph_lane")).sort((a, b) => Number(a.x) - Number(b.x));
  const actors = await query("scflow.actor");
  const nodes = await query("graph.graph_node");
  const x = (name: string) => Number(nodes.find((n) => refId(n.actor) === actors.find((a) => a.name === name)?.id)?.x);
  return { exec, query, order: lanes.map((lane) => (scopes.find((s) => s.id === refId(lane.scope))?.name as { en?: string } | undefined)?.en), x };
}

test("new lanes follow the flow from left to right", async () => {
  const { order, x } = await lanesOrder("left-to-right");
  expect(order).toEqual(["Suppliers", "Plants", "Customers"]);
  expect(x("S1")).toBeLessThan(x("P1"));
  expect(x("P1")).toBeLessThan(x("C1"));
});

test("new lanes follow the flow from right to left", async () => {
  const { order, x } = await lanesOrder("right-to-left");
  expect(order).toEqual(["Customers", "Plants", "Suppliers"]);
  expect(x("S1")).toBeGreaterThan(x("P1"));
  expect(x("P1")).toBeGreaterThan(x("C1"));
});

test("changing the direction mirrors lanes and nodes, and changing it back gives the drawing again", async () => {
  const { exec, query } = await lanesOrder("left-to-right");
  const drawing = async () => {
    const lanes = await query("graph.graph_lane");
    const nodes = await query("graph.graph_node");
    return {
      lanes: lanes.sort((a, b) => Number(a.x) - Number(b.x)).map((lane) => lane.id),
      nodes: nodes.sort((a, b) => Number(a.x) - Number(b.x)).map((node) => node.id),
      at: Object.fromEntries([...lanes, ...nodes].map((row) => [String(row.id), [row.x, row.y]])),
    };
  };
  const before = await drawing();
  await exec("graph/set_graph_orientation", { orientation: "right-to-left" });
  const mirrored = await drawing();
  expect(mirrored.lanes).toEqual([...before.lanes].reverse());
  expect(mirrored.nodes).toEqual([...before.nodes].reverse());
  await exec("graph/set_graph_orientation", { orientation: "right-to-left" });
  expect(await drawing()).toEqual(mirrored);
  await exec("graph/set_graph_orientation", { orientation: "left-to-right" });
  expect(await drawing()).toEqual(before);
});
