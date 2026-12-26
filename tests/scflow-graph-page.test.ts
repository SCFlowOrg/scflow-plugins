/** What a graph draws: lanes of scopes and actors as nodes on the network, and what `describe_graph` says of it. */
import { describe, expect, test } from "bun:test";
import { addCreatedToGraph, describeGraph, ensureGraph, laneTitle, projectLanes, refId, snapshotModel } from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";

type Row = Record<string, unknown>;

async function setup() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Row) => runtime.runModelAction(docId, id, params) as Promise<Row>;
  const before = await snapshotModel(mcl, locator);
  /** What was created since the start is shown in the graphs, as the follow-up of an action does. */
  const show = async (...graphs: string[]) => { for (const graph of graphs) await addCreatedToGraph(mcl, locator, graph, before); };
  return { mcl, locator, exec, show };
}

test("a lane of a scope has no icon", async () => {
  const f = await setup();
  await f.exec("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const graph = await ensureGraph(f.mcl, f.locator);
  await f.exec("scflow/create_scope", { name: "North" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "A", scope: "North" });
  await f.show(graph);
  const lanes = await projectLanes(f.mcl, f.locator, graph, "en");
  expect(lanes.map((lane) => [lane.title, lane.icon])).toEqual([["North", undefined]]);
});

test("describe_graph gives the actor of the graph, the lanes, the nodes and the edges", async () => {
  const f = await setup();
  await f.exec("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await f.exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await f.exec("scflow/create_item", { name: "Part A", type: "Part" });
  const network = await ensureGraph(f.mcl, f.locator);
  const lyon = await f.exec("scflow/create_actor", { type: "Plant", name: "Lyon" });
  await f.exec("scflow/hold_item", { holder: "Lyon", item: "Part A" });
  const inside = await ensureGraph(f.mcl, f.locator, "Lyon", "left-to-right", "graph:2", String(lyon.id));
  await f.show(network, inside);
  const page = await describeGraph(f.mcl, f.locator, inside);
  expect(page.graph.actor).toContain("Lyon");
  expect(page.nodes).toHaveLength(1);
  const whole = await describeGraph(f.mcl, f.locator, network);
  expect(refId(whole.graph.actor)).toBeFalsy();
  expect(whole.lanes).toEqual([]);
});

describe("lane marker", () => {
  test("a lane shows the glyph of its icon before its name", () => {
    expect(laneTitle({ title: "Plant", icon: "factory" })).toBe("\u{1F3ED} Plant");
    expect(laneTitle({ title: "Plant", icon: "unknown" })).toBe("▪ Plant");
  });
  test("a lane of a scope keeps its name", () => {
    expect(laneTitle({ title: "Lyon" })).toBe("Lyon");
  });
});
