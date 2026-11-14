import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, graphDirection, toggleGraphDirection, placeActors, createEdge, projectEdges, projectNodes, addScopeLanes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

test("graph direction toggles left-to-right/right-to-left independently for each graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const graph = await ensureGraph(mcl, locator);
  const result = await writeRecords(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { display_name: { en: "Other" }, orientation: "horizontal" } } as never);
  const other = (result.after as Record<string, unknown>[])[0];
  if (!other) throw new Error("Missing second graph");
  expect(await graphDirection(mcl, locator, graph)).toBe("left-to-right");
  expect(await toggleGraphDirection(mcl, locator, graph)).toBe("right-to-left");
  expect(await graphDirection(mcl, locator, graph)).toBe("right-to-left");
  expect(await graphDirection(mcl, locator, String(other.id))).toBe("left-to-right");
  expect(await toggleGraphDirection(mcl, locator, graph)).toBe("left-to-right");
});

test("flow depth defaults to 1 and projects zero, long and reversed depths in every graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (command: unknown) => (await writeRecords(mcl, locator, command)).after as Record<string, unknown>[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  if (!type) throw new Error("Missing type");
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [
    { display_name: { en: "A" }, type: type.id }, { display_name: { en: "B" }, type: type.id },
  ] });
  const graph = await ensureGraph(mcl, locator);
  const [source, target] = await placeActors(mcl, locator, graph, actors.map((a) => String(a.id)), { x: 0, y: 0 });
  if (!source || !target) throw new Error("Missing nodes");
  await createEdge(mcl, locator, graph, source, target);
  const [edge] = await projectEdges(mcl, locator, graph, "en");
  if (!edge?.flowId) throw new Error("Missing flow");
  expect(edge.depth).toBe(1);
  const [other] = await run({ kind: "create", schema: "graph.flow_graph", input: { display_name: { en: "Other" } } });
  if (!other) throw new Error("Missing graph");
  const [otherSource, otherTarget] = await placeActors(mcl, locator, String(other.id), actors.map((a) => String(a.id)), { x: 0, y: 0 });
  if (!otherSource || !otherTarget) throw new Error("Missing second graph nodes");
  await run({ kind: "create", schema: "graph.graph_edge", input: { graph: other.id, source: otherSource, target: otherTarget, flow: edge.flowId } });
  expect(edge.routing).toBe("taxi");
  for (const depth of [0, 3, -2]) {
    await run({ kind: "update", schema: "graph.graph_edge", filters: { id: edge.id }, input: { layout_depth: depth, routing: "straight" } });
    const [here] = await projectEdges(mcl, locator, graph, "en");
    expect(here?.depth).toBe(depth);
    expect(here?.routing).toBe("straight");
    // Depth and routing are per graph: the other graph's edge keeps its defaults.
    const [there] = await projectEdges(mcl, locator, String(other.id), "en");
    expect(there?.depth).toBe(1);
    expect(there?.routing).toBe("taxi");
  }
});

test("projected actor nodes expose lane membership to the integrated layout", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (command: unknown) => (await writeRecords(mcl, locator, command)).after as Record<string, unknown>[];
  const [scope] = await run({ kind: "create", schema: "scflow.scope", input: { display_name: { en: "Region" } } });
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  if (!scope || !type) throw new Error("Missing scope/type");
  const [actor] = await run({ kind: "create", schema: "scflow.actor", input: { display_name: { en: "A" }, type: type.id, scope: scope.id } });
  if (!actor) throw new Error("Missing actor");
  const graph = await ensureGraph(mcl, locator);
  const [lane] = await addScopeLanes(mcl, locator, graph, [String(scope.id)], { x: 0, y: 0 });
  await placeActors(mcl, locator, graph, [String(actor.id)], { x: 0, y: 0 });
  expect((await projectNodes(mcl, locator, graph, "en"))[0]?.laneId).toBe(lane);
});