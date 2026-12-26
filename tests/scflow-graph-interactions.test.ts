/** The interactions that go with the graphs: what a graph shows when it is prepared, and the view it belongs to. */
import { expect, test } from "bun:test";
import { projectNodes, refId, syncActorScope, projectLanes, showEntities } from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";

type Row = Record<string, unknown>;

async function site() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Row) => runtime.runModelAction(docId, id, params) as Promise<{ id: string; graph: string }>;
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await exec("scflow/create_item", { name: "Part A", type: "Part" });
  const press = await exec("scflow/create_actor", { type: "Site", name: "Press" });
  return { exec, query, mcl, locator, press: press.id };
}

test("a view just created does not take over the graph a deleted view left under its key", async () => {
  const f = await site();
  await f.exec("graph/ensure_graph", { view_key: "graph:2", name: "Graph", actor: f.press });
  await f.exec("graph/ensure_graph", { view_key: "graph:2", name: "Graph", replace: true });
  const graphs = await f.query("graph.flow_graph");
  expect(graphs).toHaveLength(1);
  expect(refId(graphs[0]!.actor)).toBeFalsy();
});

test("the graph of an actor shows its content when it is prepared, and gets what it lacks when it is opened", async () => {
  const f = await site();
  await f.exec("scflow/hold_item", { holder: "Press", item: "Part A", name: "In" });
  const { graph } = await f.exec("graph/ensure_graph", { view_key: "graph:press", name: "Graph", actor: f.press });
  const count = async () => (await projectNodes(f.mcl, f.locator, graph, "en")).length;
  expect(await count()).toBe(1);
  await f.exec("scflow/hold_item", { holder: "Press", item: "Part A", name: "Out" });
  await f.exec("graph/ensure_graph", { view_key: "graph:press", name: "Graph" });
  expect(await count()).toBe(1);
  await f.exec("graph/ensure_graph", { view_key: "graph:press", name: "Graph", complete: true });
  expect(await count()).toBe(2);
});

test("an actor dragged into a lane takes its scope, and out of every lane has none", async () => {
  const f = await site();
  const north = await f.exec("scflow/create_scope", { name: "North" });
  const { graph } = await f.exec("graph/ensure_graph", { view_key: "graph:1", name: "Graph" });
  await showEntities(f.mcl, f.locator, graph, { actors: [f.press], scopes: [north.id] });
  const [lane] = await projectLanes(f.mcl, f.locator, graph, "en");
  const scopeOf = async () => refId((await f.query("scflow.actor"))[0]!.scope);
  await syncActorScope(f.mcl, f.locator, f.press, lane!.id);
  expect(await scopeOf()).toBe(north.id);
  await syncActorScope(f.mcl, f.locator, f.press, null);
  expect(await scopeOf()).toBeFalsy();
});
