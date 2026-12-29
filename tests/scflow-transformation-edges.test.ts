/** How a graph draws a transformation, and what the gestures between held items of one holder do to the model. */
import { describe, expect, test } from "bun:test";
import { createEdge, edgeDrawn, ensureGraph, addItemsToActor, placeActors, projectEdges, projectNodes, resolveContainer, setTransformationNode, withoutJunctions } from "scflow-graph-core";
import { createTestDocument } from "./helpers/runtime";

const lines = (id: string, consumed: number, produced: number) => [
  ...Array.from({ length: consumed }, (_, i) => ({ transformation: id, role: "consumed", held_item: `in${i}` })),
  ...Array.from({ length: produced }, (_, i) => ({ transformation: id, role: "produced", held_item: `out${i}` })),
];

test("edges draw a transformation with inputs and outputs and a single one on either side", () => {
  const all = [...lines("one", 1, 1), ...lines("assembly", 3, 1), ...lines("split", 1, 2), ...lines("both", 2, 2), ...lines("source", 0, 1), ...lines("sink", 2, 0)];
  expect([...edgeDrawn(all)].sort()).toEqual(["assembly", "one", "split"]);
  expect([...edgeDrawn(all, new Set(["one"]))].sort()).toEqual(["assembly", "split"]);
});

/** One plant holding four items, shown in its box. */
async function setup() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<Record<string, any>>;
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, any>[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Good", domain: "physical" });
  const items: string[] = [];
  for (const name of ["Frame", "Wheel", "Bike", "Scrap"]) items.push(String((await exec("scflow/create_item", { name, type: "Good" })).id));
  const plant = await exec("scflow/create_actor", { type: "Site", name: "Plant" });
  const graph = await ensureGraph(mcl, locator);
  const [node] = await placeActors(mcl, locator, graph, [String(plant.id)], { x: 0, y: 0 });
  const container = (await resolveContainer(mcl, locator, graph, node!))!;
  const held = await addItemsToActor(mcl, locator, graph, { itemIds: items }, container, { x: 0, y: 0 });
  const view = async () => {
    const nodes = await projectNodes(mcl, locator, graph, "en");
    return { nodes, edges: await projectEdges(mcl, locator, graph, "en", nodes) };
  };
  const nodeOf = async (index: number) => (await view()).nodes.find((n) => n.heldItemId === held[index])!.id;
  const link = async (from: number, to: number) => createEdge(mcl, locator, graph, await nodeOf(from), await nodeOf(to));
  return { mcl, locator, graph, query, view, link, nodeOf };
}

describe("a link between two held items of one actor", () => {
  test("creates a transformation named after what it produces, then adds inputs to it", async () => {
    const s = await setup();
    await s.link(0, 2);
    expect((await s.query("scflow.transformation")).map((t) => t.name)).toEqual(["Bike"]);
    expect((await s.view()).edges).toHaveLength(1);
    expect((await s.view()).edges[0]!.transformationLineIds).toHaveLength(2);
    await s.link(1, 2);
    expect(await s.query("scflow.transformation")).toHaveLength(1);
    const { nodes, edges } = await s.view();
    const junction = nodes.find((n) => n.kind === "junction")!;
    expect(junction.junctionEdge).toBeUndefined();
    // Two inputs and one output join at the junction, with one arrow, on the output.
    expect(edges.filter((e) => e.target === junction.id && e.noArrow)).toHaveLength(2);
    expect(edges.filter((e) => e.source === junction.id && !e.noArrow)).toHaveLength(1);
    expect(withoutJunctions(nodes, edges).edges).toHaveLength(2);
  });

  test("onto the junction adds an input, from the junction adds an output, and two on both sides make a node", async () => {
    const s = await setup();
    await s.link(0, 2);
    await s.link(1, 2);
    const junction = async () => (await s.view()).nodes.find((n) => n.kind === "junction")!.id;
    await createEdge(s.mcl, s.locator, s.graph, await junction(), await s.nodeOf(3));
    const { nodes, edges } = await s.view();
    expect(nodes.filter((n) => n.kind === "junction")).toHaveLength(0);
    expect(nodes.filter((n) => n.kind === "transformation").map((n) => n.label)).toEqual(["Bike"]);
    expect(edges).toHaveLength(4);
  });

  test("a graph shows a transformation as a node on demand, between its items", async () => {
    const s = await setup();
    await s.link(0, 2);
    const id = String((await s.query("scflow.transformation"))[0]!.id);
    await setTransformationNode(s.mcl, s.locator, s.graph, id, true);
    const shown = await s.view();
    expect(shown.nodes.filter((n) => n.transformationId === id)).toHaveLength(1);
    expect(shown.edges).toHaveLength(2);
    await setTransformationNode(s.mcl, s.locator, s.graph, id, false);
    expect((await s.view()).edges).toHaveLength(1);
  });
});
