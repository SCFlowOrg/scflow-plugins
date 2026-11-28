import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { addScopeLanes, ensureGraph, executeModelAction, refId } from "scflow-graph-core";
import { actorLevels } from "../packages/scflow-graph-core/placement";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { writeRecords } from "./helpers/records";
import { createTestDocument, withoutGrid } from "./helpers/runtime";

async function fixture(direction: "left-to-right" | "right-to-left" = "left-to-right") {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await withoutGrid(mcl, locator, await ensureGraph(mcl, locator, "Graph", direction));
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { name: "Plant" });
  await exec("scflow/create_scope", { name: "Main" });
  const actor = (name: string, scope = "Main") => exec("scflow/create_actor", { type: "Plant", name: name, scope });
  const flow = (source: string, destination: string) => exec("scflow/create_flow", { source, destination });
  /** One transaction, as an AI batch: what it creates is placed together. */
  const batch = async (work: () => Promise<void>) => {
    await runtime.history.begin(docId, "batch");
    await work();
    await runtime.history.prepare(docId);
    await runtime.history.commit(docId);
  };
  const chain = (from: number, to: number) => batch(async () => {
    for (let i = from; i < to; i++) {
      await actor(`A${i}`);
      if (i) await flow(`A${i - 1}`, `A${i}`);
    }
  });
  const nodeOf = async (name: string) => {
    const id = (await query("scflow.actor")).find((a) => a.name === name)?.id;
    const node = (await query("graph.graph_node")).find((n) => n.kind === "actor" && refId(n.actor) === id);
    if (!node) throw new Error(`Missing actor ${name}`);
    return node;
  };
  const positions = async () => new Map((await query("graph.graph_node")).map((n) => [String(n.id), [n.x, n.y]]));
  return { runtime, mcl, locator, docId, graph, exec, query, actor, flow, batch, chain, nodeOf, positions };
}

test("palette scope drops start at 480 pixels and arrange multiple lanes horizontally", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { name: "Other" });
  const graph = await ensureGraph(f.mcl, f.locator, "Second", "left-to-right", "second");
  await addScopeLanes(f.mcl, f.locator, graph, (await f.query("scflow.scope")).map((s) => String(s.id)), { x: 100, y: 80 });
  expect((await f.query("graph.graph_lane")).filter((l) => refId(l.graph) === graph).map((l) => [l.x, l.y, l.width])).toEqual([[100, 80, 480], [630, 80, 480]]);
});

for (const direction of ["left-to-right", "right-to-left"] as const) {
  test(`actors of one batch take their levels in ${direction} direction`, async () => {
    const f = await fixture(direction);
    await f.batch(async () => {
      await f.actor("A"); await f.actor("B"); await f.actor("C");
      await f.flow("A", "B"); await f.flow("B", "C");
    });
    const [a, b, c] = [await f.nodeOf("A"), await f.nodeOf("B"), await f.nodeOf("C")];
    expect([a.x, b.x, c.x]).toEqual(direction === "left-to-right" ? [50, 170, 290] : [310, 190, 70]);
    expect([a.y, b.y, c.y]).toEqual([50, 50, 50]);
  });

  test(`nodes placed by a first call stay after a second creation, ${direction}`, async () => {
    const f = await fixture(direction);
    await f.chain(0, 3);
    await f.exec("scflow/create_actor", { type: "Plant", name: "Loose" });
    const first = await f.positions();
    await f.actor("B");
    await f.flow("B", "A0");
    // Enough levels to enlarge the lane, then an actor and a flow created one by one.
    await f.chain(3, 7);
    await f.exec("scflow/create_actor", { type: "Plant", name: "Other loose" });
    await f.flow("A6", "Other loose");
    const after = await f.positions();
    for (const [id, position] of first) expect(after.get(id)).toEqual(position);
    // The new ones are not stacked on the old ones, and follow the flow.
    expect(new Set([...after.values()].map(String)).size).toBe(after.size);
    const [last, next] = [Number((await f.nodeOf("A2")).x), Number((await f.nodeOf("A3")).x)];
    if (direction === "left-to-right") expect(next).toBeGreaterThan(last);
    else expect(next).toBeLessThan(last);
  });
}

test("six actor levels expand a lane and push the next lane with its actor to the right", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { name: "Other" });
  await f.actor("Neighbour", "Other");
  await f.chain(0, 6);
  const lanes = await f.query("graph.graph_lane");
  expect(lanes.map((l) => [l.x, l.width])).toEqual([[0, 820], [870, 480]]);
  const actors = await f.query("scflow.actor");
  const neighbour = actors.find((a) => a.name === "Neighbour");
  const node = (await f.query("graph.graph_node")).find((n) => refId(n.actor) === neighbour?.id);
  expect(node?.x).toBe(920);
});

test("parallel actors expand height and a later flow moves no node", async () => {
  const f = await fixture();
  await f.actor("A"); await f.actor("B"); await f.actor("C"); await f.actor("D");
  const nodes = await f.query("graph.graph_node");
  expect(nodes.map((n) => [n.x, n.y])).toEqual([[50, 50], [50, 170], [50, 290], [50, 410]]);
  expect((await f.query("graph.graph_lane"))[0]?.height).toBe(580);
  const node = nodes[0];
  if (!node) throw new Error("Missing manual node");
  await executeModelAction(f.mcl, f.locator, "graph/place_node", { graph: f.graph, actor: refId(node.actor)!, x: 220, y: 220 });
  const before = await f.positions();
  await f.flow("A", "B");
  expect(await f.positions()).toEqual(before);
  expect(before.get(String(node.id))).toEqual([220, 220]);
});

test("lanes arranged by hand over each other are not pushed apart", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { name: "Other" });
  await f.actor("Neighbour", "Other");
  const [, second] = (await f.query("graph.graph_lane")).sort((a, b) => Number(a.x) - Number(b.x));
  await writeRecords(f.mcl, f.locator, { kind: "update", schema: "graph.graph_lane", filters: { id: second!.id }, input: { x: 300 } } as never);
  const lanes = async () => (await f.query("graph.graph_lane")).map((l) => [l.id, l.x]);
  const before = await lanes();
  await f.actor("A");
  expect(await lanes()).toEqual(before);
});

test("cycles share one level and disconnected actors remain at level zero", () => {
  expect(Object.fromEntries(actorLevels(["A", "B", "C", "D"], [{ source: "A", target: "B" }, { source: "B", target: "A" }, { source: "B", target: "C" }]))).toEqual({ A: 0, B: 0, C: 1, D: 0 });
});

test("lane growth translates a neighbour's held item, and a reload keeps the places", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { name: "Other" });
  await f.actor("Neighbour", "Other");
  await f.exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await f.exec("scflow/create_item", { name: "Part A", type: "Part" });
  await f.exec("scflow/hold_item", { actor: "Neighbour", item: "Part A" });
  const before = (await f.query("graph.graph_node")).find((n) => n.kind === "item_at_actor");
  await f.chain(0, 6);
  const after = (await f.query("graph.graph_node")).find((n) => n.id === before?.id);
  expect(Number(after?.x) - Number(before?.x)).toBe(340);
  expect(after?.y).toBe(before?.y);
  const placed = await f.positions();
  const saved = await f.runtime.saveDocument(f.docId);
  await f.runtime.loadDocument(f.docId, saved);
  expect(await f.positions()).toEqual(placed);
  expect((await f.query("graph.graph_lane")).sort((a, b) => Number(a.x) - Number(b.x)).map((l) => [l.x, l.width])).toEqual([[0, 820], [870, 480]]);
});