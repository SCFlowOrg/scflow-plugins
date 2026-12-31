import { describe, expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, edgeTargetOf, ensureGraph, geometryWrites, groupByTags, groupTagsOf, placeActors, projectShown, showEntities, targetsFromGraph } from "scflow-graph-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

/** Factories and customers, every one of them holding the same product; no flow yet. */
async function setup() {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    String(((await writeRecords(mcl, locator, { kind: "create", schema: `scflow.${schema}`, input })).after as { id: string }[])[0]!.id);
  const siteType = await create("actor_type", { name: { en: "Site" }, domains: ["physical"] });
  const goods = await create("item_type", { name: { en: "Goods" }, domain: "physical" });
  const product = await create("item", { name: "Product", type: goods });
  const actors: Record<string, string> = {}, held: Record<string, string> = {};
  const actor = async (name: string, tags: string[]) => {
    actors[name] = await create("actor", { name, type: siteType, tags });
    held[name] = await create("held_item", { holder: actors[name], item: product });
  };
  for (const name of ["F1", "F2"]) await actor(name, ["factory"]);
  for (const name of ["C1", "C2"]) await actor(name, ["customer"]);
  await actor("W", []);
  const flows: Record<string, string> = {};
  const link = async (from: string, to: string, more: Record<string, unknown> = {}) => {
    flows[`${from}>${to}`] = await create("flow", { from_held_item: held[from], to_held_item: held[to], ...more });
  };
  const graph = await ensureGraph(mcl, locator);
  const group = (tag: string, grouped = true) => executeModelAction(mcl, locator, "graph/set_tag_grouping", { graph, tag, grouped });
  const draw = async () => {
    await placeActors(mcl, locator, graph, Object.values(actors), { x: 100, y: 100 });
    const drawing = await projectShown(mcl, locator, graph, "en");
    const grouped = await groupByTags(mcl, locator, graph, drawing, "en");
    const nameOf = (id: string): string => {
      const box = grouped.boxes.find((entry) => entry.id === id);
      if (box) return `[${box.tag}]`;
      const node = drawing.nodes.find((entry) => entry.id === id)!;
      return node.kind === "actor" ? node.label : `${nameOf(node.parentId!)}.${node.label}`;
    };
    return { ...grouped, drawing, links: grouped.edges.map((edge) => `${nameOf(edge.source)}>${nameOf(edge.target)}`).sort() };
  };
  return { mcl, locator, graph, product, create, actors, held, flows, link, group, draw };
}

