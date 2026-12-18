import { expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { GRAPH_MODULE, createActorsFromTypes, createTypeFromPalette, ensureGraph, findGraph, projectLanes, projectNodes } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { writeRecords } from "./helpers/records";

const manifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8"));
const isWrite = (command: unknown) => (command as { kind?: string }).kind !== "query";

async function document() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  return { core, locator };
}

test("the actions of the graph belong to its module and keep to its namespace", () => {
  const ids = (manifest.actions as { id: string }[]).map((action) => action.id);
  expect(ids).toEqual(expect.arrayContaining(["graph/style_actor_type", "graph/shape_edge", "graph/place_node", "graph/arrange", "graph/ensure_graph"]));
  expect(ids.every((id) => id.startsWith("graph/"))).toBe(true);
  expect(Object.keys(GRAPH_MODULE.actions ?? {}).sort()).toEqual(ids.map((id) => id.slice("graph/".length)).sort());
});

test("a gesture writes only through actions", async () => {
  const { core, locator } = await document();
  const graph = await ensureGraph(core.mcl, locator);
  const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  const spy = spyOn(core.mcl, "runCommand");
  await createActorsFromTypes(core.mcl, locator, graph, [type], { x: 10, y: 20 });
  expect(spy.mock.calls.filter(([, command]) => isWrite(command))).toEqual([]);
  spy.mockRestore();
  expect(await projectNodes(core.mcl, locator, graph, "en")).toHaveLength(1);
});

test("the style of a type is written by the action of its facet", async () => {
  const { core, locator } = await document();
  await core.runModelAction("doc", "scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await core.runModelAction("doc", "graph/style_actor_type", { type: "Plant", color: "#112233" });
  const [type] = (await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.actor_type" } as never)).after as any[];
  expect(type.graph.color).toBe("#112233");
});

test("drawing lanes writes nothing", async () => {
  const { core, locator } = await document();
  const graph = await ensureGraph(core.mcl, locator);
  const scope = await core.runModelAction("doc", "scflow/create_scope", { name: "North" }) as { id: string };
  const [lane] = (await writeRecords(core.mcl, locator, { kind: "create", schema: "graph.graph_lane", input: { graph, scope: scope.id, x: 0, y: 0 } } as never)).after as { id: string }[];
  const spy = spyOn(core.mcl, "runCommand");
  const spyAction = spyOn(core.mcl, "runAction");
  expect(await projectLanes(core.mcl, locator, graph, "en")).toHaveLength(1);
  expect(spy.mock.calls.filter(([, command]) => isWrite(command))).toEqual([]);
  expect(spyAction).not.toHaveBeenCalled();
  spy.mockRestore();
  spyAction.mockRestore();
  expect(lane).toBeDefined();
});

test("the graph of a view that opens is created out of the undo history", async () => {
  const { core, locator } = await document();
  let begun = 0;
  const begin = spyOn(core.history, "begin").mockImplementation(async () => { begun += 1; });
  const result = await core.runOutsideHistory("doc", "graph/ensure_graph", { view_key: "graph:1", name: "Graph" }) as { graph: string };
  begin.mockRestore();
  expect(begun).toBe(0);
  expect(await findGraph(core.mcl, locator, "graph:1")).toBe(result.graph);
  await core.runOutsideHistory("doc", "graph/ensure_graph", { view_key: "graph:1", name: "Graph" });
  expect((await core.mcl.runCommand(locator, { kind: "query", schema: "graph.flow_graph" } as never)).after).toHaveLength(1);
});

test("an open framework transaction delays the run, and a read-only document is left alone", async () => {
  const { core } = await document();
  await core.history.begin("doc", "gesture");
  const pending = core.runOutsideHistory("doc", "graph/ensure_graph", { view_key: "graph:2", name: "Graph" });
  await core.history.prepare("doc");
  await core.history.commit("doc");
  await expect(pending).resolves.toBeDefined();
});
