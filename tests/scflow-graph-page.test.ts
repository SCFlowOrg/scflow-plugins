/**
 * A graph draws the page of its scope: lanes of scopes and lanes of actors, the held items of the owner of an
 * interior, and the worked example of a plant with two lines.
 */
import { describe, expect, test } from "bun:test";
import { addCreatedToGraph, describeGraph, ensureGraph, executeModelAction, laneTitle, projectEdges, projectLanes, projectNodes, refId, snapshotModel } from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";

type Row = Record<string, unknown>;

async function setup() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Row) => runtime.runModelAction(docId, id, params) as Promise<Row>;
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
  const before = await snapshotModel(mcl, locator);
  /** What was created since the start is shown in the graphs, as the follow-up of an action does. */
  const show = async (...graphs: string[]) => { for (const graph of graphs) await addCreatedToGraph(mcl, locator, graph, before); };
  return { mcl, locator, exec, query, show };
}

/** A plant `Lyon` with the lines `Line 1` and `Line 2` in its interior, and two suppliers that deliver `Part A` to it. */
async function lyon() {
  const f = await setup();
  const { exec } = f;
  await exec("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await exec("graph/style_actor_type", { type: "Plant", color: "#2563eb", icon: "factory" });
  await exec("scflow/create_actor_type", { name: "Supplier", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await exec("scflow/create_item", { name: "Part A", type: "Part" });
  const pageOf = async (name: string, scope?: string) => ensureGraph(f.mcl, f.locator, name, "left-to-right", `graph:${name}`, scope);
  const global = await pageOf("Global");
  await exec("scflow/create_actor", { type: "Plant", name: "Lyon" });
  const interior = await exec("scflow/create_scope", { name: "Lyon interior", owner_actor: "Lyon" });
  const inside = await pageOf("Lyon", String(interior.id));
  await exec("scflow/create_actor", { type: "Supplier", name: "Supplier 1" });
  await exec("scflow/create_actor", { type: "Supplier", name: "Supplier 2" });
  await exec("scflow/create_actor", { type: "Plant", name: "Line 1", scope: interior.id });
  await exec("scflow/create_actor", { type: "Plant", name: "Line 2", scope: interior.id });
  for (const [supplier, line] of [["Supplier 1", "Line 1"], ["Supplier 2", "Line 2"]]) {
    await exec("scflow/create_flow", { source: supplier, destination: "Lyon", item: "Part A", destination_name: `for ${line}` });
    await exec("scflow/create_flow", { source: "Lyon", destination: line, item: "Part A", source_name: `for ${line}` });
  }
  await f.show(global, inside);
  return { ...f, global, inside, interior: String(interior.id) };
}

test("a page of the global scope draws the plant as a lane of an actor, with the look of its type", async () => {
  const f = await lyon();
  const lanes = await projectLanes(f.mcl, f.locator, f.global, "en");
  expect(lanes.map((lane) => [lane.title, lane.kind])).toEqual([["Lyon", "actor"]]);
  expect(lanes[0]).toMatchObject({ icon: "factory", color: "#2563eb" });
  expect(lanes[0]!.tint).toMatch(/^#[0-9a-f]{6}$/);
  expect(lanes[0]!.tint).not.toBe(lanes[0]!.color);
  // The plant has no node of its own: its lane holds its lines, and what it holds itself is not drawn above it.
  const nodes = await projectNodes(f.mcl, f.locator, f.global, "en");
  expect(nodes.map((node) => node.label).sort()).toEqual(["Line 1", "Line 2", "Supplier 1", "Supplier 2"]);
  expect(await projectEdges(f.mcl, f.locator, f.global, "en", nodes)).toHaveLength(0);
});

test("an actor type without an icon gives its lane a default icon", async () => {
  const f = await setup();
  await f.exec("scflow/create_actor_type", { name: "Plain", domains: ["physical"] });
  const graph = await ensureGraph(f.mcl, f.locator);
  await f.exec("scflow/create_actor", { type: "Plain", name: "Alone" });
  await f.exec("scflow/create_scope", { name: "Alone interior", owner_actor: "Alone" });
  await f.exec("scflow/create_actor", { type: "Plain", name: "Inner", scope: "Alone interior" });
  await f.exec("scflow/create_actor", { type: "Plain", name: "Other" });
  await f.show(graph);
  const lanes = await projectLanes(f.mcl, f.locator, graph, "en");
  expect(lanes[0]!.icon).toBeTruthy();
});

test("a lane of a scope has no icon, and a closed scope below it is not drawn", async () => {
  const f = await setup();
  await f.exec("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const graph = await ensureGraph(f.mcl, f.locator);
  await f.exec("scflow/create_scope", { name: "North" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "A", scope: "North" });
  await f.show(graph);
  const lanes = await projectLanes(f.mcl, f.locator, graph, "en");
  expect(lanes.map((lane) => [lane.title, lane.kind, lane.icon])).toEqual([["North", "scope", undefined]]);
});

test("the page of the interior draws the lines, and the held items of the plant as free nodes by their levels", async () => {
  const f = await lyon();
  const nodes = await projectNodes(f.mcl, f.locator, f.inside, "en");
  const byLabel = (label: string) => nodes.find((node) => node.label === label)!;
  expect(nodes.filter((node) => node.kind === "actor").map((node) => node.label).sort()).toEqual(["Line 1", "Line 2"]);
  const held = nodes.filter((node) => node.kind === "item_at_actor");
  expect(held.map((node) => node.label).sort()).toEqual(["Part A (for Line 1)", "Part A (for Line 2)"]);
  expect(held.every((node) => !node.parentId)).toBe(true);
  // A source is in the first column: before the lines it feeds.
  for (const line of ["Line 1", "Line 2"]) expect(byLabel(`Part A (for ${line})`).x).toBeLessThan(byLabel(line).x);
  const edges = await projectEdges(f.mcl, f.locator, f.inside, "en", nodes);
  expect(edges.map((edge) => [edge.source, edge.target]).sort()).toEqual([
    [byLabel("Part A (for Line 1)").id, byLabel("Line 1").id], [byLabel("Part A (for Line 2)").id, byLabel("Line 2").id],
  ].sort());
  expect((await projectLanes(f.mcl, f.locator, f.inside, "en"))).toHaveLength(0);
});

test("a held item of the plant goes in a lane when its neighbours are all in it, and not otherwise", async () => {
  const f = await lyon();
  // Two lanes of scopes in the interior, one per line.
  await f.exec("scflow/create_scope", { name: "East", parent_scope: f.interior });
  await f.exec("scflow/create_actor_type", { name: "Cell", domains: ["physical"] });
  await f.exec("scflow/create_actor", { type: "Cell", name: "Cell E", scope: "East" });
  await f.exec("scflow/create_flow", { source: "Lyon", destination: "Cell E", item: "Part A", source_name: "for Cell E" });
  await f.show(f.inside);
  const lanes = await projectLanes(f.mcl, f.locator, f.inside, "en");
  expect(lanes.map((lane) => [lane.title, lane.kind])).toEqual([["East", "scope"]]);
  const nodes = await projectNodes(f.mcl, f.locator, f.inside, "en");
  const heldFor = (label: string) => nodes.find((node) => node.label === label)!;
  expect(heldFor("Part A (for Cell E)").laneId).toBe(lanes[0]!.id);
  expect(heldFor("Part A (for Line 1)").laneId).toBeUndefined();
});

test("describe_graph gives the scope, the owner, the kind of the lanes, the lane of the nodes and the edges", async () => {
  const f = await lyon();
  const page = await describeGraph(f.mcl, f.locator, f.inside);
  expect(page.graph).toMatchObject({ scope: expect.any(String), owner: expect.stringContaining("Lyon") });
  expect(page.nodes).toHaveLength(4);
  expect(page.edges).toHaveLength(2);
  const global = await describeGraph(f.mcl, f.locator, f.global);
  expect(global.lanes.map((lane) => (lane as Row).kind)).toEqual(["actor"]);
  expect(global.graph.owner).toBeUndefined();
});

test("the worked example, with one unnamed held item of the plant, is drawn on the page of the interior only", async () => {
  const f = await setup();
  await f.exec("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await f.exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  await f.exec("scflow/create_item", { name: "Part A", type: "Part" });
  const global = await ensureGraph(f.mcl, f.locator);
  await f.exec("scflow/create_actor", { type: "Plant", name: "Supplier" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "Lyon" });
  const interior = await f.exec("scflow/create_scope", { name: "Lyon interior", owner_actor: "Lyon" });
  await f.exec("scflow/create_actor", { type: "Plant", name: "Line 1", scope: interior.id });
  const inside = await ensureGraph(f.mcl, f.locator, "Lyon", "left-to-right", "graph:2", String(interior.id));
  await f.exec("scflow/create_flow", { source: "Supplier", destination: "Lyon", item: "Part A" });
  await f.exec("scflow/create_flow", { source: "Lyon", destination: "Line 1", item: "Part A" });
  await f.show(global, inside);
  expect((await projectNodes(f.mcl, f.locator, global, "en")).map((node) => node.label)).toEqual(["Supplier", "Line 1"]);
  const below = await projectNodes(f.mcl, f.locator, inside, "en");
  expect(below.map((node) => node.label).sort()).toEqual(["Line 1", "Part A"]);
  expect(refId(below.find((node) => node.kind === "item_at_actor")?.ownerActorId)).toBeTruthy();
});

test("arranging the page of the interior keeps the held items of the plant before the lines they feed", async () => {
  const f = await lyon();
  await executeModelAction(f.mcl, f.locator, "graph/arrange", { graph: f.inside });
  const nodes = await projectNodes(f.mcl, f.locator, f.inside, "en");
  const byLabel = (label: string) => nodes.find((node) => node.label === label)!;
  for (const line of ["Line 1", "Line 2"]) expect(byLabel(`Part A (for ${line})`).x).toBeLessThan(byLabel(line).x);
});

describe("lane marker", () => {
  test("a lane of an actor shows the glyph of its icon before its name", () => {
    expect(laneTitle({ title: "Plant", icon: "factory" })).toBe("\u{1F3ED} Plant");
    expect(laneTitle({ title: "Plant", icon: "unknown" })).toBe("▪ Plant");
  });
  test("a lane of a scope keeps its name", () => {
    expect(laneTitle({ title: "Lyon" })).toBe("Lyon");
  });
});
