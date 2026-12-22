import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, executeModelAction, NODE_GAP as GAP, NODE_SIZE as NODE, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

/** Height of the header of a vertical lane. */
const LANE_HEADER = 36;

type Box = { id: string; x: number; y: number; width: number; height: number };
/** Two boxes closer than the gap, along both axes at once. */
const tooClose = (a: Box, b: Box) => a.x < b.x + b.width + GAP && b.x < a.x + a.width + GAP && a.y < b.y + b.height + GAP && b.y < a.y + a.height + GAP;
const inside = (inner: Box, outer: Box) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Three scopes in a chain, an actor in the middle one that holds five items, read as an AI batch. */
async function fixture() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_item_type", { name: "Goods", domain: "physical" });
  for (const scope of ["Upstream", "Middle", "Downstream"]) await exec("scflow/create_scope", { name: scope });
  await runtime.history.begin(docId, "batch");
  await exec("scflow/create_actor", { type: "Plant", name: "Supplier", scope: "Upstream" });
  await exec("scflow/create_actor", { type: "Plant", name: "Parent", scope: "Middle" });
  await exec("scflow/create_actor", { type: "Plant", name: "Customer", scope: "Downstream" });
  for (const name of ["Raw", "Part", "Kit", "Pack", "Spare"]) await exec("scflow/create_item", { type: "Goods", name });
  for (const item of ["Raw", "Part", "Kit", "Pack", "Spare"]) await exec("scflow/hold_item", { actor: "Parent", item });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const size = (row: Record<string, unknown>) => ({ width: Number(row.width) > 0 ? Number(row.width) : NODE.width, height: Number(row.height) > 0 ? Number(row.height) : NODE.height });
  /** A node is placed by its centre. */
  const box = (row: Record<string, unknown>): Box => { const { width, height } = size(row); return { id: String(row.id), x: Number(row.x) - width / 2, y: Number(row.y) - height / 2, width, height }; };
  const nodes = async () => await query("graph.graph_node");
  const lanes = async () => (await query("graph.graph_lane")).map((l) => ({ id: String(l.id), x: Number(l.x), y: Number(l.y), width: Number(l.width), height: Number(l.height), scope: refId(l.scope) }));
  const actorNode = async (name: string) => {
    const id = (await query("scflow.actor")).find((a) => a.name === name)?.id;
    return (await nodes()).find((n) => n.kind === "actor" && refId(n.actor) === id)!;
  };
  return { query, nodes, lanes, actorNode, box };
}

test("an actor holding five items shows them side by side, inside its lane", async () => {
  const f = await fixture();
  const items = (await f.nodes()).filter((n) => n.kind === "item_at_actor").map(f.box);
  const parent = f.box(await f.actorNode("Parent"));
  expect(items.length).toBe(5);
  // The items sit inside the box of their actor, which the shell sizes around them.
  const content = items;
  for (const [i, a] of content.entries()) for (const b of content.slice(i + 1)) expect(tooClose(a, b)).toBe(false);
  const middleScope = (await f.query("scflow.scope")).find((s) => (s.name as { en: string }).en === "Middle")!.id;
  const lane = (await f.lanes()).find((l) => l.scope === middleScope)!;
  // Below the header of the lane, and a gap from its edges.
  const room = { ...lane, x: lane.x + GAP, y: lane.y + LANE_HEADER + GAP, width: lane.width - 2 * GAP, height: lane.height - LANE_HEADER - 2 * GAP };
  for (const node of content) expect(inside(node, room)).toBe(true);
});

test("the actors of two scopes do not share a position along the axis of the lanes", async () => {
  const f = await fixture();
  const lanes = await f.lanes();
  for (const [i, a] of lanes.entries()) for (const b of lanes.slice(i + 1)) expect(a.x < b.x + b.width && b.x < a.x + a.width).toBe(false);
});

