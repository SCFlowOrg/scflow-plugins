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
  expect(targetsFromSelection([{ kind: "core-plugin:item", ids: ["i"] }, { kind: "core-plugin:item_at_actor", ids: ["h"] }])).toEqual([{ schema: "item_at_actor", ref: "h" }]);
});

async function conversionSetup(area: string) {
  const s = await setup(area);
  const graph = await ensureGraph(s.core.mcl, s.locator);
  const actorNode = (await projectNodes(s.core.mcl, s.locator, graph, "en")).find((n) => n.actorId === s.a);
  if (!actorNode) throw new Error("Actor node missing");
  const container = await resolveContainer(s.core.mcl, s.locator, graph, actorNode.id);
  if (!container) throw new Error("Actor container missing");
  const type = await createTypeFromPalette(s.core.mcl, s.locator, "item_type", "en");
  await addItemsToActor(s.core.mcl, s.locator, graph, { itemTypeIds: [type, type] }, container, { x: 0, y: 0 });
  const nodes = await projectNodes(s.core.mcl, s.locator, graph, "en");
  const [from, to] = nodes.filter((n) => n.itemAtActorId);
  if (!from || !to) throw new Error("Item nodes missing");
  const edgeIds = await createEdge(s.core.mcl, s.locator, graph, from.id, to.id);
  const edges = await projectEdges(s.core.mcl, s.locator, graph, "en");
  const edge = edges.find((e) => e.kind === "conversion");
  if (!edge?.conversionId) throw new Error("Conversion edge missing");
  return { ...s, graph, nodes, edges, edgeIds, conversionId: edge.conversionId };
}

test("deleting a conversion arrow resolves and deletes its model entity without deleting items or actors", async () => {
  const s = await conversionSetup("delete-conversion-model");
  const targets = targetsFromGraph(s.nodes, s.edges, [], s.edgeIds);
  expect(targets).toEqual([{ schema: "conversion", ref: s.conversionId }]);
  expect(targetsFromSelection([{ kind: "core-plugin:conversion", ids: [s.conversionId] }])).toEqual(targets);
  const impact = await inspectDelete(s.core.mcl, s.locator, targets);
  expect(impact.targets.map((t) => t.id)).toEqual([s.conversionId]);
  const before = { items: (await s.query("scflow.item")).length, held: (await s.query("scflow.item_at_actor")).length };
  await deleteTargets(s.core.mcl, s.locator, targets);
  expect(await s.query("scflow.conversion")).toHaveLength(0);
  expect(await s.query("scflow.item")).toHaveLength(before.items);
  expect(await s.query("scflow.item_at_actor")).toHaveLength(before.held);
  expect(await s.query("scflow.actor")).toHaveLength(2);
  expect((await projectEdges(s.core.mcl, s.locator, s.graph, "en")).filter((e) => e.kind === "conversion")).toHaveLength(0);
});

test("a conversion arrow leaves a graph with its item box only, and the conversion stays", async () => {
  const s = await conversionSetup("delete-conversion-graph-only");
  await removeNodes(s.core.mcl, s.locator, s.graph, [s.edges.find((e) => e.kind === "conversion")!.source]);
  expect((await s.query("scflow.conversion")).map((c) => c.id)).toEqual([s.conversionId]);
  expect((await projectEdges(s.core.mcl, s.locator, s.graph, "en")).filter((e) => e.kind === "conversion")).toHaveLength(0);
});
