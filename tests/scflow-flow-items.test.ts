import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, addItemsToActor, createEdge, projectNodes, projectEdges, removeNodes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const run = async (c: unknown) => (await writeRecords(mcl, locator, c)).after as any[];
  const [type] = await run({ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const actors = await run({ kind: "create", schema: "scflow.actor", input: [{ display_name: { en: "A" }, type: type.id }, { display_name: { en: "B" }, type: type.id }] });
  const [itemType] = await run({ kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const [bolt] = await run({ kind: "create", schema: "scflow.item", input: { display_name: { en: "Bolt" }, type: itemType.id } });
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
  const flows = await run({ kind: "query", schema: "scflow.flow" });
  expect(flows.map((f) => f.item)).toEqual([bolt]);
});

test("a flow carrying an item is drawn between the visible item boxes, else between the actors", async () => {
  const { mcl, locator, run, graph, a, b, boltA, boltB, bolt } = await setup();
  await createEdge(mcl, locator, graph, a, b);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: a, target: b });
  const [flow] = await run({ kind: "query", schema: "scflow.flow" });
  await run({ kind: "update", schema: "scflow.flow", filters: { id: flow.id }, input: { item: bolt } });
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: boltA, target: boltB });
  await removeNodes(mcl, locator, [boltB]);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: boltA, target: b });
  await removeNodes(mcl, locator, [boltA]);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: a, target: b });
});

async function twoItems() {
  const ctx = await setup();
  const { mcl, locator, run, graph, a, b } = ctx;
  const [itemType] = await run({ kind: "query", schema: "scflow.item_type" });
  const [nut] = await run({ kind: "create", schema: "scflow.item", input: { display_name: { en: "Nut" }, type: itemType.id } });
  const [actorA, actorB] = await run({ kind: "query", schema: "scflow.actor" });
  const [heldA] = await addItemsToActor(mcl, locator, graph, { itemIds: [String(nut.id)] }, { nodeId: a, actorId: String(actorA.id) }, { x: 20, y: 20 });
  const [heldB] = await addItemsToActor(mcl, locator, graph, { itemIds: [String(nut.id)] }, { nodeId: b, actorId: String(actorB.id) }, { x: 20, y: 20 });
  const views = await projectNodes(mcl, locator, graph, "en");
  return { ...ctx, nut: String(nut.id), nutA: views.find((n) => n.itemAtActorId === heldA)!.id, nutB: views.find((n) => n.itemAtActorId === heldB)!.id };
}

test("dragging between two different items across actors is refused", async () => {
  const { mcl, locator, run, graph, boltA, nutB } = await twoItems();
  expect(await createEdge(mcl, locator, graph, boltA, nutB)).toEqual([]);
  expect(await run({ kind: "query", schema: "scflow.flow" })).toHaveLength(0);
});

test("each item gesture between the same actors creates its own flow and edge", async () => {
  const { mcl, locator, run, graph, boltA, boltB, nutA, nutB, bolt, nut } = await twoItems();
  await createEdge(mcl, locator, graph, boltA, boltB);
  await createEdge(mcl, locator, graph, nutA, nutB);
  const flows = await run({ kind: "query", schema: "scflow.flow" });
  expect(flows.map((f) => f.item).sort()).toEqual([bolt, nut].sort());
  const pairs = (await projectEdges(mcl, locator, graph, "en")).map((e) => `${e.source}>${e.target}`).sort();
  expect(pairs).toEqual([`${boltA}>${boltB}`, `${nutA}>${nutB}`].sort());
});

test("a flow edge stays on the item box chosen by the gesture when the item has several boxes", async () => {
  const { mcl, locator, run, graph, a, boltA, boltB } = await setup();
  const [actorA] = await run({ kind: "query", schema: "scflow.actor" });
  const [held] = await run({ kind: "query", schema: "scflow.item_at_actor", filters: { actor: actorA.id } });
  await addItemsToActor(mcl, locator, graph, { itemIds: [String(held.item)] }, { nodeId: a, actorId: String(actorA.id) }, { x: 60, y: 60 });
  const boxes = (await projectNodes(mcl, locator, graph, "en")).filter((n) => n.itemAtActorId === String(held.id));
  const second = boxes.find((n) => n.id !== boltA)?.id;
  expect(second).toBeDefined();
  await createEdge(mcl, locator, graph, second!, boltB);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: second, target: boltB });
  await removeNodes(mcl, locator, [second!]);
  expect((await projectEdges(mcl, locator, graph, "en"))[0]).toMatchObject({ source: boltA, target: boltB });
});
