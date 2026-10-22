import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, addCreatedToGraph, ensureGraph, placeActors, snapshotModel } from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};
const run = async (mcl: any, locator: string, cmd: unknown) => (await mcl.runCommand(locator, cmd as never)).after as any[];

test("actors and flows created by a script are added to the graph, once", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [t] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [old] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "Old" }, type: t.id } });
  const g = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, g, [String(old.id)], { x: 100, y: 50 });
  const before = await snapshotModel(mcl, locator);
  const [a] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "A" }, type: t.id } });
  await run(mcl, locator, { kind: "create", schema: "flow", input: { domain: "physical", source: old.id, destination: a.id } });
  const added = await addCreatedToGraph(mcl, locator, g, before);
  expect(added.nodes.length).toBe(1);
  expect(added.edges.length).toBe(1);
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: g } });
  expect(nodes.find((n) => n.actor === a.id || n.actor?.id === a.id).x).toBeGreaterThan(100);
  expect(await addCreatedToGraph(mcl, locator, g, before)).toEqual({ nodes: [], edges: [] });
});