/** A parent actor already in the graph, with a child and a neighbour on its right, that then receives items one flow at a time. */
async function existingParent() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_item_type", { name: "Goods", domain: "physical" });
  for (const scope of ["Upstream", "Middle"]) await exec("scflow/create_scope", { name: scope });
  await exec("scflow/create_actor", { type: "Plant", name: "Supplier", scope: "Upstream" });
  await exec("scflow/create_actor", { type: "Plant", name: "Parent", scope: "Middle" });
  await exec("scflow/create_actor", { type: "Plant", name: "Neighbour", scope: "Middle" });
  await exec("scflow/create_flow", { source: "Parent", destination: "Neighbour" });
  for (const name of ["Raw", "Part", "Kit", "Pack", "Spare"]) await exec("scflow/create_item", { type: "Goods", name });
  const size = (row: Record<string, unknown>) => ({ width: Number(row.width) > 0 ? Number(row.width) : NODE.width, height: Number(row.height) > 0 ? Number(row.height) : NODE.height });
  const box = (row: Record<string, unknown>): Box => { const { width, height } = size(row); return { id: String(row.id), x: Number(row.x) - width / 2, y: Number(row.y) - height / 2, width, height }; };
  const actorNode = async (name: string) => {
    const id = (await query("scflow.actor")).find((a) => a.name === name)?.id;
    return (await query("graph.graph_node")).find((n) => n.kind === "actor" && refId(n.actor) === id)!;
  };
  return { exec, query, box, actorNode };
}

test("an existing actor that receives five items shows them clear of its neighbour, inside its lane", async () => {
  const f = await existingParent();
  const [neighbourBefore, parentBefore] = [await f.actorNode("Neighbour"), await f.actorNode("Parent")];
  for (const item of ["Raw", "Part", "Kit", "Pack", "Spare"]) await f.exec("scflow/hold_item", { actor: "Parent", item });
  // Nodes already there stay where they were.
  const [neighbour, parent] = [await f.actorNode("Neighbour"), await f.actorNode("Parent")];
  expect([neighbour.x, neighbour.y]).toEqual([neighbourBefore.x, neighbourBefore.y]);
  expect([parent.x, parent.y]).toEqual([parentBefore.x, parentBefore.y]);
  const items = (await f.query("graph.graph_node")).filter((n) => n.kind === "item_at_actor").map(f.box);
  // The five given items, and the one the flow of the actor carries: it is open.
  expect(items.length).toBe(6);
  // The items sit inside the box of their actor, which the shell sizes around them; the neighbour stays clear of them.
  const content = [...items, f.box(neighbour)];
  for (const [i, a] of content.entries()) for (const b of content.slice(i + 1)) expect(tooClose(a, b)).toBe(false);
  const middleScope = (await f.query("scflow.scope")).find((s) => (s.name as { en: string }).en === "Middle")!.id;
  const lane = (await f.query("graph.graph_lane")).find((l) => refId(l.scope) === middleScope)!;
  const room = { id: "lane", x: Number(lane.x) + GAP, y: Number(lane.y) + LANE_HEADER + GAP, width: Number(lane.width) - 2 * GAP, height: Number(lane.height) - LANE_HEADER - 2 * GAP };
  for (const node of content) expect(inside(node, room)).toBe(true);
});

test("lanes created with their actors in one batch are fitted around them, with a margin below the header", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  await executeModelAction(mcl, locator, "graph/set_grid", { graph, enabled: false });
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await runtime.history.begin(docId, "batch");
  for (const scope of ["One", "Two"]) await exec("scflow/create_scope", { name: scope });
  await exec("scflow/create_actor", { type: "Plant", name: "A", scope: "One" });
  await exec("scflow/create_actor", { type: "Plant", name: "B", scope: "Two" });
  await exec("scflow/create_flow", { source: "A", destination: "B" });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const lanes = (await query("graph.graph_lane")).sort((a, b) => Number(a.x) - Number(b.x));
  // One node, a margin of 60 on both sides; and below the header, a margin of 60 above and under the node.
  expect(lanes.map((l) => [l.x, l.width, l.height])).toEqual([[0, 240, 216], [290, 240, 216]]);
  const nodes = await query("graph.graph_node");
  expect(nodes.map((n) => [n.x, n.y]).sort()).toEqual([[120, 126], [410, 126]]);
});

