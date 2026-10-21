import { describe, expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, createActorsFromTypes, ensureGraph, ensureNodeStyle, moveNode, placeActors, projectNodes, removeNodes } from "scflow-graph-core";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

async function run(mcl: any, locator: string, cmd: unknown) {
  return (await mcl.runCommand(locator, cmd as never)).after as any[];
}

async function withActor() {
  const doc = await createTestDocument(ALL as never);
  const [t] = await run(doc.mcl, doc.locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  const [a] = await run(doc.mcl, doc.locator, { kind: "create", schema: "actor", input: { display_name: { en: "Lyon", fr: "Lyon FR" }, type: t.id } });
  return { ...doc, actorId: String(a.id) };
}

describe("scflow-graph-core", () => {
  test("graph owns nodes and edges; deleting the graph deletes them", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [g] = await run(mcl, locator, { kind: "create", schema: "flow_graph", input: { display_name: { en: "Physical" } } });
    expect(g.orientation).toBe("horizontal");
    const [a] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id, x: 10, y: 20 } });
    const [b] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id } });
    await run(mcl, locator, { kind: "create", schema: "graph_edge", input: { graph: g.id, source: a.id, target: b.id } });
    await run(mcl, locator, { kind: "delete", schema: "flow_graph", filters: { id: g.id } });
    expect((await run(mcl, locator, { kind: "query", schema: "graph_node" })).length).toBe(0);
    expect((await run(mcl, locator, { kind: "query", schema: "graph_edge" })).length).toBe(0);
  });

  test("dropping an actor places it once at the drop point, labelled in the language", async () => {
    const { mcl, locator, actorId } = await withActor();
    const g = await ensureGraph(mcl, locator);
    expect(await ensureGraph(mcl, locator)).toBe(g);
    expect((await placeActors(mcl, locator, g, [actorId], { x: 50, y: 60 })).length).toBe(1);
    expect((await placeActors(mcl, locator, g, [actorId], { x: 0, y: 0 })).length).toBe(0);
    const [n] = await projectNodes(mcl, locator, g, "fr");
    expect(n).toMatchObject({ actorId, label: "Lyon FR", x: 50, y: 60 });
    await moveNode(mcl, locator, n!.id, { x: 5, y: 7 });
    expect((await projectNodes(mcl, locator, g, "en"))[0]).toMatchObject({ label: "Lyon", x: 5, y: 7 });
    await removeNodes(mcl, locator, [n!.id]);
    expect(await projectNodes(mcl, locator, g, "en")).toEqual([]);
    expect((await run(mcl, locator, { kind: "query", schema: "actor" })).length).toBe(1);
  });

  test("dropping an actor type creates an actor named after the type, with a node", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [t] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant", fr: "Usine" }, domains: ["physical"] } });
    const g = await ensureGraph(mcl, locator);
    const [actorId] = await createActorsFromTypes(mcl, locator, g, [String(t.id)], { x: 30, y: 40 });
    const [a] = await run(mcl, locator, { kind: "query", schema: "actor", filters: { id: actorId } });
    expect(a.display_name).toMatchObject({ en: "Plant", fr: "Usine" });
    expect((await projectNodes(mcl, locator, g, "fr"))[0]).toMatchObject({ actorId, label: "Usine", x: 30, y: 40 });
  });
  test("a node takes the style of its actor's type, one style per type", async () => {
    const { mcl, locator, actorId } = await withActor();
    const g = await ensureGraph(mcl, locator);
    await placeActors(mcl, locator, g, [actorId], { x: 0, y: 0 });
    expect((await projectNodes(mcl, locator, g, "en"))[0]!.style.shape).toBe("round-rectangle");
    const [actor] = await run(mcl, locator, { kind: "query", schema: "actor", filters: { id: actorId } });
    const typeId = typeof actor.type === "string" ? actor.type : actor.type.id;
    const s1 = await ensureNodeStyle(mcl, locator, typeId);
    expect(await ensureNodeStyle(mcl, locator, typeId)).toBe(s1);
    await run(mcl, locator, { kind: "update", schema: "graph_node_style", filters: { id: s1 }, input: { color: "#ff0000", shape: "ellipse" } });
    const [n] = await projectNodes(mcl, locator, g, "en");
    expect(n!.style.color).toBe("#ff0000");
    expect(n!.style.shape).toBe("ellipse");
  });
});
