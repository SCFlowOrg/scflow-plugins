import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { ACTIONS, SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, ensureGraph } from "scflow-graph-core";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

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