/** Actors of one scope, in a batch: `top` and `bottom` feed the stack of `x`, `y` in the opposite order of their creation. */
async function crossed() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  await executeModelAction(mcl, locator, "graph/set_grid", { graph, enabled: false });
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_scope", { name: "Main" });
  await runtime.history.begin(docId, "batch");
  // Created x first, then y: but y is fed by the first source and x by the second.
  for (const name of ["S1", "S2", "S3", "X", "Y", "Z"]) await exec("scflow/create_actor", { type: "Plant", name, scope: "Main" });
  for (const [source, destination] of [["S1", "Z"], ["S2", "Y"], ["S3", "X"]]) await exec("scflow/create_flow", { source, destination });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const yOf = async (name: string) => {
    const id = (await query("scflow.actor")).find((a) => a.name === name)?.id;
    return Number((await query("graph.graph_node")).find((n) => refId(n.actor) === id)!.y);
  };
  return { yOf };
}

test("the nodes of a stack follow the order of their neighbours, so the edges do not cross", async () => {
  const f = await crossed();
  // S1 feeds Z, S2 feeds Y, S3 feeds X: the stack of the targets runs the other way round than they were created.
  expect(await f.yOf("Z")).toBe(await f.yOf("S1"));
  expect(await f.yOf("Y")).toBe(await f.yOf("S2"));
  expect(await f.yOf("X")).toBe(await f.yOf("S3"));
});

test("a stack shorter than the tallest one of its lane is spread over the same height", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", "left-to-right");
  await executeModelAction(mcl, locator, "graph/set_grid", { graph, enabled: false });
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_scope", { name: "Main" });
  await runtime.history.begin(docId, "batch");
  for (const name of ["A", "B", "C", "D"]) await exec("scflow/create_actor", { type: "Plant", name, scope: "Main" });
  for (const [source, destination] of [["A", "D"], ["B", "D"], ["C", "D"]]) await exec("scflow/create_flow", { source, destination });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const actors = await query("scflow.actor");
  const y = async (name: string) => Number((await query("graph.graph_node")).find((n) => refId(n.actor) === actors.find((a) => a.name === name)?.id)!.y);
  const [a, b, c, d] = [await y("A"), await y("B"), await y("C"), await y("D")];
  expect([b - a, c - b]).toEqual([120, 120]);
  // D alone, in the middle of the three that feed it.
  expect(d).toBe(b);
});

test("a node with a single neighbour in the stack before is at its height, and its lane stays as high as its tallest stack", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", "left-to-right");
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_scope", { name: "Main" });
  await runtime.history.begin(docId, "batch");
  for (const name of ["A", "B", "C", "D", "E"]) await exec("scflow/create_actor", { type: "Plant", name, scope: "Main" });
  for (const [source, destination] of [["A", "D"], ["C", "E"]]) await exec("scflow/create_flow", { source, destination });
  await runtime.history.prepare(docId);
  await runtime.history.commit(docId);
  const actors = await query("scflow.actor");
  const nodes = await query("graph.graph_node");
  const y = (name: string) => Number(nodes.find((n) => refId(n.actor) === actors.find((a) => a.name === name)?.id)!.y);
  expect([y("D"), y("E")]).toEqual([y("A"), y("C")]);
  // Three nodes high: a header, two margins, three nodes and two gaps.
  const [lane] = await query("graph.graph_lane");
  expect(Number(lane!.height)).toBeLessThanOrEqual(460);
});
