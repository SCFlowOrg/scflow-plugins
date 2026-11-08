import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_ACTIONS, GRAPH_SCHEMAS, ensureGraph, placeActors, createEdge } from "scflow-graph-core";

const all = [...ACTIONS, ...GRAPH_ACTIONS];
async function setup(area: string) {
  const core = createScflowTestRuntime({ area });
  await core.init();
  await core.registerSchemas("scflow", {
    scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
    schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
  });
  core.registerModelActions(GRAPH_ACTIONS as never);
  const locator = await core.createDocument("doc");
  const exec = (id: string, params: Record<string, unknown>) => core.runModelAction("doc", id, params);
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  return { core, locator, exec, query };
}

test("graph actions style types, format edges, move nodes and orient the graph", async () => {
  const { core, locator, exec, query } = await setup("graph-actions");
  try {
    await exec("scflow/create_actor_type", { display_name: "Supplier" });
    const a = await exec("scflow/create_actor", { type: "Supplier", display_name: "A" }) as { id: string };
    const b = await exec("scflow/create_actor", { type: "Supplier", display_name: "B" }) as { id: string };
    const graph = await ensureGraph(core.mcl, locator);
    const [na, nb] = await placeActors(core.mcl, locator, graph, [a.id, b.id], { x: 0, y: 0 });
    await createEdge(core.mcl, locator, graph, na!, nb!);
    const flow = String((await query("scflow.flow"))[0]!.id);

    await exec("scflow/style_actor_type", { type: "Supplier", color: "#22c55e", shape: "hexagon" });
    const type = (await query("scflow.actor_type"))[0]!;
    expect([(type.graph as any).color, (type.graph as any).shape]).toEqual(["#22c55e", "hexagon"]);

    await exec("scflow/format_edge", { flow, line_style: "dashed", taxi_turn: 0.2 });
    const edge = (await query("graph.graph_edge")).find((e) => e.flow === flow || (e.flow as { id?: string })?.id === flow)!;
    expect([edge.line_style, edge.taxi_turn]).toEqual(["dashed", 0.2]);
    await expect(exec("scflow/format_edge", { flow, taxi_turn: 2 })).rejects.toThrow();

    await exec("scflow/move_node", { actor: "B", x: 300, y: 120 });
    const node = (await query("graph.graph_node")).find((n) => n.id === nb)!;
    expect([node.x, node.y]).toEqual([300, 120]);

    await exec("scflow/set_graph_orientation", { orientation: "right-to-left" });
    expect((await query("graph.flow_graph"))[0]!.orientation).toBe("right-to-left");
  } finally { await core.disposeDocument("doc"); }
});

test("a style action with no field to change is refused", async () => {
  const { core, exec } = await setup("graph-actions-empty");
  try {
    await exec("scflow/create_actor_type", { display_name: "Plant" });
    await expect(exec("scflow/style_actor_type", { type: "Plant" })).rejects.toThrow(/at least one/);
  } finally { await core.disposeDocument("doc"); }
});
