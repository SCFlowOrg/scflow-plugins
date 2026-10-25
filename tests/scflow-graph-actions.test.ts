import { expect, test } from "bun:test";
import { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_ACTIONS, GRAPH_SCHEMAS, ensureGraph, placeActors, createEdge } from "scflow-graph-core";

const all = [...ACTIONS, ...GRAPH_ACTIONS];
async function setup(area: string) {
  const core = createCoreRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
  core.registerModelActions(all as never);
  const locator = await core.createDocument("doc");
  const exec = (id: string, params: Record<string, unknown>) => all.find((a) => a.id === id)!.execute(core.mcl, locator, params);
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  return { core, locator, exec, query };
}

test("graph actions style types, format edges, move nodes and orient the graph", async () => {
  const { core, locator, exec, query } = await setup("graph-actions");
  try {
    await exec("scflow/create_actor_type", { name: "Supplier" });
    const a = await exec("scflow/create_actor", { type: "Supplier", name: "A" }) as { id: string };
    const b = await exec("scflow/create_actor", { type: "Supplier", name: "B" }) as { id: string };
    const graph = await ensureGraph(core.mcl, locator);
    const [na, nb] = await placeActors(core.mcl, locator, graph, [a.id, b.id], { x: 0, y: 0 });
    await createEdge(core.mcl, locator, graph, na!, nb!);
    const flow = String((await query("flow"))[0]!.id);

    await exec("scflow/style_actor_type", { type: "Supplier", color: "#22c55e", shape: "hexagon" });
    const type = (await query("actor_type"))[0]!;
    expect([type.color, type.shape]).toEqual(["#22c55e", "hexagon"]);

    await exec("scflow/format_edge", { flow, line_style: "dashed", taxi_turn: 0.2 });
    const edge = (await query("graph_edge")).find((e) => e.flow === flow || (e.flow as { id?: string })?.id === flow)!;
    expect([edge.line_style, edge.taxi_turn]).toEqual(["dashed", 0.2]);
    await expect(exec("scflow/format_edge", { flow, taxi_turn: 2 })).rejects.toThrow();

    await exec("scflow/move_node", { actor: "B", x: 300, y: 120 });
    const node = (await query("graph_node")).find((n) => n.id === nb)!;
    expect([node.x, node.y]).toEqual([300, 120]);

    await exec("scflow/set_graph_orientation", { orientation: "right-to-left" });
    expect((await query("flow_graph"))[0]!.orientation).toBe("right-to-left");
  } finally { await core.disposeDocument("doc"); }
});

test("a graph action is one undo step", async () => {
  const { core, exec, query } = await setup("graph-actions-undo");
  try {
    await exec("scflow/create_actor_type", { name: "Plant" });
    const type = String((await query("actor_type"))[0]!.id);
    const before = (await query("actor_type"))[0]!.color;
    await core.runModelAction("doc", "scflow/style_actor_type", { type, color: "#ff0000", icon: "truck" });
    expect((await query("actor_type"))[0]!.color).toBe("#ff0000");
    await core.undo("doc");
    expect((await query("actor_type"))[0]!.color).toBe(before);
  } finally { await core.disposeDocument("doc"); }
});
