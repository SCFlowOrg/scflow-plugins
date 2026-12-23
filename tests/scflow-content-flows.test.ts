import { writeRecords } from "./helpers/records";
import { describe, expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, projectLanes, projectNodes, setActorContent, showEntities, toggleGraphDirection } from "scflow-graph-core";
import { contentLayout } from "../packages/scflow-graph-core/contentLayout";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

/**
 * A supplier sends a part to a factory, which makes a product a shop receives; the factory also holds a label nothing
 * uses. Its held items are created product first, so that the order of creation is not the order of the chain.
 */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    String(((await writeRecords(mcl, locator, { kind: "create", schema, input })).after as any[])[0]!.id);
  const plant = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const type = await create("scflow.item_type", { name: { en: "Part" }, domain: "physical" });
  const assembly = await create("scflow.transformation_type", { name: { en: "Assembly" } });
  const [supplier, factory, shop] = [await create("scflow.actor", { name: "Supplier", type: plant }), await create("scflow.actor", { name: "Factory", type: plant }), await create("scflow.actor", { name: "Shop", type: plant })];
  const [product, part, label] = [await create("scflow.item", { name: "Product", type }), await create("scflow.item", { name: "Part", type }), await create("scflow.item", { name: "Label", type })];
  const hold = (actor: string, item: string) => create("scflow.item_at_actor", { actor, item });
  const held = { label: await hold(factory, label), product: await hold(factory, product), part: await hold(factory, part) };
  const transformation = await create("scflow.transformation", { name: "Assembly", actor: factory, type: assembly });
  await executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation, role: "consumed", held_item: held.part });
  await executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation, role: "produced", held_item: held.product });
  await create("scflow.flow", { from_held_item: await hold(supplier, part), to_held_item: held.part });
  await create("scflow.flow", { from_held_item: held.product, to_held_item: await hold(shop, product) });
  const graph = await ensureGraph(mcl, locator);
  const nodes = () => projectNodes(mcl, locator, graph, "en");
  const nodeOf = async (match: { actorId?: string; itemAtActorId?: string; transformationId?: string }) =>
    (await nodes()).find((n) => (match.actorId ? n.actorId === match.actorId && n.kind === "actor" : match.itemAtActorId ? n.itemAtActorId === match.itemAtActorId : n.transformationId === match.transformationId))!;
  const chain = async () => [await nodeOf({ itemAtActorId: held.part }), await nodeOf({ transformationId: transformation }), await nodeOf({ itemAtActorId: held.product })];
  /** The factory alone on the graph, drawn closed. */
  const closedFactory = async (at = { x: 400, y: 400 }) => {
    await placeActors(mcl, locator, graph, [factory], at);
    await setActorContent(mcl, locator, graph, [factory], false);
  };
  const show = () => setActorContent(mcl, locator, graph, [factory], true);
  return { mcl, locator, graph, create, plant, supplier, factory, shop, held, transformation, nodes, nodeOf, chain, closedFactory, show };
}

