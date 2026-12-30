/**
 * The geometry of an edge: left out until set, written on the record created by
 * the first edit, and cleared from a form. Looks come from the flow type.
 */
import { expect, test } from "bun:test";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { withoutUnset } from "document-runtime-core/routing";
import { addScopeLanes, createEdge, edgeTargetOf, ensureGraph, placeActors, projectEdges, projectNodes, shapeEdge } from "scflow-graph-core";
import { geometryValues, routingChoice } from "../plugins/scflow/src/edgeGeometry";
import { createScflowTestRuntime, ensureDefaultItem } from "./helpers/runtime";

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
  await ensureDefaultItem(core.mcl, locator);
  await createEdge(core.mcl, locator, graph, na!, nb!);
  const view = async () => (await projectEdges(core.mcl, locator, graph, "en"))[0]!;
  return { core, locator, graph, node: na!, exec, view, query, writer: createTableWriter(core as never) };
}

const SHAPE = ["variant", "color", "width", "gap", "labelPlacement", "fontSize", "parallelIndex", "taxiDirection", "recordId"];

test("a new edge and node send none of the optional fields, and have no record", async () => {
  const { core, locator, graph, view } = await setup();
  const edge = await view();
  for (const key of SHAPE) expect((edge as unknown as Row)[key]).toBeUndefined();
  // placeActors stacks the nodes 24 apart: aligned, so the default routing is straight (routing.ts).
  expect(edge).toMatchObject({ routing: "straight", taxiTurn: 0.5, curveDistance: 40, correction: "normal", depth: 1, lineStyle: "solid" });
  expect(geometryValues(edge)).toMatchObject({ taxi_direction: "auto", parallel_index: "", gap: "", font_size: "", layout_correction: "normal" });
  expect((await projectNodes(core.mcl, locator, graph, "en"))[0]!.fontSize).toBeUndefined();
});

test("geometry edits are drawn, and an emptied number is not set again", async () => {
  const { core, locator, graph, node, view, query, writer } = await setup();
  const id = await shapeEdge(core.mcl, locator, graph, await view(), { gap: 4, label_placement: "along", font_size: 16, parallel_index: 0, taxi_direction: "vertical" });
  expect(await view()).toMatchObject({ recordId: id, gap: 4, labelPlacement: "along", fontSize: 16, parallelIndex: 0, taxiDirection: "vertical" });

  for (const key of ["gap", "font_size", "parallel_index"]) await writer.setProperty("doc", "graph.graph_edge", id, key, undefined);
  const edge = await view();
  for (const key of ["gap", "fontSize", "parallelIndex"]) expect((edge as unknown as Row)[key]).toBeUndefined();
  const shown = withoutUnset(core.routingManifests(), "graph.graph_edge", await query("graph.graph_edge", id));
  expect(Object.keys(shown)).not.toContain("gap");
  expect(Object.keys(shown)).not.toContain("parallel_index");

  await writer.setProperty("doc", "graph.graph_node", node, "font_size", 20);
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.id === node)!.fontSize).toBe(20);
  await writer.setProperty("doc", "graph.graph_node", node, "font_size", undefined);
  expect((await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.id === node)!.fontSize).toBeUndefined();
});

