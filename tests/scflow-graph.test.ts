import { describe, expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS } from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

async function run(mcl: any, locator: string, cmd: unknown) {
  return (await mcl.runCommand(locator, cmd as never)).after as any[];
}

describe("scflow-graph-core", () => {
  test("graph owns nodes and edges; deleting the graph deletes them", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [g] = await run(mcl, locator, { kind: "create", schema: "flow_graph", input: { display_name: { en: "Physical" } } });
    expect(g.orientation).toBe("horizontal");
    const [a] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id, x: 10, y: 20 } });
    const [b] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id } });
    await run(mcl, locator, { kind: "create", schema: "graph_edge", input: { graph: g.id, source: a.id, target: b.id } });
    expect((await run(mcl, locator, { kind: "query", schema: "graph_edge" })).length).toBe(1);
    await run(mcl, locator, { kind: "delete", schema: "flow_graph", filters: { id: g.id } });
    expect((await run(mcl, locator, { kind: "query", schema: "graph_node" })).length).toBe(0);
    expect((await run(mcl, locator, { kind: "query", schema: "graph_edge" })).length).toBe(0);
  });
});