describe("grouping by tag", () => {
  test("the marked tags are kept on the graph in the order they were marked", async () => {
    const s = await setup();
    await s.group("factory");
    await s.group("customer");
    await s.group("factory");
    expect(await groupTagsOf(s.mcl, s.locator, s.graph)).toEqual(["factory", "customer"]);
    await s.group("factory", false);
    expect(await groupTagsOf(s.mcl, s.locator, s.graph)).toEqual(["customer"]);
  });

  test("an edge every member has is drawn once, to the box", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.link("F2", "W");
    await s.group("factory");
    const drawn = await s.draw();
    expect(drawn.boxes.map((box) => [box.tag, box.memberIds.length])).toEqual([["factory", 2]]);
    expect(drawn.links).toEqual(["[factory]>W"]);
    const [edge] = drawn.edges;
    expect(edge).toMatchObject({ merged: true, kind: "flow_group" });
    expect([...edge!.flowIds!].sort()).toEqual([s.flows["F1>W"]!, s.flows["F2>W"]!].sort());
    expect(edge!.recordId).toBeUndefined();
    expect(edge!.label).toContain("×2");
    expect(targetsFromGraph([], drawn.edges, [], [edge!.id]).map((target) => target.ref).sort()).toEqual([s.flows["F1>W"]!, s.flows["F2>W"]!].sort());
  });

  test("two groups linked in full get one edge", async () => {
    const s = await setup();
    for (const from of ["F1", "F2"]) for (const to of ["C1", "C2"]) await s.link(from, to);
    await s.group("factory");
    await s.group("customer");
    expect((await s.draw()).links).toEqual(["[factory]>[customer]"]);
  });

  test("a member linked to a whole group gets one edge to its box, the rest stays on the members", async () => {
    const s = await setup();
    await s.link("F1", "C1");
    await s.link("F1", "C2");
    await s.link("F2", "C1");
    await s.group("factory");
    await s.group("customer");
    expect((await s.draw()).links).toEqual(["F1>[customer]", "F2>C1"]);
  });

  test("shaping a merged edge shapes every edge it stands for", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.link("F2", "W");
    await s.group("factory");
    const shape = async (input: Record<string, unknown>) => {
      const [edge] = (await s.draw()).edges;
      for (const write of geometryWrites(edge!, input)) await executeModelAction(s.mcl, s.locator, "graph/shape_edge", { graph: s.graph, ...edgeTargetOf(write.edge), ...write.input });
    };
    const drawn = async () => (await s.draw()).edges[0]!;
    expect((await drawn()).shaped).toBeUndefined();

    await shape({ gap: 12 });
    expect(await drawn()).toMatchObject({ gap: 12 });
    expect((await drawn()).shaped).toBeUndefined();

    await shape({ routing: "curved" });
    await shape({ curve_distance: 70 });
    expect(await drawn()).toMatchObject({ routing: "curved", curveDistance: 70, shaped: true });
    await s.group("factory", false);
    expect((await s.draw()).edges.map((edge) => [edge.routing, edge.curveDistance, edge.gap])).toEqual([["curved", 70, 12], ["curved", 70, 12]]);

    await s.group("factory");
    await shape({ routing: "auto" });
    expect((await drawn()).shaped).toBeUndefined();
  });

  test("an edge may show the description of its flows in place of the label of the graph", async () => {
    const s = await setup();
    await s.link("F1", "W", { description: { en: "## **Daily** delivery\nby truck" } });
    await s.link("F2", "W", { description: { en: "Daily delivery" } });
    await s.group("factory");
    const label = async () => (await s.draw()).edges[0]!.label;
    const choose = async (label_content: string) => {
      for (const write of geometryWrites((await s.draw()).edges[0]!, { label_content })) await executeModelAction(s.mcl, s.locator, "graph/shape_edge", { graph: s.graph, ...edgeTargetOf(write.edge), ...write.input });
    };
    await choose("description");
    expect(await label()).toContain("Daily delivery");
    expect(await label()).toContain("×2");
    await s.group("factory", false);
    expect((await s.draw()).edges.map((edge) => edge.label.includes("Daily delivery"))).toEqual([true, true]);
    await s.group("factory");
    await writeRecords(s.mcl, s.locator, { kind: "update", schema: "scflow.flow", filters: { id: s.flows["F2>W"]! }, input: { description: { en: "Weekly" } } });
    expect(await label()).not.toContain("delivery");
    await choose("graph");
    expect(await label()).toContain("Product");
  });

  test("an edge only some members have stays on them", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.group("factory");
    expect((await s.draw()).links).toEqual(["F1>W"]);
  });

  test("never merges opposite directions", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.link("W", "F2");
    await s.group("factory");
    expect((await s.draw()).links).toEqual(["F1>W", "W>F2"]);
  });

  test("an edge from inside an open actor counts for the actor, and nothing of its content is lost", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.link("F2", "W");
    await s.group("factory");
    await placeActors(s.mcl, s.locator, s.graph, Object.values(s.actors), { x: 100, y: 100 });
    // The item of each factory, shown in its node: the flows now start inside the factories.
    await showEntities(s.mcl, s.locator, s.graph, { items: [s.actors.F1!, s.actors.F2!].map((actor) => ({ actor, item: s.product })) });
    const drawn = await s.draw();
    expect(drawn.drawing.nodes.filter((node) => node.kind === "held_item")).toHaveLength(2);
    expect(drawn.links).toEqual(["[factory]>W"]);
    for (const node of drawn.drawing.nodes) if (node.parentId) expect(drawn.drawing.nodes.some((other) => other.id === node.parentId)).toBe(true);
  });

  test("the first grouping tag marked wins, and one node alone makes no box", async () => {
    const s = await setup();
    await writeRecords(s.mcl, s.locator, { kind: "update", schema: "scflow.actor", filters: { id: s.actors.F1! }, input: { tags: ["customer", "factory"] } });
    await s.group("factory");
    await s.group("customer");
    const drawn = await s.draw();
    expect(drawn.boxes.map((box) => [box.tag, box.memberIds.length]).sort()).toEqual([["customer", 2], ["factory", 2]]);
  });

  test("placement and arrange keep the members of a group in neighbouring rows", async () => {
    const s = await setup();
    await s.group("factory");
    await s.group("customer");
    const order = [s.actors.F1!, s.actors.C1!, s.actors.F2!, s.actors.C2!];
    await placeActors(s.mcl, s.locator, s.graph, order, { x: 100, y: 100 });
    const rows = async () => (await projectShown(s.mcl, s.locator, s.graph, "en")).nodes
      .filter((node) => ["F1", "F2", "C1", "C2"].includes(node.label)).sort((a, b) => a.y - b.y).map((node) => node.label[0]).join("");
    await executeModelAction(s.mcl, s.locator, "graph/arrange", { graph: s.graph });
    expect(["FFCC", "CCFF"]).toContain(await rows());
  });

  test("without a marked tag the drawing is untouched", async () => {
    const s = await setup();
    await s.link("F1", "W");
    await s.link("F2", "W");
    const drawn = await s.draw();
    expect(drawn.boxes).toEqual([]);
    expect(drawn.links).toEqual(["F1>W", "F2>W"]);
  });
});

test("a flow type chooses what the labels of its edges show, grouped or not", async () => {
  const s = await setup();
  const type = await s.create("flow_type", { name: { en: "Delivery" }, domain: "physical" });
  await s.link("F1", "W", { type, description: { en: "Daily" } });
  await s.link("F2", "W", { type, description: { en: "Daily" } });
  const labels = async () => (await s.draw()).edges.map((edge) => edge.label);
  await executeModelAction(s.mcl, s.locator, "graph/style_flow_type", { type, label_content: "description" });
  expect((await labels()).every((label) => label.includes("Daily"))).toBe(true);
  await s.group("factory");
  expect(await labels()).toEqual([expect.stringContaining("Daily")]);
  await executeModelAction(s.mcl, s.locator, "graph/set_edge_labels", { graph: s.graph, flow_labels: "none" });
  expect((await labels())[0]).not.toContain("Daily");
});