test("emptying a number with a default restores the default", async () => {
  const { view, query, writer, core, locator, graph } = await setup();
  const id = await shapeEdge(core.mcl, locator, graph, await view(), { layout_correction: "longer", layout_levels: 3 });
  await writer.setProperty("doc", "graph.graph_edge", id, "layout_levels", undefined);
  expect((await query("graph.graph_edge", id)).layout_levels).toBe(1);

  await core.runModelAction("doc", "scflow/create_scope", { name: "North" });
  const scope = ((await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.scope" } as never)).after as Row[])[0]!;
  const [lane] = await addScopeLanes(core.mcl, locator, graph, [String(scope.id)], { x: 0, y: 0 });
  await core.runModelAction("doc", "graph/set_lane_group", { graph, id: String(scope.id), group: "G", group_index: 3 });
  await writer.setProperty("doc", "graph.graph_lane", lane!, "group_index", undefined);
  expect((await query("graph.graph_lane", lane!)).group_index).toBe(1);
});

test("the look of an edge is the look of its flow type, in every graph", async () => {
  const { core, exec, locator, graph, view } = await setup();
  const type = await exec("scflow/create_flow_type", { name: "Regulatory", domain: "physical" });
  const [flow] = (await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.flow" } as never)).after as Row[];
  await exec("scflow/update_flow", { id: flow!.id, type: type.id });
  expect(await view()).toMatchObject({ lineStyle: "solid", label: "⚠ Regulatory", missingRoute: true });
  await exec("graph/update_graph_flow_style", { id: type.id, color: "#aa0000", line_style: "dotted", variant: "block", width: 12 });
  expect(await view()).toMatchObject({ color: "#aa0000", lineStyle: "dotted", variant: "block", width: 12 });
  await shapeEdge(core.mcl, locator, graph, await view(), { gap: 6 });
  expect(await view()).toMatchObject({ color: "#aa0000", gap: 6 });
  expect((await view()).outlineColor).toBeUndefined();
  await exec("graph/style_flow_type", { type: type.id, outline_color: "#111111" });
  expect(await view()).toMatchObject({ variant: "block", outlineColor: "#111111" });
});

test("the outline color of a tag style wins over the one of the flow type", async () => {
  const { core, exec, locator, view } = await setup();
  const type = await exec("scflow/create_flow_type", { name: "Regulatory", domain: "physical" });
  const [flow] = (await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.flow" } as never)).after as Row[];
  await exec("scflow/update_flow", { id: flow!.id, type: type.id, tags: ["critical"] });
  await exec("graph/style_flow_type", { type: type.id, variant: "block", outline_color: "#111111" });
  await exec("graph/style_tag", { tag: "critical", element: "edge", line_style: "dashed" });
  // A tag style without an outline color keeps the one of the type.
  expect(await view()).toMatchObject({ lineStyle: "dashed", outlineColor: "#111111" });
  await exec("graph/style_tag", { tag: "critical", element: "edge", outline_color: "#ef4444" });
  expect(await view()).toMatchObject({ outlineColor: "#ef4444" });
});

test("auto gives the shape back to the positions and keeps the rest; shaping by hand fixes it again", async () => {
  const { exec, locator, graph, view, query, core } = await setup();
  const target = async () => ({ graph, ...edgeTargetOf(await view()) });

  // An edge without a record is automatic already: none is created.
  await exec("graph/shape_edge", { ...(await target()), routing: "auto" });
  expect((await view()).recordId).toBeUndefined();

  await exec("graph/shape_edge", { ...(await target()), routing: "taxi", taxi_direction: "vertical", gap: 6 });
  expect(routingChoice(await view())).toBe("taxi");
  await exec("graph/shape_edge", { ...(await target()), routing: "auto" });
  // The nodes are aligned: the computed shape is straight.
  const auto = await view();
  expect(auto).toMatchObject({ routing: "straight", autoRouting: true, gap: 6 });
  expect(auto.taxiDirection).toBeUndefined();
  expect(routingChoice(auto)).toBe("auto");

  // Another field leaves the shape automatic.
  await shapeEdge(core.mcl, locator, graph, auto, { gap: 8 });
  expect(await view()).toMatchObject({ autoRouting: true, gap: 8 });

  // A dragged handle writes the drawn routing with its turn.
  const id = await shapeEdge(core.mcl, locator, graph, await view(), { taxi_turn: 0.25 });
  expect(await view()).toMatchObject({ routing: "straight", taxiTurn: 0.25, gap: 8 });
  expect((await view()).autoRouting).toBeUndefined();
  expect((await query("graph.graph_edge", id)).routing).toBe("straight");
});

test("a node can choose the position of its label, or follow its type again", async () => {
  const { core, locator, graph, node, writer } = await setup();
  const shown = async () => (await projectNodes(core.mcl, locator, graph, "en")).find((n) => n.id === node)!;
  const ofType = (await shown()).style.labelPosition;

  await writer.setProperty("doc", "graph.graph_node", node, "label_position", "below");
  await core.runModelAction("doc", "graph/arrange", { graph });
  expect(await shown()).toMatchObject({ labelPosition: "below", style: { labelPosition: "below" } });

  await writer.setProperty("doc", "graph.graph_node", node, "label_position", "");
  expect((await shown()).labelPosition).toBeUndefined();
  expect((await shown()).style.labelPosition).toBe(ofType);
});
