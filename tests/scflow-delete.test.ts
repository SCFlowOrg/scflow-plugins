import { expect, test } from "bun:test";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, createActorsFromTypes, createTypeFromPalette, ensureGraph, deleteTargets, impactLines, inspectDelete, targetsFromSelection } from "scflow-graph-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";

async function setup(area: string) {
  const core = createCoreRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const type = await createTypeFromPalette(core.mcl, locator, "actor_type", "en");
  const graph = await ensureGraph(core.mcl, locator);
  const [a, b] = await createActorsFromTypes(core.mcl, locator, graph, [type, type], { x: 0, y: 0 });
  await executeModelAction(core.mcl, locator, "scflow/connect_actors", { source: a, destination: b, domains: ["physical"] });
  return { core, locator, query, a: a!, b: b! };
}

test("deleting an actor reports and removes its flow", async () => {
  const { core, locator, query, a } = await setup("delete-actor");
  try {
    const impact = await inspectDelete(core.mcl, locator, [{ schema: "actor", ref: a }]);
    expect(impactLines(impact)).toEqual([{ key: "delete.impact.flows", count: 1 }]);
    await deleteTargets(core.mcl, locator, [{ schema: "flow", ref: String((await query("flow"))[0]!.id) }, { schema: "actor", ref: a }]);
    expect(await query("flow")).toHaveLength(0);
    expect((await query("actor")).map((r) => r.id)).not.toContain(a);
  } finally { await core.dispose?.(); }
});

test("a held item selected with its item deletes the presence only", () => {
  expect(targetsFromSelection([{ kind: "core-plugin:item", ids: ["i"] }, { kind: "core-plugin:item_at_actor", ids: ["h"] }])).toEqual([{ schema: "item_at_actor", ref: "h" }]);
});
