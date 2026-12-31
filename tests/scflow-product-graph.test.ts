import { describe, expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { GRAPH_SCHEMAS, ensureGraph, bomTree, createEdge, findGraph, graphTargetOf, lineageOf, projectEdges, projectNodes, type LineageModel } from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

/** Held items are named `actor:item`; a transformation makes `outputs` of `inputs`. */
function model(held: string[], flows: [string, string][], transformations: Record<string, [string[], string[]]>): LineageModel {
  return {
    held: held.map((id) => ({ id, item: id.split(":")[1]! })),
    flows: flows.map(([from, to]) => ({ id: `${from}>${to}`, from, to })),
    lines: Object.entries(transformations).flatMap(([transformation, [inputs, outputs]]) => [
      ...inputs.map((h) => ({ id: `${transformation}<${h}`, transformation, role: "consumed" as const, held: h })),
      ...outputs.map((h) => ({ id: `${transformation}>${h}`, transformation, role: "produced" as const, held: h })),
    ]),
    domainOf: (item) => (item === "order" ? "information" : "physical"),
  };
}

describe("lineage of a product", () => {
  // RM is made into FG and a co-product, and also sent to a lab; FG goes into a kit with a box.
  const sample = model(
    ["sup:rm", "plant:rm", "lab:rm", "plant:fg", "plant:co", "plant:order", "shop:fg", "packer:fg", "packer:box", "packer:kit"],
    [["sup:rm", "plant:rm"], ["sup:rm", "lab:rm"], ["plant:fg", "shop:fg"], ["plant:fg", "packer:fg"]],
    { make: [["plant:rm", "plant:order"], ["plant:fg", "plant:co"]], pack: [["packer:fg", "packer:box"], ["packer:kit"]] },
  );

  test("upstream holds what goes into it, downstream what it becomes, and neither turns sideways", () => {
    const lineage = lineageOf(sample, ["fg"]);
    expect([...lineage.held].sort()).toEqual(["packer:fg", "packer:kit", "plant:fg", "plant:rm", "shop:fg", "sup:rm"]);
    expect([...lineage.transformations].sort()).toEqual(["make", "pack"]);
    expect(lineage.flows.has("sup:rm>lab:rm")).toBe(false);
    expect(lineage.lines.has("make>plant:co")).toBe(false);
    expect(lineage.lines.has("pack<packer:box")).toBe(false);
  });

  test("an item of another domain stays out", () => {
    expect(lineageOf(sample, ["fg"]).held.has("plant:order")).toBe(false);
  });
});

/**
 * A plant makes a product, and so does the line of a subcontractor, from the raw material the plant sends the
 * subcontractor; the plant also makes another product, and sells the finished one.
 */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    String(((await writeRecords(mcl, locator, { kind: "create", schema, input })).after as any[])[0]!.id);
  const plantType = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const itemType = await create("scflow.item_type", { name: { en: "Part" }, domain: "physical" });
  const assembly = await create("scflow.transformation_type", { name: { en: "Assembly" } });
  const actor = (name: string) => create("scflow.actor", { name, type: plantType });
  const [supplier, plant, sub, shop] = [await actor("Supplier"), await actor("Plant"), await actor("Subcontractor"), await actor("Shop")];
  const line = await actor("Line");
  const [rm, fg, other] = [await create("scflow.item", { name: "RM", type: itemType }), await create("scflow.item", { name: "FG", type: itemType }), await create("scflow.item", { name: "Other", type: itemType })];
  const hold = (at: string, item: string) => create("scflow.held_item", { holder: at, item });
  const held = {
    supplier: await hold(supplier, rm), plantRm: await hold(plant, rm), plantFg: await hold(plant, fg), plantOther: await hold(plant, other),
    subRm: await hold(sub, rm), subFg: await hold(sub, fg), lineRm: await hold(line, rm), lineFg: await hold(line, fg), shop: await hold(shop, fg),
  };
  const transform = async (name: string, at: string, input: string, outputs: string[]) => {
    const transformation = await create("scflow.transformation", { name, holder: at, type: assembly });
    await executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation, role: "consumed", held_item: input });
    for (const output of outputs) await executeModelAction(mcl, locator, "scflow/connect_transformation_line", { transformation, role: "produced", held_item: output });
    return transformation;
  };
  await transform("Make", plant, held.plantRm, [held.plantFg, held.plantOther]);
  await transform("Subcontract", line, held.lineRm, [held.lineFg]);
  const flow = (from: string, to: string) => create("scflow.flow", { from_held_item: from, to_held_item: to });
  await flow(held.supplier, held.plantRm);
  await flow(held.plantRm, held.subRm);
  await flow(held.subRm, held.lineRm);
  await flow(held.lineFg, held.subFg);
  await flow(held.subFg, held.plantFg);
  await flow(held.plantFg, held.shop);
  const rows = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as any[];
  const open = () => executeModelAction(mcl, locator, "graph/ensure_graph", { view_key: "graph:2", name: "Graph", items: [fg] });
  return { mcl, locator, create, hold, flow, rows, open, plantType, supplier, plant, sub, line, shop, rm, fg, held };
}

