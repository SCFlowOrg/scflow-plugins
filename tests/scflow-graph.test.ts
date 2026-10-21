import { describe, expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { GRAPH_SCHEMAS, createActorsFromTypes, ensureGraph, moveNode, placeActors, projectNodes, removeNodes } from "scflow-graph-core";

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
  test("actor type extension defaults and updates are shared by nodes in every graph", async () => {
    const { mcl, locator, actorId } = await withActor();
    const g = await ensureGraph(mcl, locator);
    await placeActors(mcl, locator, g, [actorId], { x: 0, y: 0 });
    expect((await projectNodes(mcl, locator, g, "en"))[0]?.style.shape).toBe("round-rectangle");
    const [actor] = await run(mcl, locator, { kind: "query", schema: "actor", filters: { id: actorId } });
    const typeId = typeof actor.type === "string" ? actor.type : actor.type.id;
    const [type] = await run(mcl, locator, { kind: "query", schema: "actor_type", filters: { id: typeId } });
    expect(type).toMatchObject({ color: "#3b82f6", icon: "factory", icon_variant: "outline", shape: "round-rectangle", label_position: "inside" });
    const [otherGraph] = await run(mcl, locator, { kind: "create", schema: "flow_graph", input: { display_name: { en: "Information" } } });
    await placeActors(mcl, locator, otherGraph.id, [actorId], { x: 10, y: 20 });
    await run(mcl, locator, { kind: "update", schema: "actor_type", filters: { id: typeId }, input: { color: "#ff0000", shape: "ellipse", icon: "truck", icon_variant: "silhouette", label_position: "above" } });
    const [n] = await projectNodes(mcl, locator, g, "en");
    expect(n?.style).toMatchObject({ color: "#ff0000", shape: "ellipse", icon: "truck", iconVariant: "silhouette", labelPosition: "above" });
    expect((await projectNodes(mcl, locator, otherGraph.id, "en"))[0]?.style).toEqual(n?.style);
  });

  test("style properties can be supplied when creating an actor type; extensions cannot be created independently", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [type] = await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Warehouse" }, domains: ["physical"], shape: "hexagon", color: "#008800" } });
    expect(type).toMatchObject({ shape: "hexagon", color: "#008800" });
    await expect(run(mcl, locator, { kind: "create", schema: "graph_node_style", input: { actor_type: type.id } })).rejects.toMatchObject({ code: "extension_not_addressable" });
  });
});

import { projectActorTypePalette } from "scflow-graph-core";
test("palette lists actor types on a grid with their style, sorted by label", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Warehouse" }, domains: ["physical"], color: "#aa2244" } });
  await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Plant" }, domains: ["physical"] } });
  await run(mcl, locator, { kind: "create", schema: "actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"] } });
  const p = await projectActorTypePalette(mcl, locator, "en", { columns: 2, cell: 100 });
  expect(p.map((n) => n.label)).toEqual(["Customer", "Plant", "Warehouse"]);
  expect(p.map((n) => [n.x, n.y])).toEqual([[0, 0], [100, 0], [0, 100]]);
  expect(p[2]!.style.color).toBe("#aa2244");
});

describe("graph edges", () => {
  test("createEdge links two nodes once; removing a node removes its edges", async () => {
    const { createEdge, projectEdges, removeNodes } = await import("scflow-graph-core");
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [g] = await run(mcl, locator, { kind: "create", schema: "flow_graph", input: { display_name: { en: "G" } } });
    const [a] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id } });
    const [b] = await run(mcl, locator, { kind: "create", schema: "graph_node", input: { graph: g.id } });
    expect(await createEdge(mcl, locator, g.id, a.id, b.id)).toBeTruthy();
    expect(await createEdge(mcl, locator, g.id, a.id, b.id)).toBeNull();
    expect(await createEdge(mcl, locator, g.id, a.id, a.id)).toBeNull();
    const edges = await projectEdges(mcl, locator, g.id, "en");
    expect(edges.map((e) => [e.source, e.target])).toEqual([[a.id, b.id]]);
    await removeNodes(mcl, locator, [a.id]);
    expect((await projectEdges(mcl, locator, g.id, "en")).length).toBe(0);
  });
});
