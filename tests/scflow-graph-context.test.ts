import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, graphContext, graphPaletteContext, addScopeLanes, projectNodes, refId, snapshotModel, addCreatedToGraph, createActorsFromTypes } from "scflow-graph-core";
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
  const scopeType = await create("scflow.scope_type", { name: { en: "Region" } });
  const north = await create("scflow.scope", { name: { en: "North" }, type: scopeType });
  const factory = await create("scflow.actor", { name: "Factory", type, scope: north });
  const graph = await ensureGraph(core.mcl, locator, "Network", "left-to-right", "graph:1");
  return { core, locator, run, create, type, north, factory, graph };
}

test("the palettes of the graph of an actor hold what that actor holds, and persist independently", async () => {
  const f = await fixture("context-palettes");
  const itemType = await f.create("scflow.item_type", { name: { en: "Material" }, domain: "physical" });
  const item = await f.create("scflow.item", { name: "Steel", type: itemType });
  await f.create("scflow.item_at_actor", { actor: f.factory, item });
  const inside = await ensureGraph(f.core.mcl, f.locator, "Factory", "left-to-right", "graph:2", f.factory);
  const mask = await graphPaletteContext(f.core.mcl, f.locator, inside);
  expect(mask?.actors).toEqual(new Set());
  expect(mask?.items).toEqual(new Set([item]));
  expect(await graphPaletteContext(f.core.mcl, f.locator, f.graph)).toBeUndefined();
  await f.core.loadDocument("doc", await f.core.saveDocument("doc"));
  expect((await graphContext(f.core.mcl, f.locator, inside)).actorId).toBe(f.factory);
  await f.core.disposeDocument("doc");
});

test("a drop in a lane creates the actor in the scope of that lane, and out of every lane with none", async () => {
  const f = await fixture("context-drop");
  const [lane] = await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.north], { x: 0, y: 0 });
  const [inLane] = await createActorsFromTypes(f.core.mcl, f.locator, f.graph, [f.type], { x: 100, y: 100 }, lane);
  const [outside] = await createActorsFromTypes(f.core.mcl, f.locator, f.graph, [f.type], { x: 900, y: 100 });
  const actor = async (id: string) => (await f.run({ kind: "query", schema: "scflow.actor", filters: { id } }))[0]!;
  expect(refId((await actor(inLane!)).scope)).toBe(f.north);
  expect(refId((await actor(outside!)).scope)).toBeFalsy();
  const nodes = await projectNodes(f.core.mcl, f.locator, f.graph, "en");
  expect(nodes.find((node) => node.actorId === inLane)?.laneId).toBe(lane);
  expect(nodes.find((node) => node.actorId === outside)?.laneId).toBeUndefined();
  await f.core.disposeDocument("doc");
});

test("AI follow-up places the new actors on a graph of the network", async () => {
  const f = await fixture("context-ai-followup");
  await addScopeLanes(f.core.mcl, f.locator, f.graph, [f.north], { x: 0, y: 0 });
  const before = await snapshotModel(f.core.mcl, f.locator);
  const added = await f.create("scflow.actor", { name: "New workshop", type: f.type });
  await addCreatedToGraph(f.core.mcl, f.locator, f.graph, before);
  const nodes = await projectNodes(f.core.mcl, f.locator, f.graph, "en");
  expect(nodes.map((node) => node.actorId)).toEqual([added]);
  await f.core.disposeDocument("doc");
});
