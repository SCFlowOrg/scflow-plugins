/**
 * The routing of an edge no user has shaped follows the positions of its nodes
 * and the direction of the graph, decided with the edges between the same two
 * nodes (routing.ts); a shaped edge keeps its record.
 */
import { expect, test } from "bun:test";
import { defaultRoutings, type RoutingEdge, type RoutingNode } from "scflow-graph-core";
import { createEdge, ensureGraph, placeActors, projectEdges, shapeEdge } from "scflow-graph-core";
import { createScflowTestRuntime, ensureDefaultItem } from "./helpers/runtime";

const node = (id: string, x: number, y: number, parentId?: string): RoutingNode => ({ id, x, y, ...(parentId ? { parentId } : {}) });
const edge = (id: string, source: string, target: string, kind = "flow_group"): RoutingEdge => ({ id, source, target, kind });
const routed = (edges: RoutingEdge[], nodes: RoutingNode[], direction: "left-to-right" | "right-to-left" = "left-to-right") =>
  Object.fromEntries(defaultRoutings(edges, nodes, direction));

test("conversions and transformation lines are straight", () => {
  const nodes = [node("a", 0, 0), node("b", 300, 200)];
  expect(routed([edge("c", "a", "b", "conversion"), edge("t", "a", "b", "transformation_line")], nodes)).toEqual({
    c: { routing: "straight", taxiTurn: 0.5 },
    t: { routing: "straight", taxiTurn: 0.5 },
  });
});

test("an edge to the next level is a taxi with its break halfway", () => {
  expect(routed([edge("e", "a", "b")], [node("a", 0, 0), node("b", 200, 150)]).e).toEqual({ routing: "taxi", taxiTurn: 0.5 });
});

test("aligned nodes are joined by a straight edge", () => {
  expect(routed([edge("e", "a", "b")], [node("a", 0, 0), node("b", 200, 10)]).e!.routing).toBe("straight");
});

test("nodes on the same level are joined by a taxi", () => {
  expect(routed([edge("e", "a", "b")], [node("a", 0, 0), node("b", 10, 200)]).e).toEqual({ routing: "taxi", taxiTurn: 0.5 });
});

test("an edge over another level is an L turning at the source", () => {
  const nodes = [node("a", 0, 0), node("m", 200, 0), node("b", 400, 200)];
  expect(routed([edge("e", "a", "b")], nodes).e).toEqual({ routing: "taxi", taxiTurn: 0, taxiDirection: "horizontal" });
  // The content of an end is not another level.
  const inside = [node("a", 0, 0), node("box", 60, 0, "a"), node("b", 200, 200)];
  expect(routed([edge("e", "a", "b")], inside).e).toEqual({ routing: "taxi", taxiTurn: 0.5 });
});

test("an edge against the direction is straight, and so are the edges between the same nodes", () => {
  const nodes = [node("a", 0, 0), node("b", 200, 150)];
  expect(routed([edge("back", "b", "a")], nodes).back!.routing).toBe("straight");
  const pair = routed([edge("forward", "a", "b"), edge("back", "b", "a"), edge("other", "a", "c")], [...nodes, node("c", 200, 400)]);
  expect(pair.forward!.routing).toBe("straight");
  expect(pair.back!.routing).toBe("straight");
  expect(pair.other!.routing).toBe("taxi");
});

test("the direction of the graph decides what goes against it", () => {
  const nodes = [node("a", 0, 0), node("b", 200, 150)];
  expect(routed([edge("e", "a", "b")], nodes, "right-to-left").e!.routing).toBe("straight");
  expect(routed([edge("e", "b", "a")], nodes, "right-to-left").e!.routing).toBe("taxi");
});

test("a projected edge follows its nodes until it is shaped", async () => {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const exec = (id: string, params: Record<string, unknown>) => core.runModelAction("doc", id, params) as Promise<Record<string, unknown>>;
  await exec("scflow/create_actor_type", { name: "Site" });
  const a = await exec("scflow/create_actor", { type: "Site", name: "A" });
  const b = await exec("scflow/create_actor", { type: "Site", name: "B" });
  const graph = await ensureGraph(core.mcl, locator);
  const [na] = await placeActors(core.mcl, locator, graph, [String(a.id)], { x: 0, y: 0 });
  const [nb] = await placeActors(core.mcl, locator, graph, [String(b.id)], { x: 200, y: 160 });
  await ensureDefaultItem(core.mcl, locator);
  await createEdge(core.mcl, locator, graph, na!, nb!);
  const view = async () => (await projectEdges(core.mcl, locator, graph, "en"))[0]!;
  expect(await view()).toMatchObject({ routing: "taxi", taxiTurn: 0.5 });
  expect((await view()).recordId).toBeUndefined();

  // A flow back, of another type so it is its own edge, makes the pair straight; the first edit writes what is drawn.
  const returns = await exec("scflow/create_flow_type", { name: "Return", domain: "physical" });
  await exec("scflow/create_flow", { source: String(b.id), destination: String(a.id), type: returns.id });
  const edges = await projectEdges(core.mcl, locator, graph, "en");
  expect(edges.map((e) => e.routing)).toEqual(["straight", "straight"]);
  const group = edges[0]!;
  expect(group.routing).toBe("straight");
  await shapeEdge(core.mcl, locator, graph, group, { gap: 4 });
  expect(await view()).toMatchObject({ routing: "straight", gap: 4 });
});

// Finance below the chain, at the left of Source; Make lies between them.
const lanes = [
  { x: 0, y: 0, width: 400, height: 600 },
  { x: 400, y: 0, width: 300, height: 600 },
  { x: 700, y: 0, width: 300, height: 600 },
  { x: 100, y: 700, width: 200, height: 200 },
];
const finance = node("finance", 200, 800);
const source = node("source", 800, 100);

test("an edge goes round a lane it would cross, the same way for both directions", () => {
  const out = Object.fromEntries(defaultRoutings(
    [edge("there", "finance", "source"), edge("back", "source", "finance")], [finance, source], "left-to-right", lanes,
  ));
  // Along the level of the finance first, then up inside the lane of the source.
  expect(out.there).toEqual({ routing: "taxi", taxiTurn: 1, taxiDirection: "horizontal" });
  expect(out.back).toEqual({ routing: "taxi", taxiTurn: 0, taxiDirection: "horizontal" });
});

test("an edge that crosses nothing keeps its shape", () => {
  expect(Object.fromEntries(defaultRoutings([edge("e", "a", "b")], [node("a", 0, 0), node("b", 200, 150)], "left-to-right", [])).e)
    .toEqual({ routing: "taxi", taxiTurn: 0.5 });
});
