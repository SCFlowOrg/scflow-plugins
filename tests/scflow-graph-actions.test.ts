import { expect, test } from "bun:test";
import { createScflowTestRuntime, ensureDefaultItem } from "./helpers/runtime";
import { ACTIONS, SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, placeActors, createEdge } from "scflow-graph-core";

async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
    const locator = await core.createDocument("doc");
  const exec = (id: string, params: Record<string, unknown>) => core.runModelAction("doc", id, params);
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  return { core, locator, exec, query };
}

test("graph actions style types, shape edges, place nodes and orient the graph", async () => {
  const { core, locator, exec, query } = await setup("graph-actions");
  try {
    await exec("scflow/create_actor_type", { name: "Supplier" });
    const a = await exec("scflow/create_actor", { type: "Supplier", name: "A" }) as { id: string };
    const b = await exec("scflow/create_actor", { type: "Supplier", name: "B" }) as { id: string };
    const graph = await ensureGraph(core.mcl, locator);
    const [na, nb] = await placeActors(core.mcl, locator, graph, [a.id, b.id], { x: 0, y: 0 });
    await ensureDefaultItem(core.mcl, locator);
    await createEdge(core.mcl, locator, graph, na!, nb!);
    const flow = String((await query("scflow.flow"))[0]!.id);

    await exec("graph/style_actor_type", { type: "Supplier", color: "#22c55e", shape: "hexagon" });
    const type = (await query("scflow.actor_type"))[0]!;
    expect([(type.graph as any).color, (type.graph as any).shape]).toEqual(["#22c55e", "hexagon"]);

    await exec("graph/shape_edge", { flow, routing: "curved", taxi_turn: 0.2 });
    const [edge, ...others] = await query("graph.graph_edge");
    expect(others).toEqual([]);
    expect(edge).toMatchObject({ kind: "flow_group", routing: "curved", taxi_turn: 0.2 });
    // The same edge named by its two actors: no flow type, so the domain of the item the flows carry.
    await exec("graph/shape_edge", { actor: "A", other_actor: "B", layout_correction: "longer", layout_levels: 2 });
    expect((await query("graph.graph_edge"))[0]).toMatchObject({ layout_correction: "longer", layout_levels: 2, routing: "curved" });
    await exec("graph/shape_edge", { actor: "B", other_actor: "A", domain: "physical", reset: true });
    expect(await query("graph.graph_edge")).toEqual([]);
    await expect(exec("graph/shape_edge", { flow, line_style: "dashed" })).rejects.toThrow(/parameters/);
    await expect(exec("graph/shape_edge", { flow, taxi_turn: 2 })).rejects.toThrow();
    await expect(exec("graph/shape_edge", { flow })).rejects.toThrow(/reset/);
    await expect(exec("graph/shape_edge", { flow, reset: true, gap: 2 })).rejects.toThrow(/default geometry/);
    await expect(exec("graph/shape_edge", { actor: "A", routing: "taxi" })).rejects.toThrow(/other_actor/);

    await exec("graph/place_node", { actor: "B", x: 300, y: 120, width: 200 });
    const node = (await query("graph.graph_node")).find((n) => n.id === nb)!;
    expect([node.x, node.y, node.width]).toEqual([300, 120, 200]);

    await exec("graph/set_graph_orientation", { orientation: "right-to-left" });
    expect((await query("graph.flow_graph"))[0]!.orientation).toBe("right-to-left");
  } finally { await core.disposeDocument("doc"); }
});

test("a style action with no field to change is refused", async () => {
  const { core, exec } = await setup("graph-actions-empty");
  try {
    await exec("scflow/create_actor_type", { name: "Plant" });
    await expect(exec("graph/style_actor_type", { type: "Plant" })).rejects.toThrow(/parameters/);
  } finally { await core.disposeDocument("doc"); }
});
