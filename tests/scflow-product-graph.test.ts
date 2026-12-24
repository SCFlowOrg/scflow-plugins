import { describe, expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { writeRecords } from "./helpers/records";
import { createTestDocument, ensureDefaultScopeType } from "./helpers/runtime";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { GRAPH_SCHEMAS, ensureGraph, findGraph, lineageOf, projectEdges, projectNodes, type LineageModel } from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

/** Held items are named `actor:item`; a transformation makes `outputs` of `inputs`. */
function model(held: string[], flows: [string, string][], transformations: Record<string, [string[], string[]]>): LineageModel {
  return {
    held: held.map((id) => ({ id, item: id.split(":")[1]! })),
    flows: flows.map(([from, to]) => ({ id: `${from}>${to}`, from, to })),
    conversions: [],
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
 * A plant makes a product, and so does a subcontractor, inside its line, from the raw material the plant sends it; the
 * plant also makes another product, and sells the finished one.
 */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    String(((await writeRecords(mcl, locator, { kind: "create", schema, input })).after as any[])[0]!.id);
  const plantType = await create("scflow.actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  const itemType = await create("scflow.item_type", { name: { en: "Part" }, domain: "physical" });
  const assembly = await create("scflow.transformation_type", { name: { en: "Assembly" } });
  await ensureDefaultScopeType(mcl, locator);
  const actor = (name: string, scope?: string) => create("scflow.actor", { name, type: plantType, ...(scope ? { scope } : {}) });
  const [supplier, plant, sub, shop] = [await actor("Supplier"), await actor("Plant"), await actor("Subcontractor"), await actor("Shop")];
  const interior = String((await executeModelAction(mcl, locator, "scflow/create_scope", { name: "Subcontractor", owner_actor: sub })).id);
  const line = await actor("Line", interior);
  const [rm, fg, other] = [await create("scflow.item", { name: "RM", type: itemType }), await create("scflow.item", { name: "FG", type: itemType }), await create("scflow.item", { name: "Other", type: itemType })];
  const hold = (at: string, item: string) => create("scflow.item_at_actor", { actor: at, item });
  const held = {
    supplier: await hold(supplier, rm), plantRm: await hold(plant, rm), plantFg: await hold(plant, fg), plantOther: await hold(plant, other),
    subRm: await hold(sub, rm), subFg: await hold(sub, fg), lineRm: await hold(line, rm), lineFg: await hold(line, fg), shop: await hold(shop, fg),
  };
  const transform = async (name: string, at: string, input: string, outputs: string[]) => {
    const transformation = await create("scflow.transformation", { name, actor: at, type: assembly });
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
  test("shows both ways of making it, the interior inside its owner, and writes no node", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
    const actors = new Map(nodes.filter((n) => n.kind === "actor").map((n) => [n.actorId, n]));
    expect([...actors.keys()].sort()).toEqual([s.supplier, s.plant, s.sub, s.line, s.shop].sort());
    expect(actors.get(s.line)!.parentId).toBe(actors.get(s.sub)!.id);
    expect(nodes.filter((n) => n.kind === "transformation").map((n) => n.label).sort()).toEqual(["Make", "Subcontract"]);
    // The co-product stays out.
    expect(nodes.some((n) => n.itemAtActorId === s.held.plantOther)).toBe(false);
    const x = (heldId: string) => nodes.find((n) => n.itemAtActorId === heldId)!.x;
    expect(x(s.held.supplier)).toBeLessThan(x(s.held.plantRm));
    expect(x(s.held.plantFg)).toBeLessThan(x(s.held.shop));
    const edges = await projectEdges(s.mcl, s.locator, graph, "en", nodes);
    expect(edges.filter((e) => e.kind === "flow")).toHaveLength(6);
    expect(edges.filter((e) => e.kind === "transformation_line")).toHaveLength(4);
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
    await s.create("scflow.demand", { held_item: s.held.shop });
    expect((await boundaries(s, graph)).map((b) => b.missing)).toEqual([false, false]);
    const nodes = await projectNodes(s.mcl, s.locator, graph, "en");
    const links = (await projectEdges(s.mcl, s.locator, graph, "en", nodes)).filter((e) => e.kind === "boundary");
    expect(links).toHaveLength(2);
    expect(links.every((e) => e.lineStyle === "dashed")).toBe(true);
  });

  test("looks upstream or downstream of the places where the product is made", async () => {
    const s = await setup();
    const graph = String((await s.open()).graph);
    const held = async () => (await projectNodes(s.mcl, s.locator, graph, "en")).flatMap((n) => n.itemAtActorId ?? []).sort();
    await executeModelAction(s.mcl, s.locator, "graph/set_product_view", { graph, product_view: "downstream" });
    expect(await held()).toEqual([s.held.lineFg, s.held.subFg, s.held.plantFg, s.held.shop].sort());
    // The raw material is left out, and no branch left out reads as a gap.
    expect(await boundaries(s, graph)).toEqual([{ held: s.held.shop, direction: "out", missing: true }]);
    await executeModelAction(s.mcl, s.locator, "graph/set_product_view", { graph, product_view: "upstream" });
    expect(await held()).toEqual([s.held.supplier, s.held.plantRm, s.held.subRm, s.held.lineRm, s.held.lineFg, s.held.subFg, s.held.plantFg].sort());
  });
});
