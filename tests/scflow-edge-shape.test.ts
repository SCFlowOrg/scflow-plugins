/** The optional look of graph edges and nodes: projected when set, left out when not, cleared from a form. */
import { expect, test } from "bun:test";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { withoutUnset } from "document-runtime-core/routing";
import { createEdge, ensureGraph, materializeVisualEdge, placeActors, projectEdges, projectNodes } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";

type Row = Record<string, unknown>;

async function setup() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const exec = (id: string, params: Row) => core.runModelAction("doc", id, params) as Promise<Row>;
  const query = async (schema: string, id: string) => ((await core.mcl.runCommand(locator, { kind: "query", schema, filters: { id } } as never)).after as Row[])[0]!;
  await exec("scflow/create_actor_type", { name: "Site" });
  const a = await exec("scflow/create_actor", { type: "Site", name: "A" });
  const b = await exec("scflow/create_actor", { type: "Site", name: "B" });
  const graph = await ensureGraph(core.mcl, locator);
  const [na, nb] = await placeActors(core.mcl, locator, graph, [String(a.id), String(b.id)], { x: 0, y: 0 });
  const [edge] = await createEdge(core.mcl, locator, graph, na!, nb!);
  return { core, locator, graph, node: na!, edge: edge!, query, writer: createTableWriter(core as never) };
}

const SHAPE = ["variant", "outlineColor", "width", "gap", "labelPlacement", "fontSize", "parallelIndex", "taxiDirection"];

test("a new edge and node send none of the optional look fields", async () => {
  const { core, locator, graph } = await setup();
  const [view] = await projectEdges(core.mcl, locator, graph, "en");
  for (const key of SHAPE) expect((view as unknown as Row)[key]).toBeUndefined();
  expect((await projectNodes(core.mcl, locator, graph, "en"))[0]!.fontSize).toBeUndefined();
});

test("form edits are drawn, and an emptied number is not set again", async () => {
  const { core, locator, graph, node, edge, query, writer } = await setup();
  const set = (key: string, value: unknown) => writer.setProperty("doc", "graph.graph_edge", edge, key, value);
  const edits: Row = { variant: "block", outline_color: "#000000", width: 30, gap: 4, label_placement: "along", font_size: 16, parallel_index: 0, taxi_direction: "vertical" };
  for (const [key, value] of Object.entries(edits)) await set(key, value);
  expect((await projectEdges(core.mcl, locator, graph, "en"))[0]).toMatchObject({
    variant: "block", outlineColor: "#000000", width: 30, gap: 4, labelPlacement: "along", fontSize: 16, parallelIndex: 0, taxiDirection: "vertical",
  });

  for (const key of ["width", "gap", "font_size", "parallel_index"]) await set(key, undefined);
  const [view] = await projectEdges(core.mcl, locator, graph, "en");
  for (const key of ["width", "gap", "fontSize", "parallelIndex"]) expect((view as unknown as Row)[key]).toBeUndefined();
  const shown = withoutUnset(core.routingManifests(), "graph.graph_edge", await query("graph.graph_edge", edge));
  expect(Object.keys(shown)).not.toContain("width");
  expect(Object.keys(shown)).not.toContain("parallel_index");
  expect(shown.layout_depth).toBe(1);

  await writer.setProperty("doc", "graph.graph_node", node, "font_size", 20);
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.id === node)!.fontSize).toBe(20);
  await writer.setProperty("doc", "graph.graph_node", node, "font_size", undefined);
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.id === node)!.fontSize).toBeUndefined();
});

test("emptying a number with a default restores the default", async () => {
  const { edge, query, writer, core, locator } = await setup();
  await writer.setProperty("doc", "graph.graph_edge", edge, "layout_depth", 3);
  await writer.setProperty("doc", "graph.graph_edge", edge, "layout_depth", undefined);
  expect((await query("graph.graph_edge", edge)).layout_depth).toBe(1);

  await core.runModelAction("doc", "scflow/create_scope", { name: "North", group_index: 3 });
  const [scope] = (await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.scope" } as never)).after as Row[];
  await writer.setProperty("doc", "scope", String(scope!.id), "group_index", undefined);
  expect((await query("scflow.scope", String(scope!.id))).group_index).toBe(1);
});

test("the record created for a grouped edge keeps its look", async () => {
  const { core, locator, graph } = await setup();
  const nodes = await projectNodes(core.mcl, locator, graph, "en");
  await createEdge(core.mcl, locator, graph, nodes[0]!.id, nodes[1]!.id);
  const [group] = await projectEdges(core.mcl, locator, graph, "en");
  expect(group!.kind).toBe("flow_group");
  const id = await materializeVisualEdge(core.mcl, locator, graph, { ...group!, variant: "block", gap: 6 });
  expect((await projectEdges(core.mcl, locator, graph, "en"))[0]).toMatchObject({ id, variant: "block", gap: 6 });
});
