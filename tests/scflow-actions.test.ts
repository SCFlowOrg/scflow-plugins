import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "../packages/scflow-graph-core/placement";
import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { ACTIONS, SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, projectNodes, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

test("hold_item action automatically displays the item inside its actor", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const actions = withGraphFollowUp(ACTIONS);
  const execute = async (id: string, params: Record<string, unknown>) => {
    const action = actions.find((a) => a.id === id);
    if (!action) throw new Error(`Missing action ${id}`);
    return action.execute(mcl, locator, params);
  };
  await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } } as never);
  await writeRecords(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Part" }, domain: "physical" } } as never);
  await execute("scflow/create_actor", { name: "Plant A", type: "Plant" });
  await execute("scflow/create_item", { name: "Part A", type: "Part" });
  await execute("scflow/hold_item", { actor: "Plant A", item: "Part A" });
  const graph = await ensureGraph(mcl, locator);
  const views = await projectNodes(mcl, locator, graph, "en");
  const actor = views.find((n) => n.kind === "actor");
  expect(actor).toBeDefined();
  expect(views.filter((n) => n.kind === "item_at_actor")).toHaveLength(1);
  expect(views.find((n) => n.kind === "item_at_actor")).toMatchObject({ parentId: actor?.id, label: "Part A" });
  await execute("scflow/hold_item", { actor: "Plant A", item: "Part A" });
  expect((await projectNodes(mcl, locator, graph, "en")).filter((n) => n.kind === "item_at_actor")).toHaveLength(1);
});

test("create_scope action creates a graph and places each new scope right of the previous lane", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = withGraphFollowUp(ACTIONS).find((action) => action.id === "scflow/create_scope");
  if (!create) throw new Error("Missing create_scope action");
  await writeRecords(mcl, locator, { kind: "create", schema: "scflow.scope_type", input: { name: { en: "Region" } } } as never);
  await create.execute(mcl, locator, { name: "Europe", type: "Region" });
  await create.execute(mcl, locator, { name: "Asia", type: "Region" });
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const graphs = await query("graph.flow_graph");
  // The global scope has no lane: only the scopes that are lanes of another scope are drawn.
  const scopes = (await query("scflow.scope")).filter((scope) => scope.parent_scope);
  const lanes = (await query("graph.graph_lane")).sort((a, b) => Number(a.x) - Number(b.x));
  expect(graphs).toHaveLength(1);
  expect(lanes).toHaveLength(2);
  expect(new Set(lanes.map((lane) => refId(lane.scope)))).toEqual(new Set(scopes.map((scope) => String(scope.id))));
  expect(lanes.every((lane) => refId(lane.graph) === graphs[0]?.id)).toBe(true);
  expect(lanes.map((lane) => [lane.x, lane.y, lane.width])).toEqual([[0, 0, DEFAULT_LANE_WIDTH], [DEFAULT_LANE_WIDTH + LANE_GAP, 0, DEFAULT_LANE_WIDTH]]);
});

test("an actor created by the create_actor action appears in the graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } } as never);
  const g = await ensureGraph(mcl, locator);
  const create = withGraphFollowUp(ACTIONS).find((a) => a.id === "scflow/create_actor")!;
  await create.execute(mcl, locator, { name: "Lyon", type: "Plant" });
  const nodes = (await mcl.runCommand(locator, { kind: "query", schema: "graph.graph_node", filters: { graph: g } } as never)).after;
  expect(nodes.length).toBe(1);
});

test("an action on a document without a graph creates the graph and places the actor", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } } as never);
  const create = withGraphFollowUp(ACTIONS).find((a) => a.id === "scflow/create_actor")!;
  await create.execute(mcl, locator, { name: "Lyon", type: "Plant" });
  const graphs = (await mcl.runCommand(locator, { kind: "query", schema: "graph.flow_graph" } as never)).after;
  expect(graphs.length).toBe(1);
  const nodes = (await mcl.runCommand(locator, { kind: "query", schema: "graph.graph_node" } as never)).after;
  expect(nodes.length).toBe(1);
});
