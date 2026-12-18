import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "../packages/scflow-graph-core/placement";
import { expect, test } from "bun:test";
import { arrangeLaneGroups, nameGroupsOfGesture, ensureGraph, addScopeLanes, placeActors, projectLanes } from "scflow-graph-core";
import { createScflowTestRuntime, withoutGrid } from "./helpers/runtime";

const lane = (id: string, group: string, index: number, x: number, extra: Partial<{ y: number; width: number; height: number }> = {}) =>
  ({ id, group, index, x, y: 0, width: 100, height: 200, ...extra });

test("a group lays its lanes side by side by index, then by x", () => {
  const moves = arrangeLaneGroups([lane("a", "P", 2, 0), lane("b", "P", 1, 300), lane("c", "", 0, 50)]);
  expect(moves.map((m) => [m.id, m.x])).toEqual([["b", 0], ["a", 100]]);
});

test("a group keeps its left edge and top, and its lanes share the tallest height", () => {
  const moves = arrangeLaneGroups([lane("a", "P", 1, 40, { y: 10, height: 100 }), lane("b", "P", 2, 40, { y: 30, height: 300 })]);
  expect(moves.find((m) => m.id === "a")).toMatchObject({ x: 40, y: 10, height: 300, dx: 0, dy: 0 });
  expect(moves.find((m) => m.id === "b")).toMatchObject({ x: 140, y: 10, height: 300, dy: -20 });
});

test("an arranged group leaves nothing to move", () => {
  expect(arrangeLaneGroups([lane("a", "P", 1, 0), lane("b", "P", 2, 100)])).toEqual([]);
});

async function document() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  return { core, locator };
}

