import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import {
  GRAPH_SCHEMAS, ITEM_NODE_STYLE, TRANSFORMATION_NODE_STYLE, addItemsToActor, addTransformationsFromTypes,
  createTypeFromPalette, ensureGraph, placeActors, projectMergedTypePalette, projectNodes, projectTypePalette, resolveContainer,
} from "scflow-graph-core";
import { effectiveSchemas } from "../scripts/schema-properties";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const at = { x: 0, y: 0 };
const run = async (mcl: any, locator: string, cmd: unknown) => (await mcl.runCommand(locator, cmd as never)).after as any[];

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [plant] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [part] = await run(mcl, locator, { kind: "create", schema: "item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const [asm] = await run(mcl, locator, { kind: "create", schema: "transformation_type", input: { display_name: { en: "Assembly" } } });
  const [site] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "Site" }, type: plant.id } });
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

test("item nodes take their item type's look, transformation nodes their transformation type's", async () => {
  const s = await setup();
  await run(s.mcl, s.locator, { kind: "update", schema: "item_type", filters: { id: s.part }, input: { color: "#ff0000", shape: "diamond" } });
  await run(s.mcl, s.locator, { kind: "update", schema: "transformation_type", filters: { id: s.asm }, input: { color: "#00ff00", shape: "hexagon", icon: "wrench" } });
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  const item = nodes.find((n) => n.kind === "item_at_actor")!.style;
  expect([item.color, item.shape]).toEqual(["#ff0000", "diamond"]);
  const t = nodes.find((n) => n.kind === "transformation")!.style;
  expect([t.color, t.shape, t.icon]).toEqual(["#00ff00", "hexagon", "wrench"]);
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
  await run(mcl, locator, { kind: "create", schema: "item_type", input: { display_name: { en: "Part" }, domain: "physical" } });
  const palette = await projectMergedTypePalette(mcl, locator, "en", { actor: "A", item: "I", transformation: "T" });
  expect(palette.map((n) => n.id)).toEqual(["header/item_type", expect.stringMatching(/^item_type\//) as never]);
});

test("both style extensions add their five fields to their type", () => {
  const schemas = effectiveSchemas([...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] as never);
  for (const [type, ext] of [["item_type", "graph_item_style"], ["transformation_type", "graph_transformation_style"]]) {
    const s = schemas.find((x) => x.name === type);
    expect(s?.properties?.filter((p) => p.__extension === ext).map((p) => p.name)).toEqual(["color", "icon", "icon_variant", "shape", "label_position"]);
  }
});

test("palette + creates valid types; actor and item types default to the physical domain", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  for (const schema of ["actor_type", "item_type", "transformation_type"] as const) {
    const id = await createTypeFromPalette(mcl, locator, schema, "fr");
    const [row] = await run(mcl, locator, { kind: "query", schema, filters: { id } });
    expect(Object.values(row.display_name).every((value) => typeof value === "string" && value.trim().length > 0)).toBe(true);
    if (schema === "actor_type") expect(row.domains).toEqual(["physical"]);
    if (schema === "item_type") expect(row.domain).toBe("physical");
  }
});
