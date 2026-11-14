import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addScopeLanes, ensureGraph, placeActors, removeLanes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};
const run = async (mcl: any, locator: string, cmd: unknown) => (await writeRecords(mcl, locator, cmd)).after as any[];

test("removing a lane from the graph cascades to its actors' nodes and edges, keeping the model", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [europe] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "Europe" } } });
  const [asia] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "Asia" } } });
  const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "Lyon" }, type: t.id, scope: europe.id } });
  const [b] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "Shanghai" }, type: t.id, scope: asia.id } });
  const g = await ensureGraph(mcl, locator);
  const [europeLane, asiaLane] = await addScopeLanes(mcl, locator, g, [String(europe.id), String(asia.id)], { x: 0, y: 0 });
  const [na] = await placeActors(mcl, locator, g, [String(a.id)], { x: 0, y: 0 }, europeLane);
  const [nb] = await placeActors(mcl, locator, g, [String(b.id)], { x: 0, y: 300 }, asiaLane);
  await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input: { graph: g, source: na, target: nb } });

  await removeLanes(mcl, locator, [europeLane!]);

  expect((await run(mcl, locator, { kind: "query", schema: "graph.graph_lane" })).map((l) => String(l.id))).toEqual([asiaLane!]);
  expect((await run(mcl, locator, { kind: "query", schema: "graph.graph_node" })).map((n) => String(n.id))).toEqual([nb!]);
  expect((await run(mcl, locator, { kind: "query", schema: "graph.graph_edge" })).length).toBe(0);
  expect((await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).length).toBe(2);
  expect((await run(mcl, locator, { kind: "query", schema: "scflow.actor" })).length).toBe(2);
});
