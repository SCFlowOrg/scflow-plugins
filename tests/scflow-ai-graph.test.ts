import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addCreatedToGraph, ensureGraph, placeActors, projectNodes, refId, snapshotModel } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};
const run = async (mcl: any, locator: string, cmd: unknown) => (await writeRecords(mcl, locator, cmd)).after as any[];

async function heldItemFixture() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const graph = await ensureGraph(mcl, locator);
  const [type] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [actor] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "Plant A" }, type: type.id } });
  const [itemType] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const [item] = await run(mcl, locator, { kind: "create", schema: "scflow.item", input: { display_name: { en: "Part A" }, type: itemType.id } });
  return { mcl, locator, graph, actor, item };
}

test("script-created held items appear inside their displayed actor once", async () => {
  const { mcl, locator, graph, actor, item } = await heldItemFixture();
  const [actorNode] = await placeActors(mcl, locator, graph, [String(actor.id)], { x: 200, y: 100 });
  const before = await snapshotModel(mcl, locator);
  const [held] = await run(mcl, locator, { kind: "create", schema: "scflow.item_at_actor", input: { actor: actor.id, item: item.id } });
  const added = await addCreatedToGraph(mcl, locator, graph, before);
  expect(added.nodes).toHaveLength(1);
  const views = await projectNodes(mcl, locator, graph, "en");
  expect(views.find((n) => n.itemAtActorId === String(held.id))).toMatchObject({ parentId: actorNode, ownerActorId: String(actor.id), itemId: String(item.id) });
  expect(await addCreatedToGraph(mcl, locator, graph, before)).toEqual({ nodes: [], edges: [] });
});

test("held items do not add absent actors or floating graph nodes", async () => {
  const { mcl, locator, graph, actor, item } = await heldItemFixture();
  const before = await snapshotModel(mcl, locator);
  await run(mcl, locator, { kind: "create", schema: "scflow.item_at_actor", input: { actor: actor.id, item: item.id } });
  expect(await addCreatedToGraph(mcl, locator, graph, before)).toEqual({ nodes: [], edges: [] });
  expect(await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph } })).toHaveLength(0);
});

test("AI scopes appear horizontally after existing scopes without overlap or duplicates", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const graph = await ensureGraph(mcl, locator);
  const [oldScope] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "Existing" } } });
  const [oldLane] = await run(mcl, locator, { kind: "create", schema: "graph.graph_lane", input: { graph, scope: oldScope.id, x: -100, y: 400, width: 800, height: 350 } });
  const [type] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const before = await snapshotModel(mcl, locator);
  const scopes = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: [{ display_name: { en: "New A" } }, { display_name: { en: "New B" } }] });
  await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: Array.from({ length: 4 }, (_, i) => ({ display_name: { en: `Plant ${i}` }, type: type.id, scope: scopes[0].id })) });
  await addCreatedToGraph(mcl, locator, graph, before);
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph } });
  expect(lanes).toHaveLength(3);
  const first = lanes.find((lane) => refId(lane.scope) === scopes[0].id);
  const second = lanes.find((lane) => refId(lane.scope) === scopes[1].id);
  expect(first.x).toBeGreaterThan(oldLane.x + oldLane.width);
  expect(second.x).toBeGreaterThan(first.x + first.width);
  expect([first.y, second.y]).toEqual([400, 400]);
  expect([first.width, second.width]).toEqual([480, 480]);
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph } });
  expect(nodes).toHaveLength(4);
  for (const node of nodes) {
    expect(refId(node.lane)).toBe(first.id);
    expect(node.y + 50).toBeLessThanOrEqual(first.y + first.height);
  }
  await addCreatedToGraph(mcl, locator, graph, before);
  expect(await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph } })).toHaveLength(3);
  expect(lanes.find((lane) => lane.id === oldLane.id)).toMatchObject({ x: -100, y: 400, height: 350 });
});

test("AI follow-up does not place pre-existing scopes that were never in the graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const graph = await ensureGraph(mcl, locator);
  await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "Palette only" } } });
  const before = await snapshotModel(mcl, locator);
  await addCreatedToGraph(mcl, locator, graph, before);
  expect(await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph } })).toHaveLength(0);
});

test("actors and flows created by a script are added to the graph, once", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [old] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "Old" }, type: t.id } });
  const g = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, g, [String(old.id)], { x: 100, y: 50 });
  const before = await snapshotModel(mcl, locator);
  const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "A" }, type: t.id } });
  await run(mcl, locator, { kind: "create", schema: "scflow.flow", input: { source: old.id, destination: a.id } });
  const added = await addCreatedToGraph(mcl, locator, g, before);
  expect(added.nodes.length).toBe(1);
  expect(added.edges.length).toBe(1);
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: g } });
  expect(nodes.find((n) => n.actor === a.id || n.actor?.id === a.id).x).toBeGreaterThan(100);
  expect(await addCreatedToGraph(mcl, locator, g, before)).toEqual({ nodes: [], edges: [] });
});

test("created actors go into their scope lane, in one vertical column", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [s] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "EU" } } });
  const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const g = await ensureGraph(mcl, locator);
  const [lane] = await run(mcl, locator, { kind: "create", schema: "graph.graph_lane", input: { graph: g, scope: s.id, x: 0, y: 300, width: 200, height: 100 } });
  const before = await snapshotModel(mcl, locator);
  const created = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: [
    { display_name: { en: "A" }, type: t.id, scope: s.id },
    { display_name: { en: "B" }, type: t.id, scope: s.id },
    { display_name: { en: "C" }, type: t.id },
  ] });
  await addCreatedToGraph(mcl, locator, g, before);
  const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: g } });
  const at = (id: string) => nodes.find((n) => (n.actor?.id ?? n.actor) === id);
  const [a, b, c] = created.map((x) => at(x.id));
  expect(a.x).toBe(b.x);
  expect(a.lane?.id ?? a.lane).toBe(lane.id);
  expect(b.lane?.id ?? b.lane).toBe(lane.id);
  expect(a.y).toBeGreaterThanOrEqual(300);
  expect(b.y).toBeGreaterThan(a.y);
  expect(c.lane ?? null).toBeNull();
  const [grown] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: lane.id } });
  expect(grown.height).toBeGreaterThanOrEqual(b.y - 300 + 50);
});

test("script-created actors without scope get their type's default scope, then join its lane", async () => {
  const { applyDefaultScopes } = await import("scflow-graph-core");
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [s] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { display_name: { en: "EU" } } });
  const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"], default_scope: s.id } });
  const g = await ensureGraph(mcl, locator);
  const [lane] = await run(mcl, locator, { kind: "create", schema: "graph.graph_lane", input: { graph: g, scope: s.id, x: 0, y: 0, width: 300, height: 200 } });
  const before = await snapshotModel(mcl, locator);
  const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "A" }, type: t.id } });
  // The default of actor.scope now comes from the type, when the instance is created.
  expect(await applyDefaultScopes(mcl, locator, before)).toEqual([]);
  await addCreatedToGraph(mcl, locator, g, before);
  const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: a.id } });
  expect(actor.scope?.id ?? actor.scope).toBe(s.id);
  const [node] = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: g } });
  expect(node.lane?.id ?? node.lane).toBe(lane.id);
});
