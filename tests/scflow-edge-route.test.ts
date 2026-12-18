import { expect, test } from "bun:test";
import { createTestDocument, ensureDefaultItem } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, createEdge, projectEdges, shapeEdge } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as any[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [{ name: "A", type: type.id }, { name: "B", type: type.id }] });
  const graph = await ensureGraph(mcl, locator);
  const [a, b] = await placeActors(mcl, locator, graph, actors.map((x) => String(x.id)), { x: 0, y: 0 });
  await ensureDefaultItem(mcl, locator);
  await createEdge(mcl, locator, graph, a!, b!);
  const view = async () => (await projectEdges(mcl, locator, graph, "en"))[0]!;
  return { mcl, locator, graph, view };
}

test("dragging the taxi bend saves the turn on the graph edge, clamped to 0..1", async () => {
  const { mcl, locator, graph, view } = await setup();
  await shapeEdge(mcl, locator, graph, await view(), { taxi_turn: 0.3 });
  expect((await view()).taxiTurn).toBe(0.3);
  await shapeEdge(mcl, locator, graph, await view(), { taxi_turn: 1.7 });
  expect((await view()).taxiTurn).toBe(1);
});

test("a curved edge keeps its routing and the bend dragged on the canvas", async () => {
  const { mcl, locator, graph, view } = await setup();
  await shapeEdge(mcl, locator, graph, await view(), { routing: "curved" });
  await shapeEdge(mcl, locator, graph, await view(), { curve_distance: -65 });
  expect(await view()).toMatchObject({ routing: "curved", curveDistance: -65 });
});