describe("content of a box along its flows", () => {
  test("part, transformation and product follow each other, left to right", async () => {
    const s = await setup();
    await s.closedFactory();
    await s.show();
    const [part, made, product] = await s.chain();
    expect(part!.x).toBeLessThan(made!.x);
    expect(made!.x).toBeLessThan(product!.x);
    expect(new Set([part!.y, made!.y, product!.y]).size).toBe(1);
    // The label, linked to nothing, takes a free place.
    const label = await s.nodeOf({ itemAtActorId: s.held.label });
    expect((await s.chain()).some((n) => n.x === label.x && n.y === label.y)).toBe(false);
  });

  test("and right to left when the graph flows so", async () => {
    const s = await setup();
    await toggleGraphDirection(s.mcl, s.locator, s.graph);
    await s.closedFactory();
    await s.show();
    const [part, made, product] = await s.chain();
    expect(part!.x).toBeGreaterThan(made!.x);
    expect(made!.x).toBeGreaterThan(product!.x);
  });

  test("the other nodes keep their place, and closing and showing again keeps the box", async () => {
    const s = await setup();
    // The supplier and the shop one step on each side of the factory: the box has no room between them.
    await placeActors(s.mcl, s.locator, s.graph, [s.supplier], { x: 220, y: 400 });
    await placeActors(s.mcl, s.locator, s.graph, [s.shop], { x: 580, y: 400 });
    await s.closedFactory();
    const others = async () => [await s.nodeOf({ actorId: s.supplier }), await s.nodeOf({ actorId: s.shop })].map((n) => [n.x, n.y]);
    const before = await others();
    await s.show();
    expect(await others()).toEqual(before);
    const content = async () => (await s.chain()).map((n) => [n.x, n.y]);
    const first = await content();
    for (const [x, y] of before) {
      expect(first.some(([cx, cy]) => Math.abs(cx! - x!) < 180 && Math.abs(cy! - y!) < 120)).toBe(false);
    }
    await setActorContent(s.mcl, s.locator, s.graph, [s.factory], false);
    await s.show();
    expect(await content()).toEqual(first);
  });

  test("in a lane with a lane beyond it, the columns wrap and the lanes keep their nodes", async () => {
    const s = await setup();
    const scope = async (name: string) => s.create("scflow.scope", { name });
    const [north, south] = [await scope("North"), await scope("South")];
    const move = (id: string, to: string) => writeRecords(s.mcl, s.locator, { kind: "update", schema: "scflow.actor", filters: { id }, input: { scope: to } });
    await move(s.factory, north);
    await move(s.shop, south);
    await showEntities(s.mcl, s.locator, s.graph, { scopes: [north, south], actors: [s.factory, s.shop] });
    await setActorContent(s.mcl, s.locator, s.graph, [s.factory], false);
    const lanes = async () => projectLanes(s.mcl, s.locator, s.graph, "en");
    const shop = await s.nodeOf({ actorId: s.shop });
    const widths = (await lanes()).map((l) => [l.x, l.width]);
    await s.show();
    expect((await lanes()).map((l) => [l.x, l.width])).toEqual(widths);
    const after = await s.nodeOf({ actorId: s.shop });
    expect([after.x, after.y]).toEqual([shop.x, shop.y]);
    const [part, made, product] = await s.chain();
    // Reading order: the part before the transformation, the product after them.
    expect(part!.y < made!.y || part!.x < made!.x).toBe(true);
    expect(made!.y < product!.y || made!.x < product!.x).toBe(true);
  });

  test("an actor the graph lacks is shown with its whole chain", async () => {
    const s = await setup();
    await s.show();
    const [part, made, product] = await s.chain();
    expect(part!.x).toBeLessThan(made!.x);
    expect(made!.x).toBeLessThan(product!.x);
  });
});

describe("content layout", () => {
  const flows = (over: Partial<Parameters<typeof contentLayout>[1]> = {}) => ({ all: ["out", "in", "both", "free"], links: [], inputs: new Set(["in", "both"]), outputs: new Set(["out", "both"]), ...over });

  test("what only comes in goes first, what only goes out last", () => {
    const { slots } = contentLayout(["out", "in"], flows());
    expect(slots.get("in")!.x).toBeLessThan(slots.get("out")!.x);
  });

  test("columns too wide for their room wrap in reading order", () => {
    const links = [{ source: "a", target: "b" }, { source: "b", target: "c" }];
    const { slots, columns } = contentLayout(["c", "b", "a"], { all: ["a", "b", "c"], links, inputs: new Set(), outputs: new Set() }, { maxColumns: 2 });
    expect(columns).toBe(2);
    expect(slots.get("a")!.y).toBe(slots.get("b")!.y);
    expect(slots.get("a")!.x).toBeLessThan(slots.get("b")!.x);
    expect(slots.get("c")!.y).toBeGreaterThan(slots.get("a")!.y);
  });
});
