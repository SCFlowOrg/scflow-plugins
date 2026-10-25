import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, createTagStyleFromPalette, projectTagStylePalette, createEdge, ensureGraph, placeActors, projectEdges, projectLegend, projectNodes } from "scflow-graph-core";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const run = async (mcl: any, locator: string, cmd: unknown) => (await mcl.runCommand(locator, cmd as never)).after as any[];

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [customer] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"], color: "#111111", shape: "ellipse" } });
  const [plant] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [a] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "A" }, type: customer.id, tags: ["domestic", "vip"] } });
  const [b] = await run(mcl, locator, { kind: "create", schema: "actor", input: { display_name: { en: "B" }, type: plant.id } });
  await run(mcl, locator, { kind: "create", schema: "tag_node_style", input: [
    { tag: "vip", display_name: { en: "VIP" }, color: "#00ff00" },
    { tag: "domestic", display_name: { en: "Domestic customers" }, color: "#ff0000" },
  ] });
  const graph = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, graph, [String(a.id), String(b.id)], { x: 0, y: 0 });
  return { mcl, locator, graph, a: String(a.id), b: String(b.id) };
}

test("the first styled tag overrides only its set fields of the type look", async () => {
  const s = await setup();
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  const a = nodes.find((n) => n.actorId === s.a)!;
  expect(a.style.color).toBe("#ff0000"); // "domestic" comes first in the tags
  expect(a.style.shape).toBe("ellipse"); // kept from the Customer type
  expect(nodes.find((n) => n.actorId === s.b)!.tagStyleId).toBeUndefined();
});

test("legend has one section per type with tag-styled nodes, and a flows section only for styled flows", async () => {
  const s = await setup();
  let nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  let edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
  let legend = await projectLegend(s.mcl, s.locator, nodes, edges, "en", "Flows");
  expect(legend.map((x) => x.title)).toEqual(["Customer"]);
  expect(legend[0]!.items.map((i) => [i.label, i.color, i.shape])).toEqual([["Domestic customers", "#ff0000", "ellipse"]]);

  await run(s.mcl, s.locator, { kind: "create", schema: "tag_edge_style", input: { tag: "express", display_name: { en: "Express" }, color: "#0000ff", line_style: "dashed" } });
  const [na, nb] = [nodes.find((n) => n.actorId === s.a)!.id, nodes.find((n) => n.actorId === s.b)!.id];
  await createEdge(s.mcl, s.locator, s.graph, nb, na);
  await run(s.mcl, s.locator, { kind: "update", schema: "flow", filters: {}, input: { tags: ["express"] } });
  nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
  expect([edges[0]!.color, edges[0]!.lineStyle]).toEqual(["#0000ff", "dashed"]);
  legend = await projectLegend(s.mcl, s.locator, nodes, edges, "en", "Flows");
  expect(legend.map((x) => x.title)).toEqual(["Customer", "Flows"]);
});

test("palette + creates tag styles with unique placeholder tags, listed in the palette", async () => {
  const s = await setup();
  const first = await createTagStyleFromPalette(s.mcl, s.locator, "tag_edge_style", "en");
  const second = await createTagStyleFromPalette(s.mcl, s.locator, "tag_edge_style", "en");
  const tiles = await projectTagStylePalette(s.mcl, s.locator, "tag_edge_style", "en");
  expect(tiles.find((t) => t.id === first)!.label).toBe("new-tag");
  expect(tiles.find((t) => t.id === second)!.label).toBe("new-tag-2");
  const nodeTiles = await projectTagStylePalette(s.mcl, s.locator, "tag_node_style", "en");
  expect(nodeTiles.map((t) => t.label)).toEqual(["Domestic customers", "VIP"]);
});
