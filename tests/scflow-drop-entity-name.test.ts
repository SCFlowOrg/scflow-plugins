import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, addItemsToActor, addTransformationsFromTypes, createActorsFromTypes, createChildActorsFromTypes, ensureGraph } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

test("entities dropped from a type are named after it, numbered when the name is taken", async () => {
  const core = createScflowTestRuntime({ area: "drop-entity-name" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (command: unknown) => (await writeRecords(core.mcl, locator, command)).after as Record<string, any>[];
  const names = async (schema: string) => (await query({ kind: "query", schema })).map((r) => r.name as string).sort((a, b) => a.localeCompare(b));
  const [actorType] = await query({ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant", fr: "Usine" }, domains: ["physical"] } });
  const [itemType] = await query({ kind: "create", schema: "scflow.item_type", input: { name: { en: "Product" }, domain: "physical" } });
  const [transformationType] = await query({ kind: "create", schema: "scflow.transformation_type", input: { name: { en: "Assembly" } } });
  const graph = await ensureGraph(core.mcl, locator);
  const at = { x: 0, y: 0 };
  const [parent] = await createActorsFromTypes(core.mcl, locator, graph, [actorType!.id], at);
  await createActorsFromTypes(core.mcl, locator, graph, [actorType!.id], at);
  const container = { actorId: parent!, nodeId: "" };
  await createChildActorsFromTypes(core.mcl, locator, graph, [actorType!.id, actorType!.id], container, at);
  await addItemsToActor(core.mcl, locator, graph, { itemTypeIds: [itemType!.id, itemType!.id] }, container, at);
  await addTransformationsFromTypes(core.mcl, locator, graph, [transformationType!.id, transformationType!.id], container, at);
  // Names are unique among siblings: the same name under another parent is fine.
  expect(await names("scflow.actor")).toEqual(["Plant", "Plant", "Plant 2", "Plant 2"]);
  expect(await names("scflow.item")).toEqual(["Product", "Product 2"]);
  expect(await names("scflow.transformation")).toEqual(["Assembly", "Assembly 2"]);
});
