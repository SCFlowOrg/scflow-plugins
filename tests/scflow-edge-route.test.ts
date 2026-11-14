import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, createEdge, projectEdges, setEdgeTaxiTurn, setEdgeCurveDistance } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };

test("dragging the taxi bend saves the turn on the graph edge, clamped to 0..1", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as any[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [{ display_name: { en: "A" }, type: type.id }, { display_name: { en: "B" }, type: type.id }] });
  const graph = await ensureGraph(mcl, locator);
  const [a, b] = await placeActors(mcl, locator, graph, actors.map((x) => String(x.id)), { x: 0, y: 0 });
  await createEdge(mcl, locator, graph, a!, b!);
  const [edge] = await projectEdges(mcl, locator, graph, "en");
  await setEdgeTaxiTurn(mcl, locator, edge!.id, 0.3);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]!.taxiTurn).toBe(0.3);
  await setEdgeTaxiTurn(mcl, locator, edge!.id, 1.7);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]!.taxiTurn).toBe(1);
});

test("a curved edge keeps its routing and the bend dragged on the canvas", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as any[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [{ display_name: { en: "A" }, type: type.id }, { display_name: { en: "B" }, type: type.id }] });
  const graph = await ensureGraph(mcl, locator);
  const [a, b] = await placeActors(mcl, locator, graph, actors.map((x) => String(x.id)), { x: 0, y: 0 });
  await createEdge(mcl, locator, graph, a!, b!);
  const [edge] = await projectEdges(mcl, locator, graph, "en");
  await run({ kind: "update", schema: "graph.graph_edge", filters: { id: edge!.id }, input: { routing: "curved" } });
  await setEdgeCurveDistance(mcl, locator, edge!.id, -65);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ routing: "curved", curveDistance: -65 });
});
