import { expect, test } from "bun:test";
import { ACTIONS } from "@scfloworg/module-scflow-core";
import { addScopeLanes, ensureGraph, moveNode, refId } from "scflow-graph-core";
import { actorLevels } from "../packages/scflow-graph-core/placement";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { createTestDocument } from "./helpers/runtime";

async function fixture(direction: "left-to-right" | "right-to-left" = "left-to-right") {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const graph = await ensureGraph(mcl, locator, "Graph", direction);
  runtime.registerModelActions(withGraphFollowUp(ACTIONS as never));
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params);
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  await exec("scflow/create_actor_type", { display_name: "Plant" });
  await exec("scflow/create_scope", { display_name: "Main" });
  const actor = (name: string, scope = "Main") => exec("scflow/create_actor", { type: "Plant", display_name: name, scope });
  const flow = (source: string, destination: string) => exec("scflow/create_flow", { source, destination });
  return { runtime, mcl, locator, docId, graph, exec, query, actor, flow };
}

test("palette scope drops start at 480 pixels and arrange multiple lanes horizontally", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { display_name: "Other" });
  const graph = await ensureGraph(f.mcl, f.locator, "Second", "left-to-right", "second");
  await addScopeLanes(f.mcl, f.locator, graph, (await f.query("scflow.scope")).map((s) => String(s.id)), { x: 100, y: 80 });
  expect((await f.query("graph.graph_lane")).filter((l) => refId(l.graph) === graph).map((l) => [l.x, l.y, l.width])).toEqual([[100, 80, 480], [630, 80, 480]]);
});

for (const direction of ["left-to-right", "right-to-left"] as const) {
  test(`incremental AI actions infer levels in ${direction} direction`, async () => {
    const f = await fixture(direction);
    await f.actor("A"); await f.actor("B"); await f.actor("C");
    await f.flow("A", "B"); await f.flow("B", "C");
    const actors = await f.query("scflow.actor");
    const nodes = await f.query("graph.graph_node");
    const at = (name: string) => {
      const actor = actors.find((a) => (a.display_name as Record<string, string>).en === name);
      const node = nodes.find((n) => refId(n.actor) === actor?.id);
      if (!node) throw new Error(`Missing actor ${name}`);
      return node;
    };
    expect([at("A").x, at("B").x, at("C").x]).toEqual(direction === "left-to-right" ? [50, 170, 290] : [310, 190, 70]);
    expect([at("A").y, at("B").y, at("C").y]).toEqual([50, 50, 50]);
  });
}

test("six actor levels expand a lane and push the next lane with its actor to the right", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { display_name: "Other" });
  await f.actor("Neighbour", "Other");
  for (let i = 0; i < 6; i++) {
    await f.actor(`A${i}`);
    if (i) await f.flow(`A${i - 1}`, `A${i}`);
  }
  const lanes = await f.query("graph.graph_lane");
  expect(lanes.map((l) => [l.x, l.width])).toEqual([[0, 820], [870, 480]]);
  const actors = await f.query("scflow.actor");
  const neighbour = actors.find((a) => (a.display_name as Record<string, string>).en === "Neighbour");
  const node = (await f.query("graph.graph_node")).find((n) => refId(n.actor) === neighbour?.id);
  expect(node?.x).toBe(920);
});

test("parallel actors expand height and a manual move opts out of later topology placement", async () => {
  const f = await fixture();
  await f.actor("A"); await f.actor("B"); await f.actor("C"); await f.actor("D");
  const nodes = await f.query("graph.graph_node");
  expect(nodes.map((n) => [n.x, n.y])).toEqual([[50, 50], [50, 170], [50, 290], [50, 410]]);
  expect((await f.query("graph.graph_lane"))[0]?.height).toBe(580);
  const node = nodes[0];
  if (!node) throw new Error("Missing manual node");
  await moveNode(f.mcl, f.locator, String(node.id), { x: 220, y: 220 });
  await f.flow("A", "B");
  expect((await f.query("graph.graph_node")).find((n) => n.id === node.id)).toMatchObject({ x: 220, y: 220, auto_position: false });
});

test("cycles share one level and disconnected actors remain at level zero", () => {
  expect(Object.fromEntries(actorLevels(["A", "B", "C", "D"], [{ source: "A", target: "B" }, { source: "B", target: "A" }, { source: "B", target: "C" }]))).toEqual({ A: 0, B: 0, C: 1, D: 0 });
});

test("lane growth translates a neighbour's held item and persists automatic placement on reload", async () => {
  const f = await fixture();
  await f.exec("scflow/create_scope", { display_name: "Other" });
  await f.actor("Neighbour", "Other");
  await f.exec("scflow/create_item_type", { display_name: "Part", domain: "physical" });
  await f.exec("scflow/create_item", { display_name: "Part A", type: "Part" });
  await f.exec("scflow/hold_item", { actor: "Neighbour", item: "Part A" });
  const before = (await f.query("graph.graph_node")).find((n) => n.kind === "item_at_actor");
  for (let i = 0; i < 6; i++) {
    await f.actor(`A${i}`);
    if (i) await f.flow(`A${i - 1}`, `A${i}`);
  }
  const after = (await f.query("graph.graph_node")).find((n) => n.id === before?.id);
  expect(Number(after?.x) - Number(before?.x)).toBe(340);
  expect(after?.y).toBe(before?.y);
  const saved = await f.runtime.saveDocument(f.docId);
  await f.runtime.loadDocument(f.docId, saved);
  expect((await f.query("graph.graph_node")).filter((n) => n.kind === "actor").every((n) => n.auto_position === true)).toBe(true);
  expect((await f.query("graph.graph_lane")).map((l) => [l.x, l.width])).toEqual([[0, 820], [870, 480]]);
});