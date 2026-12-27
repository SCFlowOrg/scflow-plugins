import { describe, expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import {
  GRAPH_SCHEMAS, ensureGraph, graphDomains, modelDomains, placeActors, projectNodes, projectShown, showEntities, toggledDomains,
} from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

/**
 * A plant makes a product from a part a supplier sends, using an order the shop sends; a bank has no link but the
 * type of its actor.
 */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    String(((await writeRecords(mcl, locator, { kind: "create", schema, input })).after as { id: string }[])[0]!.id);
  const siteType = await create("scflow.actor_type", { name: { en: "Site" }, domains: ["physical", "information"] });
  const bankType = await create("scflow.actor_type", { name: { en: "Bank" }, domains: ["financial"] });
  const goods = await create("scflow.item_type", { name: { en: "Goods" }, domain: "physical" });
  const paper = await create("scflow.item_type", { name: { en: "Paper" }, domain: "information" });
  const make = await create("scflow.transformation_type", { name: { en: "Make" } });
  const actor = (name: string, type = siteType) => create("scflow.actor", { name, type });
  const [supplier, plant, shop, bank] = [await actor("Supplier"), await actor("Plant"), await actor("Shop"), await actor("Bank", bankType)];
  const [part, product, order] = [
    await create("scflow.item", { name: "Part", type: goods }),
    await create("scflow.item", { name: "Product", type: goods }),
    await create("scflow.item", { name: "Order", type: paper }),
  ];
  const hold = (at: string, item: string) => create("scflow.held_item", { holder: at, item });
  const held = {
    supplierPart: await hold(supplier, part), plantPart: await hold(plant, part), plantProduct: await hold(plant, product),
    plantOrder: await hold(plant, order), shopOrder: await hold(shop, order),
  };
  const making = await create("scflow.transformation", { name: "Assembly", holder: plant, type: make });
  for (const [role, item] of [["consumed", held.plantPart], ["produced", held.plantProduct]] as const) {
    await executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation: making, role, held_item: item });
  }
  await create("scflow.flow", { from_held_item: held.supplierPart, to_held_item: held.plantPart });
  await create("scflow.flow", { from_held_item: held.shopOrder, to_held_item: held.plantOrder });
  const graph = await ensureGraph(mcl, locator);
  // A new network graph shows the physical domain only: these tests start from every domain.
  await executeModelAction(mcl, locator, "graph/set_domains", { graph, domains: [] });
  await placeActors(mcl, locator, graph, [supplier, plant, shop, bank], { x: 100, y: 100 });
  await showEntities(mcl, locator, graph, { transformations: [making] });
  const actorsShown = async () => (await projectShown(mcl, locator, graph, "en")).nodes.filter((n) => n.kind === "actor").map((n) => n.label).sort();
  const choose = (domains: string[]) => executeModelAction(mcl, locator, "graph/set_domains", { graph, domains });
  return { mcl, locator, graph, create, held, making, items: { part, product, order }, actorsShown, choose };
}

describe("domain filter of a graph", () => {
  test("a new network graph shows the physical domain, another graph every domain", async () => {
    const s = await setup();
    const network = await ensureGraph(s.mcl, s.locator, "Network", "left-to-right", "graph:2");
    expect(await graphDomains(s.mcl, s.locator, network)).toEqual(["physical"]);
    const [plant] = (await projectNodes(s.mcl, s.locator, s.graph, "en")).filter((n) => n.label === "Plant");
    const inside = await ensureGraph(s.mcl, s.locator, "Plant", "left-to-right", "graph:3", plant!.actorId);
    expect(await graphDomains(s.mcl, s.locator, inside)).toEqual(["physical", "information", "financial", "service"]);
  });

  test("a graph with no choice shows every domain", async () => {
    const s = await setup();
    expect(await graphDomains(s.mcl, s.locator, s.graph)).toEqual(["physical", "information", "financial", "service"]);
    expect(await modelDomains(s.mcl, s.locator)).toEqual(["physical", "information"]);
    expect(await s.actorsShown()).toEqual(["Bank", "Plant", "Shop", "Supplier"]);
  });

  test("a domain off hides its flows and held items, and the actors with nothing left", async () => {
    const s = await setup();
    const before = await projectNodes(s.mcl, s.locator, s.graph, "en");
    await s.choose(["physical"]);
    const { nodes, edges } = await projectShown(s.mcl, s.locator, s.graph, "en");
    expect(await s.actorsShown()).toEqual(["Plant", "Supplier"]);
    expect(nodes.filter((n) => n.itemId === s.items.order)).toEqual([]);
    expect(edges.every((edge) => edge.domain === "physical")).toBe(true);
    expect(nodes.some((n) => n.kind === "transformation")).toBe(true);
    // Nothing moves.
    for (const node of nodes) expect(node).toMatchObject({ x: before.find((n) => n.id === node.id)!.x, y: before.find((n) => n.id === node.id)!.y });
    await s.choose(["information"]);
    const other = await projectShown(s.mcl, s.locator, s.graph, "en");
    // The transformation has physical lines only: it goes with them.
    expect(other.nodes.some((n) => n.kind === "transformation")).toBe(false);
    expect(await s.actorsShown()).toEqual(["Plant", "Shop"]);
  });

  test("an actor with nothing is judged on the domains of its type", async () => {
    const s = await setup();
    await s.choose(["financial"]);
    expect(await s.actorsShown()).toEqual(["Bank"]);
  });

  test("turning every domain back on stores the default, and the last one stays on", async () => {
    const s = await setup();
    const toggle = async (domain: "physical" | "information") => {
      const next = await toggledDomains(s.mcl, s.locator, s.graph, domain);
      if (next) await s.choose(next);
      return next;
    };
    expect(await toggle("information")).toEqual(["physical", "financial", "service"]);
    expect(await toggle("information")).toEqual([]);
    await s.choose(["service"]);
    expect(await toggledDomains(s.mcl, s.locator, s.graph, "service")).toBeUndefined();
  });

  test("the graph of a product starts with the domains of its items, and filtering moves nothing", async () => {
    const s = await setup();
    const graph = await ensureGraph(s.mcl, s.locator, "Product", "left-to-right", "graph:2", undefined, [s.items.product]);
    expect(await graphDomains(s.mcl, s.locator, graph)).toEqual(["physical"]);
    const before = (await projectShown(s.mcl, s.locator, graph, "en")).nodes;
    await executeModelAction(s.mcl, s.locator, "graph/set_domains", { graph, domains: ["physical", "information"] });
    const after = (await projectShown(s.mcl, s.locator, graph, "en")).nodes;
    for (const node of before.filter((n) => n.kind !== "boundary")) {
      expect(after.find((n) => n.id === node.id)).toMatchObject({ x: node.x, y: node.y });
    }
    expect(await toggledDomains(s.mcl, s.locator, graph, "information")).toEqual([]);
  });
});
