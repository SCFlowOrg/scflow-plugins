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

test("created actors go into their scope lane, in one vertical column", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [s] = await run(mcl, locator, { kind: "create", schema: "scope", input: { display_name: { en: "EU" } } });
  const [t] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const g = await ensureGraph(mcl, locator);
  const [lane] = await run(mcl, locator, { kind: "create", schema: "graph_lane", input: { graph: g, scope: s.id, x: 0, y: 300, width: 200, height: 100 } });
  const before = await snapshotModel(mcl, locator);
  const created = await run(mcl, locator, { kind: "create", schema: "actor", input: [
    { display_name: { en: "A" }, type: t.id, scope: s.id },
    { display_name: { en: "B" }, type: t.id, scope: s.id },
    { display_name: { en: "C" }, type: t.id },
  ] });
  await addCreatedToGraph(mcl, locator, g, before);
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: g } });
  const at = (id: string) => nodes.find((n) => (n.actor?.id ?? n.actor) === id);
  const [a, b, c] = created.map((x) => at(x.id));
  expect(new Set([a.x, b.x, c.x]).size).toBe(1);
  expect(a.lane?.id ?? a.lane).toBe(lane.id);
  expect(b.lane?.id ?? b.lane).toBe(lane.id);
  expect(a.y).toBeGreaterThanOrEqual(300);
  expect(b.y).toBeGreaterThan(a.y);
  expect(c.lane ?? null).toBeNull();
  const [grown] = await run(mcl, locator, { kind: "query", schema: "graph_lane", filters: { id: lane.id } });
  expect(grown.height).toBeGreaterThanOrEqual(b.y - 300 + 50);
});

test("script-created actors without scope get their type's default scope, then join its lane", async () => {
  const { applyDefaultScopes } = await import("scflow-graph-core");
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [s] = await run(mcl, locator, { kind: "create", schema: "scope", input: { display_name: { en: "EU" } } });
  const [t] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"], default_scope: s.id } });
  const g = await ensureGraph(mcl, locator);
  const [lane] = await run(mcl, locator, { kind: "create", schema: "graph_lane", input: { graph: g, scope: s.id, x: 0, y: 0, width: 300, height: 200 } });
  const before = await snapshotModel(mcl, locator);
  const [a] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "A" }, type: t.id } });
  expect(await applyDefaultScopes(mcl, locator, before)).toEqual([String(a.id)]);
  await addCreatedToGraph(mcl, locator, g, before);
  const [actor] = await run(mcl, locator, { kind: "query", schema: "actor", filters: { id: a.id } });
  expect(actor.scope?.id ?? actor.scope).toBe(s.id);
  const [node] = await run(mcl, locator, { kind: "query", schema: "graph_node", filters: { graph: g } });
  expect(node.lane?.id ?? node.lane).toBe(lane.id);
});
