import { writeRecords } from "./helpers/records";
import { describe, expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, containerOf, addItemsToActor, addTransformationsFromTypes, adoptActors, createChildActorsFromTypes, createEdge,
  ensureGraph, placeActors, projectEdges, projectNodes, reparentNode, resolveContainer,
} from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};
const at = { x: 0, y: 0 };

async function run(mcl: any, locator: string, cmd: unknown) {
  return (await writeRecords(mcl, locator, cmd)).after as any[];
}

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [plant] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  const [part] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Part" }, domain: "physical" } });
  const [assembly] = await run(mcl, locator, { kind: "create", schema: "scflow.transformation_type", input: { name: { en: "Assembly" } } });
  const [site] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Site", type: plant.id } });
  const graph = await ensureGraph(mcl, locator);
  const [siteNode] = await placeActors(mcl, locator, graph, [String(site.id)], at);
  const container = (await resolveContainer(mcl, locator, graph, siteNode))!;
  return { mcl, locator, graph, plant: String(plant.id), part: String(part.id), assembly: String(assembly.id), site: String(site.id), siteNode: siteNode!, container };
}

describe("graph containers", () => {
  test("dropping an actor type on an actor creates a child shown in its box", async () => {
    const s = await setup();
    const [child] = await createChildActorsFromTypes(s.mcl, s.locator, s.graph, [s.plant], s.container, at);
    const [row] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.actor", filters: { id: child } });
    expect(containerOf(await run(s.mcl, s.locator, { kind: "query", schema: "scflow.actor" }), await run(s.mcl, s.locator, { kind: "query", schema: "scflow.scope" })).get(child!)).toBe(s.site);
    const node = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((n) => n.actorId === child)!;
    expect(node.parentId).toBe(s.siteNode);
    expect(node.laneId).toBeUndefined();
  });

  test("one level only: a grandchild is hidden, drops on a child go to its parent", async () => {
    const s = await setup();
    const [child] = await createChildActorsFromTypes(s.mcl, s.locator, s.graph, [s.plant], s.container, at);
    const childNode = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((n) => n.actorId === child)!;
    expect(await resolveContainer(s.mcl, s.locator, s.graph, childNode.id)).toEqual(s.container);
    const [grand] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.actor", input: { name: "G", type: s.plant, inside: child } });
    await placeActors(s.mcl, s.locator, s.graph, [String(grand.id)], at, null);
    expect((await projectNodes(s.mcl, s.locator, s.graph, "en")).some((n) => n.actorId === String(grand.id))).toBe(false);
  });

  test("adopting an actor sets its parent and refuses cycles", async () => {
    const s = await setup();
    const [other] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.actor", input: { name: "O", type: s.plant } });
    expect(await adoptActors(s.mcl, s.locator, s.graph, [String(other.id)], s.container, at)).toEqual([String(other.id)]);
    const otherNode = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((n) => n.actorId === String(other.id))!;
    // Site cannot become a child of its own child.
    expect(await adoptActors(s.mcl, s.locator, s.graph, [s.site], { nodeId: otherNode.id, actorId: String(other.id) }, at)).toEqual([]);
    expect(await reparentNode(s.mcl, s.locator, s.graph, otherNode.id, null)).toBe(true);
    const [row] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.actor", filters: { id: other.id } });
    expect(containerOf(await run(s.mcl, s.locator, { kind: "query", schema: "scflow.actor" }), await run(s.mcl, s.locator, { kind: "query", schema: "scflow.scope" })).get(String(other.id))).toBeUndefined();
    expect(row).toBeDefined();
  });

  test("item types and transformation types dropped on an actor become its content", async () => {
    const s = await setup();
    const [held] = await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part] }, s.container, at);
    const [t] = await addTransformationsFromTypes(s.mcl, s.locator, s.graph, [s.assembly], s.container, at);
    const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
    expect(nodes.find((n) => n.itemAtActorId === held)).toMatchObject({ kind: "item_at_actor", parentId: s.siteNode, label: "Part" });
    expect(nodes.find((n) => n.transformationId === t)).toMatchObject({ kind: "transformation", parentId: s.siteNode, label: "Assembly" });
  });

  test("content of a nested actor is hidden (one level)", async () => {
    const s = await setup();
    const [child] = await createChildActorsFromTypes(s.mcl, s.locator, s.graph, [s.plant], s.container, at);
    const childNode = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((n) => n.actorId === child)!;
    await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part] }, { nodeId: childNode.id, actorId: child! }, at);
    expect((await projectNodes(s.mcl, s.locator, s.graph, "en")).some((n) => n.kind === "item_at_actor")).toBe(false);
  });

  test("arrows: item -> transformation consumed, transformation -> item produced, item -> item conversion", async () => {
    const s = await setup();
    const [a, b] = await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part, s.part] }, s.container, at);
    const [t] = await addTransformationsFromTypes(s.mcl, s.locator, s.graph, [s.assembly], s.container, at);
    const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
    const n = (pred: (x: any) => boolean) => nodes.find(pred)!.id;
    const na = n((x) => x.itemAtActorId === a), nb = n((x) => x.itemAtActorId === b), nt = n((x) => x.transformationId === t);
    expect((await createEdge(s.mcl, s.locator, s.graph, na, nt)).length).toBe(1);
    expect((await createEdge(s.mcl, s.locator, s.graph, nt, nb)).length).toBe(1);
    const lines = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.transformation_line" });
    expect(lines.map((l) => l.role).sort()).toEqual(["consumed", "produced"]);
    expect((await createEdge(s.mcl, s.locator, s.graph, na, nb)).length).toBe(1);
    expect((await run(s.mcl, s.locator, { kind: "query", schema: "scflow.transformation" })).length).toBe(1);
    const [conversion] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.conversion" });
    const [itemA] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item_at_actor", filters: { id: a } });
    const [itemB] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item_at_actor", filters: { id: b } });
    expect(conversion).toMatchObject({ from_item: itemA!.item, to_item: itemB!.item });
    const edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
    expect(edges.map((e) => e.kind).sort()).toEqual(["conversion", "transformation_line", "transformation_line"]);
    expect(edges.find((e) => e.kind === "conversion")).toMatchObject({ conversionId: conversion!.id, source: na, target: nb });
  });

  test("arrows between items of different actors create flows; transformation to another actor is refused", async () => {
    const s = await setup();
    const [other] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.actor", input: { name: "Other", type: s.plant } });
    const [otherNode] = await placeActors(s.mcl, s.locator, s.graph, [String(other.id)], at);
    const [held] = await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part] }, s.container, at);
    const [t] = await addTransformationsFromTypes(s.mcl, s.locator, s.graph, [s.assembly], s.container, at);
    const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
    const itemNode = nodes.find((x) => x.itemAtActorId === held)!.id;
    const tNode = nodes.find((x) => x.transformationId === t)!.id;
    expect((await createEdge(s.mcl, s.locator, s.graph, itemNode, otherNode!)).length).toBe(1);
    const [flow] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.flow" });
    expect(flow).toMatchObject({ source: s.site, destination: String(other.id) });
    expect(await createEdge(s.mcl, s.locator, s.graph, tNode, otherNode!)).toEqual([]);
    expect(await createEdge(s.mcl, s.locator, s.graph, s.siteNode, itemNode)).toEqual([]);
  });
});

describe("repeated item drops", () => {
  test("dropping the same item twice on an actor shows it twice with one held record", async () => {
    const s = await setup();
    const [held] = await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part] }, s.container, at);
    const [item] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item" });
    const [again] = await addItemsToActor(s.mcl, s.locator, s.graph, { itemIds: [String(item!.id)] }, s.container, at);
    expect(again).toBe(held);
    expect((await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item_at_actor" })).length).toBe(1);
    const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
    expect(nodes.filter((n) => n.itemAtActorId === held).length).toBe(2);
  });
});
