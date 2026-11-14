import { writeRecords } from "./helpers/records";
import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import {
  GRAPH_SCHEMAS, ITEM_NODE_STYLE, TRANSFORMATION_NODE_STYLE, addItemsToActor, addTransformationsFromTypes,
  createTypeFromPalette, ensureGraph, placeActors, projectMergedTypePalette, projectNodes, projectTypePalette, resolveContainer,
} from "scflow-graph-core";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const at = { x: 0, y: 0 };
const run = async (mcl: any, locator: string, cmd: unknown) => (await writeRecords(mcl, locator, cmd)).after as any[];

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [plant] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [part] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const [asm] = await run(mcl, locator, { kind: "create", schema: "scflow.transformation_type", input: { display_name: { en: "Assembly" } } });
  const [site] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { display_name: { en: "Site" }, type: plant.id } });
  const graph = await ensureGraph(mcl, locator);
  const [siteNode] = await placeActors(mcl, locator, graph, [String(site.id)], at);
  const container = (await resolveContainer(mcl, locator, graph, siteNode!))!;
  await addItemsToActor(mcl, locator, graph, { itemTypeIds: [String(part.id)] }, container, at);
  await addTransformationsFromTypes(mcl, locator, graph, [String(asm.id)], container, at);
  return { mcl, locator, graph, part: String(part.id), asm: String(asm.id) };
}

test("item and transformation nodes use the defaults when their type has no style edits", async () => {
  const s = await setup();
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  expect(nodes.find((n) => n.kind === "item_at_actor")!.style).toEqual(ITEM_NODE_STYLE);
  expect(nodes.find((n) => n.kind === "transformation")!.style).toEqual(TRANSFORMATION_NODE_STYLE);
});

test("a type created without style edits has no icon, in the graph and in the palette", async () => {
  const s = await setup();
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  expect(nodes.find((n) => n.kind === "actor")!.style.icon).toBe("");
  expect(nodes.find((n) => n.kind === "item_at_actor")!.style.icon).toBe("");
  expect(nodes.find((n) => n.kind === "transformation")!.style.icon).toBe("");
  const palette = await projectMergedTypePalette(s.mcl, s.locator, "en", { actor: "Actor types", item: "Item types", transformation: "Transformation types" });
  expect(palette.filter((n) => !n.id.startsWith("header/")).map((n) => n.style.icon)).toEqual(["", "", ""]);
});

test("item nodes take their item type's look, transformation nodes their transformation type's", async () => {
  const s = await setup();
  await run(s.mcl, s.locator, { kind: "update", schema: "scflow.item_type", filters: { id: s.part }, input: { graph: { color: "#ff0000", shape: "diamond" } } });
  await run(s.mcl, s.locator, { kind: "update", schema: "scflow.transformation_type", filters: { id: s.asm }, input: { graph: { color: "#00ff00", shape: "hexagon", icon: "gear" } } });
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  const item = nodes.find((n) => n.kind === "item_at_actor")!.style;
  expect([item.color, item.shape]).toEqual(["#ff0000", "diamond"]);
  const t = nodes.find((n) => n.kind === "transformation")!.style;
  expect([t.color, t.shape, t.icon]).toEqual(["#00ff00", "hexagon", "gear"]);
  const palette = await projectTypePalette(s.mcl, s.locator, "item_type", "en");
  expect(palette[0]!.style.color).toBe("#ff0000");
});

test("merged palette stacks the three sections under headers with schema-prefixed ids", async () => {
  const s = await setup();
  const palette = await projectMergedTypePalette(s.mcl, s.locator, "en", { actor: "Actor types", item: "Item types", transformation: "Transformation types" });
  const ids = palette.map((n) => n.id);
  expect(ids[0]).toBe("header/actor_type");
  expect(ids[1]).toMatch(/^actor_type\//);
  expect(ids[2]).toBe("header/item_type");
  expect(ids[3]).toBe(`item_type/${s.part}`);
  expect(ids[4]).toBe("header/transformation_type");
  expect(ids[5]).toBe(`transformation_type/${s.asm}`);
  const header = palette[0]!;
  expect([header.style.shape, header.style.icon]).toEqual(["none", ""]);
  expect(palette[3]!.style).toEqual(ITEM_NODE_STYLE);
  // Sections stack vertically: each section starts below the previous one.
  expect(palette[2]!.y).toBeGreaterThan(palette[1]!.y);
  expect(palette[4]!.y).toBeGreaterThan(palette[3]!.y);
});

test("merged palette skips empty sections", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const palette = await projectMergedTypePalette(mcl, locator, "en", { actor: "A", item: "I", transformation: "T" });
  expect(palette.map((n) => n.id)).toEqual(["header/item_type", expect.stringMatching(/^item_type\//) as never]);
});

test("palette + creates valid types; actor and item types default to the physical domain", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  for (const schema of ["actor_type", "item_type", "transformation_type"] as const) {
    const id = await createTypeFromPalette(mcl, locator, schema, "fr");
    const [row] = await run(mcl, locator, { kind: "query", schema: `scflow.${schema}`, filters: { id } });
    expect(Object.values(row.display_name).every((value) => typeof value === "string" && value.trim().length > 0)).toBe(true);
    if (schema === "actor_type") expect(row.domains).toEqual(["physical"]);
    if (schema === "item_type") expect(row.domain).toBe("physical");
  }
});