describe("graph of a product", () => {
  test("shows both ways of making it, no actor inside another, and writes no node", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
    const actors = new Map(nodes.filter((n) => n.kind === "actor").map((n) => [n.actorId, n]));
    expect([...actors.keys()].sort()).toEqual([s.supplier, s.plant, s.sub, s.line, s.shop].sort());
    expect(actors.get(s.line)!.parentId).toBeUndefined();
    // Each has one input: both are edges, joined at a junction.
    expect(nodes.filter((n) => n.kind === "transformation")).toHaveLength(0);
    expect(nodes.filter((n) => n.kind === "junction")).toHaveLength(2);
    // The co-product stays out.
    expect(nodes.some((n) => n.heldItemId === s.held.plantOther)).toBe(false);
    const x = (heldId: string) => nodes.find((n) => n.heldItemId === heldId)!.x;
    expect(x(s.held.supplier)).toBeLessThan(x(s.held.plantRm));
    expect(x(s.held.plantFg)).toBeLessThan(x(s.held.shop));
    const edges = await projectEdges(s.mcl, s.locator, graph, "en", nodes);
    expect(edges.filter((e) => e.kind === "flow")).toHaveLength(6);
    expect(edges.filter((e) => e.kind === "transformation_line")).toHaveLength(3);
    expect(await s.rows("graph.graph_node")).toHaveLength(0);
  });

  test("follows the model", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    const market = await s.create("scflow.actor", { name: "Market", type: s.plantType });
    await s.flow(s.held.shop, await s.hold(market, s.fg));
    expect((await projectNodes(s.mcl, s.locator, graph, "en")).some((n) => n.actorId === market)).toBe(true);
    expect(await s.rows("graph.graph_node")).toHaveLength(0);
  });

  test("is not the graph of the document, and its content cannot be written", async () => {
    const s = await setup();
    const product = String((await s.open()).graph);
    expect(await findGraph(s.mcl, s.locator)).toBeNull();
    const whole = await ensureGraph(s.mcl, s.locator);
    expect(whole).not.toBe(product);
    expect(await findGraph(s.mcl, s.locator)).toBe(whole);
    await expect(executeModelAction(s.mcl, s.locator, "graph/show", { graph: product, actors: [s.shop] })).rejects.toThrow("computed");
  });

  const boundaries = async (s: Awaited<ReturnType<typeof setup>>, graph: string) =>
    (await projectNodes(s.mcl, s.locator, graph, "en")).filter((n) => n.kind === "boundary")
      .map((n) => ({ held: n.boundaryOf!.split(":")[2]!, direction: n.direction, missing: n.missing }));

  test("marks what nothing brings in or takes out, until a source or a demand says so", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    expect(await boundaries(s, graph)).toEqual(expect.arrayContaining([
      { held: s.held.supplier, direction: "in", missing: true },
      { held: s.held.shop, direction: "out", missing: true },
    ]));
    expect(await boundaries(s, graph)).toHaveLength(2);
    await s.create("scflow.source", { held_item: s.held.supplier });
    const demand = await s.create("scflow.demand", { held_item: s.held.shop });
    expect((await boundaries(s, graph)).map((b) => b.missing)).toEqual([false, false]);
    // A note on a demand is shown on its mark.
    expect(await graphTargetOf(s.mcl, s.locator, graph, demand)).toMatchObject({ type: "node" });
    const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
    const links = (await projectEdges(s.mcl, s.locator, graph, "en", nodes)).filter((e) => e.kind === "boundary");
    expect(links).toHaveLength(2);
    expect(links.every((e) => e.lineStyle === "dashed")).toBe(true);
  });

  test("looks upstream or downstream of the places where the product is made", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    const held = async () => (await projectNodes(s.mcl, s.locator, graph, "en")).flatMap((n) => n.heldItemId ?? []).sort();
    await executeModelAction(s.mcl, s.locator, "graph/set_product_view", { graph, product_view: "downstream" });
    expect(await held()).toEqual([s.held.lineFg, s.held.subFg, s.held.plantFg, s.held.shop].sort());
    // The raw material is left out, and no branch left out reads as a gap.
    expect(await boundaries(s, graph)).toEqual([{ held: s.held.shop, direction: "out", missing: true }]);
    await executeModelAction(s.mcl, s.locator, "graph/set_product_view", { graph, product_view: "upstream" });
    expect(await held()).toEqual([s.held.supplier, s.held.plantRm, s.held.subRm, s.held.lineRm, s.held.lineFg, s.held.subFg, s.held.plantFg].sort());
  });
});

