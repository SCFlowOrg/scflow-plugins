import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { ensureGraph, executeModelAction, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

/** Standard size of a node that holds nothing (120 by 60) and the gap between two nodes, until the graph exports them. */
const NODE = { width: 120, height: 60 };
const GAP = 60;
/** Height of the header of a vertical lane. */
const LANE_HEADER = 36;

type Box = { id: string; x: number; y: number; width: number; height: number };
/** Two boxes closer than the gap, along both axes at once. */
const tooClose = (a: Box, b: Box) => a.x < b.x + b.width + GAP && b.x < a.x + a.width + GAP && a.y < b.y + b.height + GAP && b.y < a.y + a.height + GAP;
const inside = (inner: Box, outer: Box) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Three scopes in a chain, a parent actor with one child in the middle one, five items flowing in and out of it, read as an AI batch. */
async function fixture(direction: "left-to-right" | "right-to-left" = "left-to-right") {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  await ensureGraph(mcl, locator, "Graph", direction);
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_item_type", { name: "Goods", domain: "physical" });
  for (const scope of ["Upstream", "Middle", "Downstream"]) await exec("scflow/create_scope", { name: scope });
  await runtime.history.begin(docId, "batch");
  await exec("scflow/create_actor", { type: "Plant", name: "Supplier", scope: "Upstream" });
  await exec("scflow/create_actor", { type: "Plant", name: "Parent", scope: "Middle" });
  await exec("scflow/create_actor", { type: "Plant", name: "Child", inside: "Parent" });
  await exec("scflow/create_actor", { type: "Plant", name: "Customer", scope: "Downstream" });
  for (const name of ["Raw", "Part", "Kit", "Pack", "Spare"]) await exec("scflow/create_item", { type: "Goods", name });
  for (const item of ["Raw", "Part", "Kit"]) await exec("scflow/create_flow", { source: "Supplier", destination: "Parent", item });
  for (const item of ["Pack", "Spare"]) await exec("scflow/create_flow", { source: "Parent", destination: "Customer", item });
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
  /** The x of the box of each held item, by the name of the item. */
  const itemX = async () => {
    const held = new Map((await query("scflow.item_at_actor")).map((h) => [String(h.id), refId(h.item)]));
    const names = new Map((await query("scflow.item")).map((i) => [String(i.id), String(i.name)]));
    return new Map((await nodes()).filter((n) => n.kind === "item_at_actor").map((n) => [names.get(held.get(refId(n.item_at_actor) ?? "") ?? "") ?? "", Number(n.x)]));
  };
  return { query, nodes, lanes, actorNode, box, itemX };
}

test("a parent actor holding five items and a child shows them side by side, inside its lane", async () => {
  const f = await fixture();
  const items = (await f.nodes()).filter((n) => n.kind === "item_at_actor").map(f.box);
  const child = f.box(await f.actorNode("Child"));
  expect(items.length).toBe(5);
  const content = [...items, child];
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
  await exec("scflow/create_actor", { type: "Plant", name: "Child", inside: "Parent" });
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

test("an existing parent that receives five items shows them clear of its neighbour, inside its lane", async () => {
  const f = await existingParent();
  const [neighbourBefore, childBefore] = [await f.actorNode("Neighbour"), await f.actorNode("Child")];
  for (const item of ["Raw", "Part", "Kit"]) await f.exec("scflow/create_flow", { source: "Supplier", destination: "Parent", item });
  for (const item of ["Pack", "Spare"]) await f.exec("scflow/create_flow", { source: "Parent", destination: "Neighbour", item });
  // Nodes already there stay where they were.
  const [neighbour, child] = [await f.actorNode("Neighbour"), await f.actorNode("Child")];
  expect([neighbour.x, neighbour.y]).toEqual([neighbourBefore.x, neighbourBefore.y]);
  expect([child.x, child.y]).toEqual([childBefore.x, childBefore.y]);
  const items = (await f.query("graph.graph_node")).filter((n) => n.kind === "item_at_actor").map(f.box);
  expect(items.length).toBe(6); // the five items and the one the first flow already carries
  const content = [...items, f.box(child), f.box(neighbour)];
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

for (const direction of ["left-to-right", "right-to-left"] as const) {
  test(`in a parent actor the items that come in are at the entry and the ones that go out at the exit, ${direction}`, async () => {
    const f = await fixture(direction);
    const x = await f.itemX();
    const entering = ["Raw", "Part", "Kit"].map((name) => x.get(name)!), leaving = ["Pack", "Spare"].map((name) => x.get(name)!);
    expect(new Set(entering).size).toBe(1);
    expect(new Set(leaving).size).toBe(1);
    if (direction === "left-to-right") expect(entering[0]!).toBeLessThan(leaving[0]!);
    else expect(entering[0]!).toBeGreaterThan(leaving[0]!);
  });
}
