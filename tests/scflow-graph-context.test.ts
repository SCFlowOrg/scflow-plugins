import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, containerOf, ensureGraph, setGraphScope, graphContext, graphPaletteContext, placeActors, addScopeLanes, projectNodes, refId, snapshotModel, addCreatedToGraph, createActorsFromTypes } from "scflow-graph-core";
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
  return { core, locator, run, create, type, macro, micro, interior, parent, child, grandchild, outside, graph };
}

test("the palettes of the page of an actor hold what its interior holds, not unrelated actors, and persist independently", async () => {
  const f = await fixture("context-palettes");
  const itemType = await f.create("scflow.item_type", { name: { en: "Material" }, domain: "physical" });
  const item = await f.create("scflow.item", { name: "Steel", type: itemType });
  await f.create("scflow.item_at_actor", { actor: f.child, item });
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  const mask = await graphPaletteContext(f.core.mcl, f.locator, f.graph);
  expect(mask?.actors).toEqual(new Set([f.child, f.grandchild]));
  expect(mask?.items).toEqual(new Set([item]));
  expect(mask?.scopes.has(f.micro)).toBe(true);
  expect(mask?.scopes.has(f.macro)).toBe(false);
  const first = await ensureGraph(f.core.mcl, f.locator, "Macro", "left-to-right", "graph:1");
  expect(await graphPaletteContext(f.core.mcl, f.locator, first)).toBeUndefined();
  await f.core.loadDocument("doc", await f.core.saveDocument("doc"));
  expect((await graphContext(f.core.mcl, f.locator, f.graph)).actorId).toBe(f.parent);
  await f.core.disposeDocument("doc");
});

test("a page holds no actor of another level, even when a flow crosses to it", async () => {
  const f = await fixture("context-external");
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  expect((await graphPaletteContext(f.core.mcl, f.locator, f.graph))?.actors.has(f.outside)).toBe(false);
  expect(await projectNodes(f.core.mcl, f.locator, f.graph, "en")).toHaveLength(0);
  await f.core.disposeDocument("doc");
});

test("an actor of the scope of a lane of the page is drawn in that lane", async () => {
  const f = await fixture("context-inherited-lanes");
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  await placeActors(f.core.mcl, f.locator, f.graph, [f.child], { x: 100, y: 100 });
  const [microLane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.micro], { x: 0, y: 0 });
  expect((await projectNodes(f.core.mcl, f.locator, f.graph, "en"))[0]?.laneId).toBe(microLane);
  const [actor] = await f.run({ kind: "query", schema: "scflow.actor", filters: { id: f.child } });
  expect(refId(actor?.scope)).toBe(f.micro);
  await f.core.disposeDocument("doc");
});

test("a drop in a lane creates the actor in the scope of that lane", async () => {
  const f = await fixture("context-child-drop");
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  const [lane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.micro], { x: 0, y: 0 });
  const [id] = await createActorsFromTypes(f.core.mcl, f.locator, f.graph, [f.type], { x: 100, y: 100 }, lane);
  const [actor] = await f.run({ kind: "query", schema: "scflow.actor", filters: { id } });
  expect(refId(actor?.scope)).toBe(f.micro);
  expect((await projectNodes(f.core.mcl, f.locator, f.graph, "en"))[0]?.laneId).toBe(lane);
  await f.core.disposeDocument("doc");
});

test("AI follow-up places only the actors of the page of an actor, outside the lanes it does not hold", async () => {
  const f = await fixture("context-ai-followup");
  await setGraphScope(f.core.mcl, f.locator, f.graph, f.interior);
  await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.micro], { x: 0, y: 0 });
  const before = await snapshotModel(f.core.mcl, f.locator);
  const inside = await f.create("scflow.actor", { name: "New workshop", type: f.type, inside: f.parent });
  await f.create("scflow.actor", { name: "Other factory", type: f.type });
  await addCreatedToGraph(f.core.mcl, f.locator, f.graph, before);
  const nodes = await projectNodes(f.core.mcl, f.locator, f.graph, "en");
  expect(nodes.map((node) => node.actorId)).toEqual([inside]);
  expect(nodes[0]?.laneId).toBeUndefined();
  await f.core.disposeDocument("doc");
});