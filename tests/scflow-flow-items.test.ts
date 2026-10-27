import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, addItemsToActor, createEdge, projectNodes, projectEdges, removeNodes } from "scflow-graph-core";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await mcl.runCommand(locator, c as never)).after as any[];
  const [type] = await run({ kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const actors = await run({ kind: "create", schema: "actor", input: [{ display_name: { en: "A" }, type: type.id }, { display_name: { en: "B" }, type: type.id }] });
  const [itemType] = await run({ kind: "create", schema: "item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const [bolt] = await run({ kind: "create", schema: "item", input: { display_name: { en: "Bolt" }, type: itemType.id } });
  const graph = await ensureGraph(mcl, locator);
  const [a, b] = await placeActors(mcl, locator, graph, actors.map((x) => String(x.id)), { x: 0, y: 0 });
  const [heldA] = await addItemsToActor(mcl, locator, graph, { itemIds: [String(bolt.id)] }, { nodeId: a!, actorId: String(actors[0].id) }, { x: 10, y: 10 });
  const [heldB] = await addItemsToActor(mcl, locator, graph, { itemIds: [String(bolt.id)] }, { nodeId: b!, actorId: String(actors[1].id) }, { x: 10, y: 10 });
  const views = await projectNodes(mcl, locator, graph, "en");
  const boltA = views.find((n) => n.itemAtActorId === heldA)!.id;
  const boltB = views.find((n) => n.itemAtActorId === heldB)!.id;
  return { mcl, locator, run, graph, a: a!, b: b!, boltA, boltB, bolt: String(bolt.id) };
}

test("dragging between two held items makes the new flow carry the item", async () => {
  const { mcl, locator, run, graph, boltA, boltB, bolt } = await setup();
  await createEdge(mcl, locator, graph, boltA, boltB);
  const carried = await run({ kind: "query", schema: "item_on_flow" });
  expect(carried.map((c) => c.item)).toEqual([bolt]);
});

test("a flow carrying an item is drawn between the visible item boxes, else between the actors", async () => {
  const { mcl, locator, run, graph, a, b, boltA, boltB, bolt } = await setup();
  await createEdge(mcl, locator, graph, a, b);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: a, target: b });
  const [flow] = await run({ kind: "query", schema: "flow" });
  await run({ kind: "create", schema: "item_on_flow", input: { flow: flow.id, item: bolt } });
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: boltA, target: boltB });
  await removeNodes(mcl, locator, [boltB]);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: boltA, target: b });
});
