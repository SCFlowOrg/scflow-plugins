import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addItemsToActor, addTransformationsFromTypes, createTagStyleFromPalette, projectTagStylePalette, createEdge, ensureGraph, placeActors, projectEdges, projectLegend, projectNodes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] };
const run = async (mcl: any, locator: string, cmd: unknown) => (await writeRecords(mcl, locator, cmd)).after as any[];

async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [customer] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Customer" }, domains: ["physical"], graph: { color: "#111111", shape: "ellipse" } } });
  const [plant] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "A", type: customer.id, tags: ["domestic", "vip"] } });
  const [b] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "B", type: plant.id } });
  await run(mcl, locator, { kind: "create", schema: "graph.tag_node_style", input: [
    { tag: "vip", name: { en: "VIP" }, color: "#00ff00" },
    { tag: "domestic", name: { en: "Domestic customers" }, color: "#ff0000" },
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

test("a color-only tag preserves an actor type's icon and unframed shape", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const [type] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Factory" }, domains: ["physical"], graph: { icon: "factory", icon_variant: "silhouette", shape: "none", label_position: "below" } } });
  if (!type) throw new Error("Missing actor type");
  const [actor] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Plant", type: type.id, tags: ["colored"] } });
  if (!actor) throw new Error("Missing actor");
  await run(mcl, locator, { kind: "create", schema: "graph.tag_node_style", input: { tag: "colored", color: "#ff0000" } });
  const graph = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, graph, [String(actor.id)], { x: 0, y: 0 });
  const node = (await projectNodes(mcl, locator, graph, "en")).find((entry) => entry.actorId === String(actor.id));
  expect(node?.style).toMatchObject({ color: "#ff0000", icon: "factory", iconVariant: "silhouette", shape: "none", labelPosition: "below" });
});

test("a node without a shape leaves its icon style and label position automatic unless one was chosen", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const looks: Record<string, Record<string, string>> = {
    automatic: { shape: "none", icon: "factory" },
    saved: { shape: "none", icon: "factory", icon_variant: "outline", label_position: "inside" },
    outlineBelow: { shape: "none", icon: "factory", icon_variant: "outline", label_position: "below" },
    silhouetteInside: { shape: "none", icon: "factory", icon_variant: "silhouette", label_position: "inside" },
    framed: { shape: "rectangle", icon: "factory", icon_variant: "outline", label_position: "inside" },
    tagged: { shape: "rectangle", icon: "factory", icon_variant: "outline", label_position: "inside" },
  };
  const ids: Record<string, string> = {};
  for (const [name, graph] of Object.entries(looks)) {
    const [type] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: name }, domains: ["physical"], graph } });
    const [actor] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name, type: type!.id, tags: name === "tagged" ? ["bare"] : [] } });
    ids[name] = String(actor!.id);
  }
  await run(mcl, locator, { kind: "create", schema: "graph.tag_node_style", input: { tag: "bare", shape: "none" } });
  const page = await ensureGraph(mcl, locator);
  await placeActors(mcl, locator, page, Object.values(ids), { x: 0, y: 0 });
  const nodes = await projectNodes(mcl, locator, page, "en");
  const look = (name: string) => {
    const style = nodes.find((n) => n.actorId === ids[name])!.style;
    return [style.iconVariant, style.labelPosition];
  };
  expect(look("automatic")).toEqual([undefined, undefined]);
  expect(look("saved")).toEqual([undefined, undefined]);
  expect(look("tagged")).toEqual([undefined, undefined]);
  expect(look("outlineBelow")).toEqual(["outline", "below"]);
  expect(look("silhouetteInside")).toEqual(["silhouette", "inside"]);
  expect(look("framed")).toEqual(["outline", "inside"]);
});

test("the legend has one entry per type shown, then the tags, for nodes and edges alike", async () => {
  const s = await setup();
  let nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  let edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
  let legend = await projectLegend(s.mcl, s.locator, nodes, edges, "en");
  expect(legend.map((x) => [x.title, x.items.map((i) => i.label)])).toEqual([["Actors", ["Customer", "Plant"]], ["Tags", ["Domestic customers"]]]);
  // A type entry has the look of the type, a tag entry the look of the tagged node.
  expect(legend[0]!.items[0]).toMatchObject({ color: "#111111", shape: "ellipse" });
  expect(legend[1]!.items[0]).toMatchObject({ color: "#ff0000", shape: "ellipse" });

  await run(s.mcl, s.locator, { kind: "create", schema: "graph.tag_edge_style", input: { tag: "express", name: { en: "Express" }, color: "#0000ff", line_style: "dashed" } });
  const [delivery] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.flow_type", input: { name: { en: "Delivery" }, domain: "physical", graph: { color: "#123456" } } });
  await run(s.mcl, s.locator, { kind: "create", schema: "scflow.flow", input: { source: s.b, destination: s.a, type: delivery.id, tags: ["express"] } });
  edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
  expect([edges[0]!.color, edges[0]!.lineStyle]).toEqual(["#0000ff", "dashed"]);
  nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  legend = await projectLegend(s.mcl, s.locator, nodes, edges, "en");
  expect(legend.map((x) => [x.title, x.items.map((i) => [i.label, i.color])])).toEqual([
    ["Actors", [["Customer", "#111111"], ["Plant", "#3b82f6"]]],
    ["Flows", [["Delivery", "#123456"]]],
    ["Tags", [["Domestic customers", "#ff0000"]]],
    ["Link tags", [["Express", "#0000ff"]]],
  ]);
});