test("as a bill of materials, lists each component under its parent with who makes it, and takes no gesture", async () => {
  const s = await setup();
  const graph = String((await s.open()).graph);
  await executeModelAction(s.mcl, s.locator, "graph/set_product_layout", { graph, product_layout: "bom" });
  const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
  // Made by the plant and by the line from the same component: one branch. The raw material comes from the supplier.
  expect(nodes.map((n) => n.label)).toEqual(["FG\nPlant, Line", "RM\nSupplier"]);
  expect(nodes[1]!.y).toBeGreaterThan(nodes[0]!.y);
  const edges = await projectEdges(s.mcl, s.locator, graph, "en", nodes);
  expect(edges.map((e) => [e.source, e.target, e.lineStyle])).toEqual([[nodes[0]!.id, nodes[1]!.id, "dashed"]]);
  expect(await createEdge(s.mcl, s.locator, graph, nodes[1]!.id, nodes[0]!.id)).toEqual([]);
});

test("a bill of materials repeats a shared component, splits variants, takes what a route makes and stops on a loop", () => {
  const at = (id: string) => ({ id, holder: id.split(":")[0]!, item: id.split(":")[1]! });
  const line = (transformation: string, role: "consumed" | "produced", held: string) => ({ transformation, role, held });
  const tree = bomTree({
    held: ["plant:bike", "plant:wheel", "plant:frame", "plant:steel", "workshop:wheel", "workshop:steel", "truck:frame", "truck:steel", "workshop:rim", "plant:bike2"].map(at),
    flows: [{ from: "workshop:wheel", to: "plant:wheel" }, { from: "truck:frame", to: "plant:frame" }],
    lines: [
      line("assemble", "consumed", "plant:wheel"), line("assemble", "consumed", "plant:frame"), line("assemble", "produced", "plant:bike"),
      line("lace", "consumed", "workshop:steel"), line("lace", "produced", "workshop:wheel"),
      line("press", "consumed", "workshop:rim"), line("press", "produced", "workshop:wheel"),
      line("weld", "consumed", "truck:steel"), line("weld", "produced", "truck:frame"),
    ],
    listed: () => true,
  }, ["bike"]);
  expect(tree.map((n) => [n.key, n.holders.join(), n.elsewhere === true])).toEqual([
    ["bike", "plant", false],
    ["bike/wheel", "", true],
    ["bike/wheel/~0", "workshop", false],
    ["bike/wheel/~0/steel", "workshop", false],
    ["bike/wheel/~1", "workshop", false],
    ["bike/wheel/~1/rim", "workshop", false],
    ["bike/frame", "truck", true],
    ["bike/frame/steel", "truck", false],
  ]);
  const loop = bomTree({
    held: ["a:x", "a:y"].map(at),
    flows: [],
    lines: [line("t", "consumed", "a:y"), line("t", "produced", "a:x"), line("u", "consumed", "a:x"), line("u", "produced", "a:y")],
    listed: () => true,
  }, ["x"]);
  expect(loop.map((n) => n.key)).toEqual(["x", "x/y", "x/y/x"]);
});

