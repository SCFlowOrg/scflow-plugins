import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, actorMarks, ensureGraph, executeModelAction, projectShown } from "scflow-graph-core";
import { createScflowTestRuntime, withDefaultItem } from "./helpers/runtime";

test("the graph of an actor marks where its held items come from and go to", async () => {
  const core = createScflowTestRuntime({ area: "actor-marks" });
  await core.init();
  await core.registerSchemas("scflow", { scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types], schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas] });
  const locator = await core.createDocument("doc");
  const act = (name: string, params: Record<string, unknown>) => executeModelAction(core.mcl, locator, name, params);
  const query = async (schema: string) => (await core.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const type = String((await act("scflow/create_actor_type", { name: "Site", domains: ["physical"] })).id);
  const actor = async (name: string) => String((await act("scflow/create_actor", { name, type })).id);
  const supplier = await actor("Supplier"), other = await actor("Other supplier"), plant = await actor("Plant");
  for (const source of [supplier, other]) await act("scflow/create_flow", await withDefaultItem(core.mcl, locator, { source, destination: plant }));
  const graph = await ensureGraph(core.mcl, locator, "Plant", "left-to-right", "graph:2", plant);
  await act("graph/show", { graph, items: (await query("scflow.item_at_actor")).filter((row) => row.actor === plant).map((row) => ({ actor: plant, item: row.item })) });
  const { nodes } = await projectShown(core.mcl, locator, graph, "en");
  const held = nodes.find((node) => node.itemAtActorId)!;
  const all = await actorMarks(core.mcl, locator, graph, nodes, "en");
  const found = all.nodes.filter((mark) => mark.boundaryOf === held.id);
  // Two suppliers: one mark with their count, upstream of the item; nothing takes it out: a gap, downstream.
  expect(found.map((mark) => [mark.direction, mark.label, mark.missing ?? false, mark.x < held.x])).toEqual([
    ["in", "2: Other supplier, Supplier", false, true],
    ["out", "Missing destination", true, false],
  ]);
  expect(found[0]!.linkedActors?.map((linked) => linked.id)).toEqual([other, supplier]);
  expect(all.edges.filter((edge) => edge.source === held.id || edge.target === held.id)).toHaveLength(2);
  // A demand replaces the gap with its own mark.
  await act("scflow/add_demand", { actor: plant, item: held.itemId });
  const after = await actorMarks(core.mcl, locator, graph, nodes, "en");
  expect(after.nodes.find((mark) => mark.boundaryOf === held.id && mark.direction === "out")).toMatchObject({ label: "Demand", missing: false });
  // Nothing is stored, and the network has no mark.
  expect((await query("graph.graph_node")).filter((node) => node.kind === "boundary")).toEqual([]);
  const network = await ensureGraph(core.mcl, locator, "Network", "left-to-right", "graph:1");
  expect((await actorMarks(core.mcl, locator, network, nodes, "en")).nodes).toEqual([]);
});