test("the index of a scope orders its lane in the group, and its actors follow it", async () => {
  const { core, locator } = await document();
  await core.runModelAction("doc", "scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const names = ["Source", "Make", "Deliver"];
  const scopes: string[] = [];
  for (const name of names) scopes.push(((await core.runModelAction("doc", "scflow/create_scope", { name: name })) as { id: string }).id);
  const actor = (await core.runModelAction("doc", "scflow/create_actor", { name: "Lyon", type: "Plant", scope: "Source" })) as { id: string };
  const graph = await ensureGraph(core.mcl, locator);
  const lanes = await addScopeLanes(core.mcl, locator, graph, scopes, { x: 0, y: 0 });
  const [node] = await placeActors(core.mcl, locator, graph, [actor.id], { x: 20, y: 30 }, lanes[0]);

  for (const [i, name] of names.entries()) await core.runModelAction("doc", "graph/style_scope", { scope: name, group: "Production", group_index: names.length - i });

  const drawn = await projectLanes(core.mcl, locator, graph, "en");
  const order = [...drawn].sort((a, b) => a.x - b.x).map((l) => l.title);
  expect(order).toEqual(["Deliver", "Make", "Source"]);
  expect(drawn.every((l) => l.group === "Production")).toBe(true);
  const source = drawn.find((l) => l.title === "Source")!;
  const [moved] = ((await core.mcl.runCommand(locator, { kind: "query", schema: "graph.graph_node", filters: { id: node } } as never)).after as any[]);
  expect(moved.x).toBe(20 + source.x);
});

test("renaming a group changes the group of every lane in it", async () => {
  const { core, locator } = await document();
  await ensureGraph(core.mcl, locator);
  for (const name of ["A", "B", "C"]) await core.runModelAction("doc", "scflow/create_scope", { name: name });
  await core.runModelAction("doc", "graph/set_lane_group", { id: "A", group: "Old", arrange: false });
  await core.runModelAction("doc", "graph/set_lane_group", { id: "B", group: "Old", arrange: false });
  await core.runModelAction("doc", "graph/rename_lane_group", { group: "Old", name: "New" });
  const lanes = (await core.mcl.runCommand(locator, { kind: "query", schema: "graph.graph_lane" } as never)).after as any[];
  expect(lanes.map((lane) => lane.group || "").sort()).toEqual(["New", "New"]);
  await expect(core.runModelAction("doc", "graph/rename_lane_group", { group: "Old", name: "Other" })).rejects.toThrow();
});

test("a horizontal group stacks its lanes as rows, by index", () => {
  const rows = (id: string, index: number, y: number) => ({ id, group: "P", index, x: 0, y, width: 300, height: 100 });
  const moves = arrangeLaneGroups([rows("a", 2, 0), rows("b", 1, 400)], true);
  expect(moves.map((m) => [m.id, m.y])).toEqual([["b", 0], ["a", 100]]);
});

async function lanesDocument() {
  const { core, locator } = await document();
  await core.runModelAction("doc", "scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  for (const name of ["North", "South"]) await core.runModelAction("doc", "scflow/create_scope", { name: name });
  await core.runModelAction("doc", "scflow/create_actor", { name: "Lyon", type: "Plant", scope: "North" });
  const graph = await withoutGrid(core.mcl, locator, await ensureGraph(core.mcl, locator));
  const lanes = await addScopeLanes(core.mcl, locator, graph, await scopeIds(core, locator), { x: 0, y: 0 });
  return { core, locator, graph, lanes };
}
const scopeIds = async (core: any, locator: string) => ((await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.scope" })).after as any[]).map((s) => String(s.id));
const query = async (core: any, locator: string, schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema })).after as any[];

test("the orientation of the lanes is a field of the graph, and the lanes and nodes follow it", async () => {
  const { core, locator, graph, lanes } = await lanesDocument();
  const [actor] = await query(core, locator, "scflow.actor");
  await placeActors(core.mcl, locator, graph, [String(actor.id)], { x: 20, y: 30 }, lanes[0]);
  expect((await query(core, locator, "graph.flow_graph"))[0].lane_orientation).toBe("vertical");
  await core.runModelAction("doc", "graph/set_lane_orientation", { lane_orientation: "horizontal" });
  expect((await query(core, locator, "graph.flow_graph"))[0].lane_orientation).toBe("horizontal");
  const [north, south] = await query(core, locator, "graph.graph_lane");
  // Each lane takes the sizes of a horizontal one, around its content, and keeps its gap.
  expect([north.x, north.y, north.width, north.height]).toEqual([0, 0, HORIZONTAL_LANE_LENGTH, DEFAULT_LANE_HEIGHT]);
  expect([south.x, south.y, south.width, south.height]).toEqual([0, DEFAULT_LANE_HEIGHT + LANE_GAP, HORIZONTAL_LANE_LENGTH, DEFAULT_LANE_HEIGHT]);
  const [node] = await query(core, locator, "graph.graph_node");
  expect([node.x, node.y]).toEqual([30, 20]);
  await core.runModelAction("doc", "graph/set_lane_orientation", { lane_orientation: "vertical" });
  expect((await query(core, locator, "graph.graph_lane"))[1].x).toBe(DEFAULT_LANE_WIDTH + LANE_GAP);
});

test("a lane is placed and sized by its scope, and its nodes move with it", async () => {
  const { core, locator, graph, lanes } = await lanesDocument();
  const [actor] = await query(core, locator, "scflow.actor");
  await placeActors(core.mcl, locator, graph, [String(actor.id)], { x: 20, y: 30 }, lanes[0]);
  await core.runModelAction("doc", "graph/place_lane", { scope: "North", x: 100, y: 50, width: 300 });
  const north = (await query(core, locator, "graph.graph_lane")).find((l) => l.id === lanes[0])!;
  expect([north.x, north.y, north.width]).toEqual([100, 50, 300]);
  const [node] = await query(core, locator, "graph.graph_node");
  expect([node.x, node.y]).toEqual([120, 80]);
});

test("a lane of a group changes its size only, and the group shares the height", async () => {
  const { core, locator } = await lanesDocument();
  for (const [i, name] of ["North", "South"].entries()) await core.runModelAction("doc", "graph/style_scope", { scope: name, group: "G", group_index: i + 1 });
  await expect(core.runModelAction("doc", "graph/place_lane", { scope: "North", x: 10 })).rejects.toThrow(/group/);
  await core.runModelAction("doc", "graph/place_lane", { scope: "South", height: 400, width: 250 });
  const [north, south] = await query(core, locator, "graph.graph_lane");
  expect([north.height, south.height, south.width]).toEqual([400, 400, 250]);
});

test("a scope joining a group snaps beside it at the end, and the group stays where it was", async () => {
  const { core, locator } = await document();
  for (const name of ["A", "B", "C"]) await core.runModelAction("doc", "scflow/create_scope", { name: name });
  const graph = await ensureGraph(core.mcl, locator);
  const ids = ((await core.mcl.runCommand(locator, { kind: "query", schema: "scflow.scope" } as never)).after as any[]).map((s) => String(s.id));
  const [laneA, laneB, laneC] = await addScopeLanes(core.mcl, locator, graph, ids, { x: 0, y: 0 });
  await core.runModelAction("doc", "graph/place_lane", { scope: "A", x: 1000, y: 100 });
  await core.runModelAction("doc", "graph/style_scope", { scope: "A", group: "G" });
  await core.runModelAction("doc", "graph/style_scope", { scope: "B", group: "G" });
  const lanes = await projectLanes(core.mcl, locator, graph, "en");
  const at = (id: string) => lanes.find((l) => l.id === id)!;
  expect([at(laneA!).x, at(laneA!).y]).toEqual([1000, 100]);
  expect([at(laneB!).x, at(laneB!).y]).toEqual([1000 + DEFAULT_LANE_WIDTH, 100]);
  expect(at(laneC!).group).toBeUndefined();
  await core.runModelAction("doc", "graph/style_scope", { scope: "C", group: "G" });
  const after = await projectLanes(core.mcl, locator, graph, "en");
  expect(after.filter((l) => l.group === "G").sort((a, b) => a.x - b.x).map((l) => l.title)).toEqual(["A", "B", "C"]);
  expect(after.find((l) => l.id === laneA)!.x).toBe(1000);
});

test("a group created by a gesture is named G1, G2, ... skipping the names in use; an existing group keeps its name", async () => {
  const { core, locator } = await document();
  const graph = await ensureGraph(core.mcl, locator);
  for (const name of ["A", "B"]) await core.runModelAction("doc", "scflow/create_scope", { name });
  await core.runModelAction("doc", "graph/set_lane_group", { id: "A", group: "G1", arrange: false });
  await core.runModelAction("doc", "graph/set_lane_group", { id: "B", group: "East", arrange: false });
  const names = await nameGroupsOfGesture(core.mcl, locator, graph, ["East", "shell-1", null, "shell-2", "shell-1"]);
  expect([...names]).toEqual([["East", "East"], ["shell-1", "G2"], ["shell-2", "G3"]]);
});
