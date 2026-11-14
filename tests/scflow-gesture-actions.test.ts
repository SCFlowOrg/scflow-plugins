import { expect, test, spyOn } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { GRAPH_SCHEMAS, addItemsToActor, createActorsFromTypes, createTypeFromPalette, ensureGraph, projectNodes } from "scflow-graph-core";

async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
  const locator = await core.createDocument("doc");
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  return { core, locator, query };
}

test("palette creation executes the four domain actions with physical defaults", async () => {
  const { core, locator, query } = await setup("gesture-palette-actions");
  try {
    for (const schema of ["actor_type", "item_type", "transformation_type", "scope"] as const) {
      const spy = spyOn(core.mcl, "runAction");
      try {
        const id = await createTypeFromPalette(core.mcl, locator, schema, "fr");
        expect(spy).toHaveBeenCalledTimes(1);
        expect((await query(`scflow.${schema}`))[0]?.id).toBe(id);
        if (schema === "actor_type") expect((await query(`scflow.${schema}`))[0]?.domains).toEqual(["physical"]);
        if (schema === "item_type") expect((await query(`scflow.${schema}`))[0]?.domain).toBe("physical");
      } finally { spy.mockRestore(); }
    }
  } finally { await core.disposeDocument("doc"); }
});

test("actor creation and graph placement are undone together at the requested coordinates", async () => {
  const { core, locator, query } = await setup("gesture-action-undo");
  try {
    const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
    const graph = await ensureGraph(core.mcl, locator);
    await core.history.begin("doc", "Drop type");
    const [actor] = await createActorsFromTypes(core.mcl, locator, graph, [type], { x: 213, y: 87 });
    const prepared = await core.history.prepare("doc");
    await core.history.commit("doc");
    expect((await projectNodes(core.mcl, locator, graph, "en"))[0]).toMatchObject({ actorId: actor, x: 213, y: 87 });
    if (!prepared.delta) throw new Error("Missing undo delta");
    await core.history.begin("doc", "Undo drop");
    await core.history.revert("doc", prepared.delta);
    await core.history.commit("doc");
    expect(await query("scflow.actor")).toHaveLength(0);
    expect(await query("graph.graph_node")).toHaveLength(0);
  } finally { await core.disposeDocument("doc"); }
});

test("an incompatible item drop fails domain validation and rolls back item creation", async () => {
  const { core, locator, query } = await setup("gesture-action-rollback");
  try {
    const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
    const graph = await ensureGraph(core.mcl, locator);
    const [actor] = await createActorsFromTypes(core.mcl, locator, graph, [type], { x: 0, y: 0 });
    if (!actor) throw new Error("Missing actor");
    const itemType = await executeModelAction<{ id: string }>(core.mcl, locator, "scflow/create_item_type", { display_name: "Payment", domain: "financial" });
    await core.history.begin("doc", "Drop incompatible item");
    await addItemsToActor(core.mcl, locator, graph, { itemTypeIds: [itemType.id] }, { actorId: actor, nodeId: "unused" }, { x: 0, y: 0 });
    await expect(core.history.prepare("doc")).rejects.toThrow();
    await core.history.rollback("doc");
    expect(await query("scflow.item")).toHaveLength(0);
    expect(await query("scflow.item_at_actor")).toHaveLength(0);
    expect(await query("graph.graph_node")).toHaveLength(1);
  } finally { await core.disposeDocument("doc"); }
});