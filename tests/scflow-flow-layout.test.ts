import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, graphDirection, toggleGraphDirection, placeActors, layoutDepth, shapeEdge, projectEdges, projectNodes, addScopeLanes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

test("graph direction toggles left-to-right/right-to-left independently for each graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const graph = await ensureGraph(mcl, locator);
  const result = await writeRecords(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { name: { en: "Other" }, orientation: "horizontal" } } as never);
  const other = (result.after as Record<string, unknown>[])[0];
  if (!other) throw new Error("Missing second graph");
  expect(await graphDirection(mcl, locator, graph)).toBe("left-to-right");
  expect(await toggleGraphDirection(mcl, locator, graph)).toBe("right-to-left");
  expect(await graphDirection(mcl, locator, graph)).toBe("right-to-left");
  expect(await graphDirection(mcl, locator, String(other.id))).toBe("left-to-right");
  expect(await toggleGraphDirection(mcl, locator, graph)).toBe("left-to-right");
});

test("the layout depth comes from the edge correction, then the domain, then the flow type direction", () => {
  expect(layoutDepth({})).toBe(1);
  expect(layoutDepth({ direction: "forward" })).toBe(1);
  expect(layoutDepth({ direction: "reverse" })).toBe(-1);
  expect(layoutDepth({ direction: "same-level" })).toBe(0);
  expect(layoutDepth({ domain: "information", mainDomain: "physical", direction: "reverse" })).toBe(0);
  expect(layoutDepth({ domain: "physical", mainDomain: "physical", direction: "reverse" })).toBe(-1);
  expect(layoutDepth({ domain: "", mainDomain: "physical" })).toBe(1);
  const off = { domain: "information", mainDomain: "physical" } as const;
  expect(layoutDepth({ ...off, correction: "normal" })).toBe(0);
  expect(layoutDepth({ ...off, correction: "same-level" })).toBe(0);
  expect(layoutDepth({ ...off, correction: "against" })).toBe(-1);
  expect(layoutDepth({ ...off, correction: "longer", levels: 2 })).toBe(3);
});

test("the depth of an edge follows its correction in its graph and the main domain of that graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (command: unknown) => (await writeRecords(mcl, locator, command)).after as Record<string, unknown>[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical", "information"] } });
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [{ name: "A", type: type!.id }, { name: "B", type: type!.id }] });
  const [orders] = await run({ kind: "create", schema: "scflow.flow_type", input: { name: { en: "Order" }, domain: "information", direction: "reverse" } });
  await run({ kind: "create", schema: "scflow.flow", input: { source: actors[1]!.id, destination: actors[0]!.id, type: orders!.id } });
  const graph = await ensureGraph(mcl, locator);
  const [other] = await run({ kind: "create", schema: "graph.flow_graph", input: { name: { en: "Other" } } });
  for (const id of [graph, String(other!.id)]) await placeActors(mcl, locator, id, actors.map((a) => String(a.id)), { x: 0, y: 0 });
  const here = async () => (await projectEdges(mcl, locator, graph, "en"))[0]!;
  const there = async () => (await projectEdges(mcl, locator, String(other!.id), "en"))[0]!;
  expect((await here()).depth).toBe(-1);
  await run({ kind: "update", schema: "graph.flow_graph", filters: { id: graph }, input: { main_domain: "physical" } });
  expect((await here()).depth).toBe(0);
  expect((await there()).depth).toBe(-1);
  await shapeEdge(mcl, locator, graph, await here(), { layout_correction: "longer", layout_levels: 2, routing: "straight" });
  expect(await here()).toMatchObject({ depth: 3, routing: "straight" });
  // The correction and the routing are per graph.
  expect(await there()).toMatchObject({ depth: -1, routing: "straight" });
});

test("projected actor nodes expose lane membership to the integrated layout", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (command: unknown) => (await writeRecords(mcl, locator, command)).after as Record<string, unknown>[];
  const [scope] = await run({ kind: "create", schema: "scflow.scope", input: { name: { en: "Region" } } });
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  if (!scope || !type) throw new Error("Missing scope/type");
  const [actor] = await run({ kind: "create", schema: "scflow.actor", input: { name: "A", type: type.id, scope: scope.id } });
  if (!actor) throw new Error("Missing actor");
  const graph = await ensureGraph(mcl, locator);
  const [lane] = await addScopeLanes(mcl, locator, graph, [String(scope.id)], { x: 0, y: 0 });
  await placeActors(mcl, locator, graph, [String(actor.id)], { x: 0, y: 0 });
  expect((await projectNodes(mcl, locator, graph, "en"))[0]?.laneId).toBe(lane);
});