test("a tag style colors a group only when all its flows carry the tag", async () => {
  const s = await setup();
  await run(s.mcl, s.locator, { kind: "create", schema: "graph.tag_edge_style", input: { tag: "express", name: { en: "Express" }, color: "#0000ff" } });
  await run(s.mcl, s.locator, { kind: "create", schema: "scflow.flow", input: { source: s.a, destination: s.b, tags: ["express"] } });
  expect((await projectEdges(s.mcl, s.locator, s.graph, "en"))[0]!.color).toBe("#0000ff");
  await run(s.mcl, s.locator, { kind: "create", schema: "scflow.flow", input: { source: s.b, destination: s.a } });
  expect((await projectEdges(s.mcl, s.locator, s.graph, "en"))[0]!.color).toBeUndefined();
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

async function setupStyledEdges() {
  const s = await setup();
  const [part] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Part" }, domain: "physical" } });
  const [product] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Product" }, domain: "physical" } });
  const [assembly] = await run(s.mcl, s.locator, { kind: "create", schema: "scflow.transformation_type", input: { name: { en: "Assembly" } } });
  const actorNode = (await projectNodes(s.mcl, s.locator, s.graph, "en")).find((node) => node.actorId === s.a);
  if (!actorNode) throw new Error("Missing actor node");
  const container = { nodeId: actorNode.id, actorId: s.a };
  await addItemsToActor(s.mcl, s.locator, s.graph, { itemTypeIds: [String(part.id), String(product.id)] }, container, { x: 10, y: 10 });
  await addTransformationsFromTypes(s.mcl, s.locator, s.graph, [String(assembly.id)], container, { x: 20, y: 20 });
  const nodes = await projectNodes(s.mcl, s.locator, s.graph, "en");
  const items = nodes.filter((node) => node.kind === "held_item");
  const transformation = nodes.find((node) => node.kind === "transformation");
  const otherActor = nodes.find((node) => node.actorId === s.b);
  const [source, target] = items;
  if (!source || !target || !transformation || !otherActor) throw new Error("Missing edge endpoints");
  await createEdge(s.mcl, s.locator, s.graph, source.id, target.id);
  await createEdge(s.mcl, s.locator, s.graph, source.id, transformation.id);
  await createEdge(s.mcl, s.locator, s.graph, transformation.id, target.id);
  await createEdge(s.mcl, s.locator, s.graph, actorNode.id, otherActor.id);
  const [style] = await run(s.mcl, s.locator, { kind: "create", schema: "graph.tag_edge_style", input: { tag: "shared", name: { en: "Shared" }, color: "#0000ff", line_style: "dashed" } });
  for (const schema of ["scflow.flow", "scflow.transformation_line"]) {
    await run(s.mcl, s.locator, { kind: "update", schema, filters: {}, input: { tags: ["shared"] } });
  }
  return { ...s, nodes, styleId: String(style.id) };
}

test("shared edge tag styles apply to transformation_line records", async () => {
  const s = await setupStyledEdges();
  const edges = (await projectEdges(s.mcl, s.locator, s.graph, "en")).filter((edge) => edge.kind === "transformation_line");
  expect(edges.length).toBe(2);
  for (const edge of edges) expect(edge).toMatchObject({ tagStyleId: s.styleId, color: "#0000ff", lineStyle: "dashed" });
});

test("a tag style used by several kinds of edge has one legend entry", async () => {
  const s = await setupStyledEdges();
  const edges = await projectEdges(s.mcl, s.locator, s.graph, "en");
  const legend = await projectLegend(s.mcl, s.locator, s.nodes, edges, "en");
  const sections = legend.filter((section) => section.items.some((item) => item.kind === "edge"));
  expect(sections.map((section) => [section.id, section.items.length])).toEqual([["edge_tags", 1]]);
});
