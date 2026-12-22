import { writeRecords } from "./helpers/records";
import { describe, expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, addItemsToActor, addTransformationsFromTypes, ensureGraph, hideEntities, placeActors, projectEdges,
  projectNodes, resolveContainer, setActorContent, showEntities,
} from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};
const at = { x: 400, y: 400 };

async function run(mcl: any, locator: string, cmd: unknown) {
  return (await writeRecords(mcl, locator, cmd)).after as any[];
}

/** A site holding a part, transforming it, that a shop receives. */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) => String((await run(mcl, locator, { kind: "create", schema, input }))[0]!.id);
  const plant = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const part = await create("scflow.item_type", { name: { en: "Part" }, domain: "physical" });
  const assembly = await create("scflow.transformation_type", { name: { en: "Assembly" } });
  const site = await create("scflow.actor", { name: "Site", type: plant });
  const graph = await ensureGraph(mcl, locator);
  const [siteNode] = await placeActors(mcl, locator, graph, [site], at);
  const container = (await resolveContainer(mcl, locator, graph, siteNode))!;
  await addItemsToActor(mcl, locator, graph, { itemTypeIds: [part] }, container, at);
  await addTransformationsFromTypes(mcl, locator, graph, [assembly], container, at);
  const content = async () => (await projectNodes(mcl, locator, graph, "en")).filter((n) => n.parentId === siteNode);
  const siteView = async () => (await projectNodes(mcl, locator, graph, "en")).find((n) => n.id === siteNode)!;
  return { mcl, locator, graph, create, plant, part, assembly, site, siteNode: siteNode!, container, content, siteView };
}

describe("content of an actor on a graph", () => {
  test("closing removes its boxes and keeps the model; showing brings them back", async () => {
    const s = await setup();
    expect(await s.content()).toHaveLength(2);
    expect(await setActorContent(s.mcl, s.locator, s.graph, [s.site], false)).toBe(2);
    expect(await s.content()).toEqual([]);
    expect(await s.siteView()).toMatchObject({ closed: true, hasContent: true });
    expect(await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item_at_actor" })).toHaveLength(1);
    expect(await run(s.mcl, s.locator, { kind: "query", schema: "scflow.transformation" })).toHaveLength(1);
    expect(await setActorContent(s.mcl, s.locator, s.graph, [s.site], true)).toBe(2);
    expect((await s.content()).map((n) => n.kind).sort()).toEqual(["item_at_actor", "transformation"]);
    expect((await s.siteView()).closed).toBeUndefined();
  });

  test("closing and showing again keeps the box in place", async () => {
    const s = await setup();
    const centres = async () => (await s.content()).map((n) => [n.x, n.y]).sort();
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], false);
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], true);
    const first = await centres();
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], false);
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], true);
    expect(await centres()).toEqual(first);
  });

  test("what is added afterwards does not reopen it, and its flows reach the actor", async () => {
    const s = await setup();
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], false);
    const shop = await s.create("scflow.actor", { name: "Shop", type: s.plant });
    const [shopNode] = await placeActors(s.mcl, s.locator, s.graph, [shop], at);
    const container = (await resolveContainer(s.mcl, s.locator, s.graph, s.siteNode))!;
    await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [s.part] }, container, at);
    await addTransformationsFromTypes(s.mcl, s.locator, s.graph, [s.assembly], container, at);
    expect(await s.content()).toEqual([]);
    const [item] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item" });
    for (const [actor, id] of [[s.site, item!.id], [shop, item!.id]] as const) {
      await run(s.mcl, s.locator, { kind: "create", schema: "scflow.item_at_actor", input: { actor, item: id } }).catch(() => undefined);
    }
    const held = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item_at_actor" });
    const of = (actor: string) => held.find((h) => h.item === item!.id && h.actor === actor)!.id;
    await run(s.mcl, s.locator, { kind: "create", schema: "scflow.flow", input: { from_held_item: of(s.site), to_held_item: of(shop) } });
    expect(await s.content()).toEqual([]);
    const edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
    expect(edges.map((e) => [e.kind, e.source, e.target])).toEqual([["flow_group", s.siteNode, shopNode!]]);
  });

  test("showing a held item of a closed actor opens it", async () => {
    const s = await setup();
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], false);
    const [item] = await run(s.mcl, s.locator, { kind: "query", schema: "scflow.item" });
    await showEntities(s.mcl, s.locator, s.graph, { items: [{ actor: s.site, item: String(item!.id) }] });
    expect((await s.content()).some((n) => n.kind === "item_at_actor")).toBe(true);
    expect((await s.siteView()).closed).toBeUndefined();
  });

  test("an actor added back to a graph is not closed", async () => {
    const s = await setup();
    await setActorContent(s.mcl, s.locator, s.graph, [s.site], false);
    await hideEntities(s.mcl, s.locator, s.graph, { actors: [s.site] });
    await showEntities(s.mcl, s.locator, s.graph, { actors: [s.site] });
    const node = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((n) => n.actorId === s.site)!;
    expect(node.closed).toBeUndefined();
  });
});
