import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, ensureGraph, refId } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

test("create_scope action creates a graph and stacks each new scope below the previous lane", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  const create = withGraphFollowUp(ACTIONS).find((action) => action.id === "scflow/create_scope");
  if (!create) throw new Error("Missing create_scope action");
  await create.execute(mcl, locator, { name: "Europe" });
  await create.execute(mcl, locator, { name: "Asia" });
  const query = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  const graphs = await query("flow_graph");
  const scopes = await query("scope");
  const lanes = (await query("graph_lane")).sort((a, b) => Number(a.y) - Number(b.y));
  expect(graphs).toHaveLength(1);
  expect(lanes).toHaveLength(2);
  expect(new Set(lanes.map((lane) => refId(lane.scope)))).toEqual(new Set(scopes.map((scope) => String(scope.id))));
  expect(lanes.every((lane) => refId(lane.graph) === graphs[0]?.id)).toBe(true);
  expect(Number(lanes[1]?.y)).toBeGreaterThan(Number(lanes[0]?.y) + Number(lanes[0]?.height));
});

test("an actor created by the create_actor action appears in the graph", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await mcl.runCommand(locator, { kind: "create", schema: "actor_type", input: { name: "plant", display_name: { en: "Plant" }, domains: ["physical"] } } as never);
  const g = await ensureGraph(mcl, locator);
  const create = withGraphFollowUp(ACTIONS).find((a) => a.id === "scflow/create_actor")!;
  await create.execute(mcl, locator, { name: "Lyon", type: "Plant" });
  const nodes = (await mcl.runCommand(locator, { kind: "query", schema: "graph_node", filters: { graph: g } } as never)).after;
  expect(nodes.length).toBe(1);
});

test("an action on a document without a graph creates the graph and places the actor", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await mcl.runCommand(locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } } as never);
  const create = withGraphFollowUp(ACTIONS).find((a) => a.id === "scflow/create_actor")!;
  await create.execute(mcl, locator, { name: "Lyon", type: "Plant" });
  const graphs = (await mcl.runCommand(locator, { kind: "query", schema: "flow_graph" } as never)).after;
  expect(graphs.length).toBe(1);
  const nodes = (await mcl.runCommand(locator, { kind: "query", schema: "graph_node" } as never)).after;
  expect(nodes.length).toBe(1);
});
