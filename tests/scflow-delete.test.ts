import { expect, test } from "bun:test";
import { createScflowTestRuntime, withDefaultItem } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addItemsToActor, createEdge, createActorsFromTypes, createTypeFromPalette, ensureGraph, deleteTargets, impactLines, inspectDelete, projectEdges, projectNodes, removeNodes, resolveContainer, targetsFromGraph, targetsFromSelection } from "scflow-graph-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";

async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  const graph = await ensureGraph(core.mcl, locator);
  const [a, b] = await createActorsFromTypes(core.mcl, locator, graph, [type, type], { x: 0, y: 0 });
  await executeModelAction(core.mcl, locator, "scflow/create_flow", await withDefaultItem(core.mcl, locator, { source: a, destination: b }));
  return { core, locator, query, a: a!, b: b! };
}

test("deleting an actor reports and removes its flow", async () => {
  const { core, locator, query, a } = await setup("delete-actor");
  try {
    const impact = await inspectDelete(core.mcl, locator, [{ schema: "actor", ref: a }]);
    // The actor holds the item of its flow, which goes with it.
    expect(impactLines(impact)).toEqual([{ key: "delete.impact.flows", count: 1 }, { key: "delete.impact.heldItems", count: 1 }]);
    await deleteTargets(core.mcl, locator, [{ schema: "flow", ref: String((await query("scflow.flow"))[0]!.id) }, { schema: "actor", ref: a }]);
    expect(await query("scflow.flow")).toHaveLength(0);
    expect((await query("scflow.actor")).map((r) => r.id)).not.toContain(a);
  } finally { void core; }
});

test("a held item selected with its item deletes the presence only", () => {
  expect(targetsFromSelection([{ kind: "core-plugin:item", ids: ["i"] }, { kind: "core-plugin:held_item", ids: ["h"] }])).toEqual([{ schema: "held_item", ref: "h" }]);
});

/** An actor where a part becomes a product: one transformation, drawn as an edge. */
async function stepSetup(area: string) {
  const s = await setup(area);
  const graph = await ensureGraph(s.core.mcl, s.locator);
  const actorNode = (await projectNodes(s.core.mcl, s.locator, graph, "en")).find((n) => n.actorId === s.a);
  if (!actorNode) throw new Error("Actor node missing");
  const container = await resolveContainer(s.core.mcl, s.locator, graph, actorNode.id);
  if (!container) throw new Error("Actor container missing");
  const types = [await createTypeFromPalette(s.core.mcl, s.locator, "item_type", "en"), await createTypeFromPalette(s.core.mcl, s.locator, "item_type", "en")];
  await addItemsToActor(s.core.mcl, s.locator, graph, { itemTypeIds: types }, container, { x: 0, y: 0 });
  const [from, to] = (await projectNodes(s.core.mcl, s.locator, graph, "en")).filter((n) => n.heldItemId && n.parentId === actorNode.id).slice(-2);
  if (!from || !to) throw new Error("Item nodes missing");
  const edgeIds = await createEdge(s.core.mcl, s.locator, graph, from.id, to.id);
  const nodes = await projectNodes(s.core.mcl, s.locator, graph, "en");
  const edges = await projectEdges(s.core.mcl, s.locator, graph, "en");
  const edge = edges.find((e) => e.kind === "transformation_line");
  if (!edge?.transformationLineId) throw new Error("Transformation edge missing");
  return { ...s, graph, nodes, edges, edgeIds, lineId: edge.transformationLineId };
}

test("deleting the edge of a transformation removes its line, and the transformation left without input", async () => {
  const s = await stepSetup("delete-line");
  const targets = targetsFromGraph(s.nodes, s.edges, [], s.edgeIds);
  expect(targets).toEqual([{ schema: "transformation_line", ref: s.lineId }]);
  const before = { items: (await s.query("scflow.item")).length, held: (await s.query("scflow.held_item")).length };
  await deleteTargets(s.core.mcl, s.locator, targets);
  expect(await s.query("scflow.transformation")).toHaveLength(0);
  expect(await s.query("scflow.transformation_line")).toHaveLength(0);
  expect(await s.query("scflow.item")).toHaveLength(before.items);
  expect(await s.query("scflow.held_item")).toHaveLength(before.held);
  expect(await s.query("scflow.actor")).toHaveLength(2);
});

test("an edge of a transformation leaves a graph with its item box only, and the transformation stays", async () => {
  const s = await stepSetup("delete-line-graph-only");
  await removeNodes(s.core.mcl, s.locator, s.graph, [s.edges.find((e) => e.kind === "transformation_line")!.source]);
  expect(await s.query("scflow.transformation_line")).toHaveLength(2);
  expect((await projectEdges(s.core.mcl, s.locator, s.graph, "en")).filter((e) => e.kind === "transformation_line")).toHaveLength(0);
});
