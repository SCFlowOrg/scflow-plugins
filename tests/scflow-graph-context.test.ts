import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, containerOf, ensureGraph, setGraphContext, graphContext, graphPaletteContext, placeActors, addScopeLanes, projectNodes, refId, snapshotModel, addCreatedToGraph, createChildActorsFromTypes } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

async function fixture(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const run = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Record<string, unknown>[];
  const create = async (schema: string, input: Record<string, unknown>) => {
    const [row] = await run({ kind: "create", schema, input });
    if (!row) throw new Error(`Missing ${schema}`);
    return String(row.id);
  };
  const type = await create("scflow.actor_type", { name: { en: "Site" }, domains: ["physical"] });
  const macro = await create("scflow.scope", { name: { en: "Region" } });
  const parent = await create("scflow.actor", { name: "Factory", type, scope: macro });
  // The Workshop lane sits in the interior of the factory, where its workshop is.
  const interior = await create("scflow.scope", { name: { en: "Factory interior" }, owner_actor: parent });
  const micro = await create("scflow.scope", { name: { en: "Workshop" }, parent_scope: interior });
  const child = await create("scflow.actor", { name: "Workshop", type, scope: micro });
  const grandchild = await create("scflow.actor", { name: "Machine", type, inside: child });
  const outside = await create("scflow.actor", { name: "Supplier", type });
  const graph = await ensureGraph(core.mcl, locator, "Detail", "left-to-right", "graph:2");
  return { core, locator, run, create, type, macro, micro, parent, child, grandchild, outside, graph };
}

test("context palettes include descendants and held items, not unrelated actors, and persist independently", async () => {
  const f = await fixture("context-palettes");
  const itemType = await f.create("scflow.item_type", { name: { en: "Material" }, domain: "physical" });
  const item = await f.create("scflow.item", { name: "Steel", type: itemType });
  await f.create("scflow.item_at_actor", { actor: f.child, item });
  await setGraphContext(f.core.mcl, f.locator, f.graph, f.parent, false);
  const mask = await graphPaletteContext(f.core.mcl, f.locator, f.graph);
  expect(mask?.actors).toEqual(new Set([f.child, f.grandchild]));
  expect(mask?.items).toEqual(new Set([item]));
  expect(mask?.scopes.has(f.macro)).toBe(true);
  const first = await ensureGraph(f.core.mcl, f.locator, "Macro", "left-to-right", "graph:1");
  expect(await graphPaletteContext(f.core.mcl, f.locator, first)).toBeUndefined();
  await f.core.loadDocument("doc", await f.core.saveDocument("doc"));
  expect((await graphContext(f.core.mcl, f.locator, f.graph)).actorId).toBe(f.parent);
  await f.core.disposeDocument("doc");
});

test("external partners are optional and only crossing flows add them to palettes", async () => {
  const f = await fixture("context-external");
  await f.create("scflow.flow", { source: f.outside, destination: f.parent });
  await setGraphContext(f.core.mcl, f.locator, f.graph, f.parent, false);
  expect((await graphPaletteContext(f.core.mcl, f.locator, f.graph))?.actors.has(f.outside)).toBe(false);
  await setGraphContext(f.core.mcl, f.locator, f.graph, f.parent, true);
  expect((await graphPaletteContext(f.core.mcl, f.locator, f.graph))?.actors.has(f.outside)).toBe(true);
  expect(await projectNodes(f.core.mcl, f.locator, f.graph, "en")).toHaveLength(0);
  await f.core.disposeDocument("doc");
});

test("nearest visible ancestor lane wins without changing the actor scope, including later lane drops", async () => {
  const f = await fixture("context-inherited-lanes");
  await placeActors(f.core.mcl, f.locator, f.graph, [f.child], { x: 100, y: 100 });
  const [macroLane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.macro], { x: 0, y: 0 });
  expect((await projectNodes(f.core.mcl, f.locator, f.graph, "en"))[0]?.laneId).toBe(macroLane);
  const [microLane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.micro], { x: 0, y: 220 });
  expect((await projectNodes(f.core.mcl, f.locator, f.graph, "en"))[0]?.laneId).toBe(microLane);
  const [actor] = await f.run({ kind: "query", schema: "scflow.actor", filters: { id: f.child } });
  expect(refId(actor?.scope)).toBe(f.micro);
  await f.core.disposeDocument("doc");
});

test("context drops create children with the explicitly chosen lane scope", async () => {
  const f = await fixture("context-child-drop");
  const [lane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.micro], { x: 0, y: 0 });
  const [id] = await createChildActorsFromTypes(f.core.mcl, f.locator, f.graph, [f.type], { actorId: f.parent, nodeId: "" }, { x: 100, y: 100 }, { laneId: lane });
  const [actor] = await f.run({ kind: "query", schema: "scflow.actor", filters: { id } });
  expect(containerOf(await f.run({ kind: "query", schema: "scflow.actor" }), await f.run({ kind: "query", schema: "scflow.scope" })).get(String(actor?.id))).toBe(f.parent);
  expect(refId(actor?.scope)).toBe(f.micro);
  expect((await projectNodes(f.core.mcl, f.locator, f.graph, "en"))[0]?.laneId).toBe(lane);
  await f.core.disposeDocument("doc");
});

test("AI follow-up places only actors belonging to the context in inherited lanes", async () => {
  const f = await fixture("context-ai-followup");
  await setGraphContext(f.core.mcl, f.locator, f.graph, f.parent, false);
  const [lane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.macro], { x: 0, y: 0 });
  const before = await snapshotModel(f.core.mcl, f.locator);
  const inside = await f.create("scflow.actor", { name: "New workshop", type: f.type, inside: f.parent });
  await f.create("scflow.actor", { name: "Other factory", type: f.type });
  await addCreatedToGraph(f.core.mcl, f.locator, f.graph, before);
  const nodes = await projectNodes(f.core.mcl, f.locator, f.graph, "en");
  expect(nodes.map((node) => node.actorId)).toEqual([inside]);
  expect(nodes[0]?.laneId).toBe(lane);
  await f.core.disposeDocument("doc");
});