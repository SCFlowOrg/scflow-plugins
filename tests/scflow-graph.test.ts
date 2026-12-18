import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_GAP } from "../packages/scflow-graph-core/placement";
import { describe, expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { GRAPH_SCHEMAS, applyLaneGeometries, createActorsFromTypes, createEdge, getEdgeDomains, ensureGraph, addScopeLanes, syncActorScope, nodeLanes, placeActors, projectEdges, projectLanes, projectNodes, removeNodes, setLaneGroup } from "scflow-graph-core";
import { writeRecords } from "./helpers/records";

const ALL = {
  scalar_types: [...SCHEMAS.scalar_types, ...GRAPH_SCHEMAS.scalar_types],
  schemas: [...SCHEMAS.schemas, ...GRAPH_SCHEMAS.schemas],
};

async function run(mcl: any, locator: string, cmd: unknown) {
  return (await writeRecords(mcl, locator, cmd)).after as any[];
}

async function withActor() {
  const doc = await createTestDocument(ALL as never);
  const [t] = await run(doc.mcl, doc.locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  const [a] = await run(doc.mcl, doc.locator, { kind: "create", schema: "scflow.actor", input: { name: "Lyon", type: t.id } });
  return { ...doc, actorId: String(a.id) };
}

describe("scflow-graph-core", () => {
  test("graph owns nodes and edges; deleting the graph deletes them", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [g] = await run(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { name: { en: "Physical" } } });
    expect(g.orientation).toBe("left-to-right");
    const [a] = await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: { graph: g.id, x: 10, y: 20 } });
    const [b] = await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: { graph: g.id } });
    await run(mcl, locator, { kind: "create", schema: "graph.graph_edge", input: { graph: g.id } });
    expect([a.id, b.id]).toHaveLength(2);
    await run(mcl, locator, { kind: "delete", schema: "graph.flow_graph", filters: { id: g.id } });
    expect((await run(mcl, locator, { kind: "query", schema: "graph.graph_node" })).length).toBe(0);
    expect((await run(mcl, locator, { kind: "query", schema: "graph.graph_edge" })).length).toBe(0);
  });

  test("dropping an actor places it once at the drop point, labelled in the language", async () => {
    const { mcl, locator, actorId } = await withActor();
    const g = await ensureGraph(mcl, locator);
    expect(await ensureGraph(mcl, locator)).toBe(g);
    expect((await placeActors(mcl, locator, g, [actorId], { x: 50, y: 60 })).length).toBe(1);
    expect((await placeActors(mcl, locator, g, [actorId], { x: 0, y: 0 })).length).toBe(0);
    const [n] = await projectNodes(mcl, locator, g, "fr");
    // A new graph has its grid on: the drop point goes on it.
    expect(n).toMatchObject({ actorId, label: "Lyon", x: 60, y: 60 });
    await executeModelAction(mcl, locator, "graph/place_node", { graph: g, actor: actorId, x: 5, y: 7 });
    expect((await projectNodes(mcl, locator, g, "en"))[0]).toMatchObject({ label: "Lyon", x: 5, y: 7 });
    await removeNodes(mcl, locator, g, [n!.id]);
    expect(await projectNodes(mcl, locator, g, "en")).toEqual([]);
    expect((await run(mcl, locator, { kind: "query", schema: "scflow.actor" })).length).toBe(1);
  });

  test("dropping an actor type creates an actor named after the type, with a node", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant", fr: "Usine" }, domains: ["physical"] } });
    const g = await ensureGraph(mcl, locator);
    const [actorId] = await createActorsFromTypes(mcl, locator, g, [String(t.id)], { x: 30, y: 40 });
    const [a] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
    expect(a.name).toBe("Plant");
    expect((await projectNodes(mcl, locator, g, "fr"))[0]).toMatchObject({ actorId, label: "Plant", x: 40, y: 40 });
  });
  test("a lane gives its scope to actors created, dropped or moved into it; leaving every lane puts it in the global scope", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const scopeOf = async (actorId: string) => {
      const [a] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
      return typeof a.scope === "string" ? a.scope : a.scope?.id ?? null;
    };
    const [europe] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { name: { en: "Europe" } } });
    const [asia] = await run(mcl, locator, { kind: "create", schema: "scflow.scope", input: { name: { en: "Asia" } } });
    const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const g = await ensureGraph(mcl, locator);
    const [europeLane, asiaLane] = await addScopeLanes(mcl, locator, g, [String(europe.id), String(asia.id)], { x: 0, y: 0 });
    // Created in the Asia lane: the actor takes the scope of the lane.
    const [createdId] = await createActorsFromTypes(mcl, locator, g, [String(t.id)], { x: 10, y: 10 }, asiaLane);
    expect(await scopeOf(createdId!)).toBe(String(asia.id));
    // Dropped into the Europe lane: the existing actor takes the lane's scope.
    const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Lyon", type: t.id } });
    await placeActors(mcl, locator, g, [String(a.id)], { x: 20, y: 20 }, europeLane);
    expect(await scopeOf(String(a.id))).toBe(String(europe.id));
    // Moved to the Asia lane, then out of every lane.
    await syncActorScope(mcl, locator, String(a.id), asiaLane!);
    expect(await scopeOf(String(a.id))).toBe(String(asia.id));
    await syncActorScope(mcl, locator, String(a.id), null);
    // Out of every lane, an actor is in the global scope.
    const global = (await run(mcl, locator, { kind: "query", schema: "scflow.scope" })).find((scope) => !scope.parent_scope && !scope.owner_actor);
    expect(await scopeOf(String(a.id))).toBe(global.id);
  });
  test("actor type extension defaults and updates are shared by nodes in every graph", async () => {
    const { mcl, locator, actorId } = await withActor();
    const g = await ensureGraph(mcl, locator);
    await placeActors(mcl, locator, g, [actorId], { x: 0, y: 0 });
    expect((await projectNodes(mcl, locator, g, "en"))[0]?.style.shape).toBe("round-rectangle");
    const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
    const typeId = typeof actor.type === "string" ? actor.type : actor.type.id;
    const [type] = await run(mcl, locator, { kind: "query", schema: "scflow.actor_type", filters: { id: typeId } });
    expect(type.graph).toMatchObject({ color: "#3b82f6", icon: "", icon_variant: "outline", shape: "round-rectangle", label_position: "inside" });
    const [otherGraph] = await run(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { name: { en: "Information" } } });
    await placeActors(mcl, locator, otherGraph.id, [actorId], { x: 10, y: 20 });
    await run(mcl, locator, { kind: "update", schema: "scflow.actor_type", filters: { id: typeId }, input: { graph: { color: "#ff0000", shape: "ellipse", icon: "truck", icon_variant: "silhouette", label_position: "above" } } });
    const [n] = await projectNodes(mcl, locator, g, "en");
    expect(n?.style).toMatchObject({ color: "#ff0000", shape: "ellipse", icon: "truck", iconVariant: "silhouette", labelPosition: "above" });
    expect((await projectNodes(mcl, locator, otherGraph.id, "en"))[0]?.style).toEqual(n?.style);
  });

  test("refuses to delete an actor still connected by a flow; deleting the flow first frees the actor", async () => {
    const { mcl, locator, actorId } = await withActor();
    const graph = await ensureGraph(mcl, locator);
    const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
    const [other] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Other", type: actor.type } });
    const [itemType] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Goods" }, domain: "physical" } });
    await run(mcl, locator, { kind: "create", schema: "scflow.item", input: { name: "Box", type: itemType.id } });
    const [source, target] = await placeActors(mcl, locator, graph, [actorId, String(other.id)], { x: 30, y: 40 });
    if (!source || !target) throw new Error("Missing test nodes");
    await createEdge(mcl, locator, graph, source, target);
    const [secondGraph] = await run(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { name: { en: "Second" } } });
    await placeActors(mcl, locator, String(secondGraph.id), [actorId], { x: 90, y: 100 });
    expect(await projectNodes(mcl, locator, graph, "en")).toHaveLength(2);
    expect(await projectEdges(mcl, locator, graph, "en")).toHaveLength(1);
    await expect(
      writeRecords(mcl, locator, { kind: "delete", schema: "scflow.actor", filters: { id: actorId } }),
    ).rejects.toMatchObject({ code: "constraint_violation" });
    const [flow] = await run(mcl, locator, { kind: "query", schema: "scflow.flow" });
    await run(mcl, locator, { kind: "delete", schema: "scflow.flow", filters: { id: flow.id } });
    // The actor still holds the item of the flow, which goes with it.
    await executeModelAction(mcl, locator, "scflow/delete_actor", { id: actorId, cascade: true });
    expect((await projectNodes(mcl, locator, graph, "en")).map((n) => n.actorId)).toEqual([String(other.id)]);
    expect(await projectNodes(mcl, locator, String(secondGraph.id), "en")).toEqual([]);
    expect(await projectEdges(mcl, locator, graph, "en")).toEqual([]);
  });

  test("a style is set on its actor type, and a facet has no action to create it alone", async () => {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const [type] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Warehouse" }, domains: ["physical"], graph: { shape: "hexagon", color: "#008800" } } });
    expect(type.graph).toMatchObject({ shape: "hexagon", color: "#008800" });
    await expect(run(mcl, locator, { kind: "create", schema: "graph.graph_node_style", input: { actor_type: type.id } })).rejects.toThrow("graph/create_graph_node_style");
  });
});

import { executeModelAction, projectActorTypePalette } from "scflow-graph-core";
test("palette lists actor types on a grid with their style, sorted by label", async () => {
  const { mcl, locator } = await createTestDocument(ALL as never);
  await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Warehouse" }, domains: ["physical"], graph: { color: "#aa2244" } } });
  await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
  await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Customer" }, domains: ["physical"] } });
  const p = await projectActorTypePalette(mcl, locator, "en", { columns: 2, cell: 100 });
  expect(p.map((n) => n.label)).toEqual(["Customer", "Plant", "Warehouse"]);
  expect(p.map((n) => [n.x, n.y])).toEqual([[0, 0], [100, 0], [0, 100]]);
  expect(p[2]!.style.color).toBe("#aa2244");
});

describe("graph edges", () => {
  async function pair(sourceDomains: string[], targetDomains: string[]) {
    const { mcl, locator } = await createTestDocument(ALL as never);
    const graph = await ensureGraph(mcl, locator);
    const [sourceType, targetType] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: [
      { name: { en: "Source" }, domains: sourceDomains },
      { name: { en: "Target" }, domains: targetDomains },
    ] });
    const [sourceActor, targetActor] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: [
      { name: "A", type: sourceType.id },
      { name: "B", type: targetType.id },
    ] });
    const [source, target] = await placeActors(mcl, locator, graph, [sourceActor.id, targetActor.id], { x: 0, y: 0 });
    if (!source || !target) throw new Error("Missing test nodes");
    // A flow always carries an item: a gesture between two actors takes one they can both hold.
    const [itemType] = await run(mcl, locator, { kind: "create", schema: "scflow.item_type", input: { name: { en: "Goods" }, domain: "physical" } });
    await run(mcl, locator, { kind: "create", schema: "scflow.item", input: [{ name: "Box", type: itemType.id }, { name: "Crate", type: itemType.id }] });
    return { mcl, locator, graph, source, target, sourceActor, targetActor };
  }

  test("drop validation reads common domains without writing and rejects incompatible actors", async () => {
    const { mcl, locator, graph, source, target } = await pair(["physical"], ["information"]);
    expect(await getEdgeDomains(mcl, locator, graph, source, target)).toEqual([]);
    expect(await createEdge(mcl, locator, graph, source, target)).toEqual([]);
    expect(await run(mcl, locator, { kind: "query", schema: "scflow.flow" })).toEqual([]);
    expect(await projectEdges(mcl, locator, graph, "en")).toEqual([]);
  });

  test("a gesture creates one linked business flow when the actors share a domain", async () => {
    const { mcl, locator, graph, source, target, sourceActor, targetActor } = await pair(["physical", "information", "service"], ["physical", "information", "financial"]);
    expect(await getEdgeDomains(mcl, locator, graph, source, target)).toEqual(["physical", "information"]);
    expect(await run(mcl, locator, { kind: "query", schema: "scflow.flow" })).toEqual([]);
    expect(await createEdge(mcl, locator, graph, source, target)).toHaveLength(1);
    const flows = await run(mcl, locator, { kind: "query", schema: "scflow.flow" });
    expect(flows).toHaveLength(1);
    for (const flow of flows) expect(flow).toMatchObject({ source: sourceActor.id, destination: targetActor.id });
    const edges = await projectEdges(mcl, locator, graph, "en");
    expect(edges.flatMap((edge) => edge.flowIds ?? [])).toEqual(flows.map((flow) => flow.id));
    for (const edge of edges) expect(edge).toMatchObject({ source, target, kind: "flow_group" });
    expect(await run(mcl, locator, { kind: "query", schema: "graph.graph_edge" })).toEqual([]);
  });

  test("repeated gestures allow multiple flows with the same actors and domain, each carrying another item", async () => {
    const { mcl, locator, graph, source, target } = await pair(["physical"], ["physical"]);
    const first = await createEdge(mcl, locator, graph, source, target);
    const second = await createEdge(mcl, locator, graph, source, target);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    expect(await run(mcl, locator, { kind: "query", schema: "scflow.flow" })).toHaveLength(2);
    // Two flows without a route between the same actors are drawn as one grouped edge.
    const [group, ...others] = await projectEdges(mcl, locator, graph, "en");
    expect(others).toEqual([]);
    expect(group).toMatchObject({ kind: "flow_group", source, target });
    expect(group!.flowIds).toHaveLength(2);
    await removeNodes(mcl, locator, graph, [source]);
    expect(await projectEdges(mcl, locator, graph, "en")).toEqual([]);
    expect(await run(mcl, locator, { kind: "query", schema: "scflow.flow" })).toHaveLength(2);
  });

  test("invalid endpoints or nodes outside the graph create nothing", async () => {
    const { mcl, locator, graph, source, target } = await pair(["physical"], ["physical"]);
    expect(await createEdge(mcl, locator, graph, source, source)).toEqual([]);
    expect(await createEdge(mcl, locator, graph, source, "missing")).toEqual([]);
    const [other] = await run(mcl, locator, { kind: "create", schema: "graph.flow_graph", input: { name: { en: "Other" } } });
    expect(await createEdge(mcl, locator, other.id, source, target)).toEqual([]);
    expect(await run(mcl, locator, { kind: "query", schema: "scflow.flow" })).toEqual([]);
  });
});

describe("scflow-graph-core lanes", () => {
  async function withScopes() {
    const doc = await createTestDocument(ALL as never);
    const [s1] = await run(doc.mcl, doc.locator, { kind: "create", schema: "scflow.scope", input: { name: { en: "North", fr: "Nord" } } });
    const [s2] = await run(doc.mcl, doc.locator, { kind: "create", schema: "scflow.scope", input: { name: { en: "South" } } });
    const g = await ensureGraph(doc.mcl, doc.locator);
    return { ...doc, graph: g, scopeIds: [String(s1.id), String(s2.id)] };
  }

  test("one lane per scope, titled and styled from the scope, orphans pruned", async () => {
    const { mcl, locator, graph, scopeIds } = await withScopes();
    expect(await projectLanes(mcl, locator, graph, "en")).toHaveLength(0);
    await addScopeLanes(mcl, locator, graph, scopeIds, { x: 0, y: 0 });
    let lanes = await projectLanes(mcl, locator, graph, "fr");
    expect(lanes).toHaveLength(2);
    expect(lanes[0]).toMatchObject({ scopeId: scopeIds[0], title: "Nord", color: "#64748b", x: 0, y: 0, width: DEFAULT_LANE_WIDTH, height: DEFAULT_LANE_HEIGHT });
    expect(lanes[1]).toMatchObject({ scopeId: scopeIds[1], title: "South", x: DEFAULT_LANE_WIDTH + LANE_GAP, y: 0 });
    // Idempotent: dropping again adds no duplicate lane.
    expect(await addScopeLanes(mcl, locator, graph, scopeIds, { x: 0, y: 0 })).toEqual([]);
    expect(await projectLanes(mcl, locator, graph, "en")).toHaveLength(2);
    // Style comes from the scope's flattened extension fields.
    await run(mcl, locator, { kind: "update", schema: "scflow.scope", filters: { id: scopeIds[0] }, input: { graph: { color: "#dc2626" } } });
    await executeModelAction(mcl, locator, "graph/set_lane_group", { id: scopeIds[0], group: "coast" });
    lanes = await projectLanes(mcl, locator, graph, "en");
    expect(lanes[0]).toMatchObject({ title: "North", color: "#dc2626", group: "coast" });
    // Deleting a scope prunes its lane.
    await run(mcl, locator, { kind: "delete", schema: "scflow.scope", filters: { id: scopeIds[1] } });
    lanes = await projectLanes(mcl, locator, graph, "en");
    expect(lanes.map((l) => l.scopeId)).toEqual([scopeIds[0]]);
  });

  test("a node is drawn in the lane of the scope of its actor, and what is inside an actor is not on the page", async () => {
    const { mcl, locator, graph, scopeIds } = await withScopes();
    const [northLane] = await addScopeLanes(mcl, locator, graph, scopeIds, { x: 0, y: 0 });
    const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Lyon", type: t.id, scope: scopeIds[0] } });
    const [b] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Nice", type: t.id } });
    const [child] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Line", type: t.id, inside: a.id } });
    await placeActors(mcl, locator, graph, [String(a.id), String(b.id), String(child.id)], { x: 10, y: 10 });
    expect((await projectNodes(mcl, locator, graph, "en")).map((n) => n.actorId)).toEqual([String(a.id), String(b.id)]);
    const laneOf = async (id: string) => (await projectNodes(mcl, locator, graph, "en")).find((n) => n.actorId === id)?.laneId;
    expect(await laneOf(String(a.id))).toBe(northLane);
    expect(await laneOf(String(b.id))).toBeUndefined();
    const { laneOf: lanes, nodes } = await nodeLanes(mcl, locator, graph);
    expect(nodes.map((n) => lanes.get(String(n.id)))).toEqual([northLane, undefined, undefined]);
    // Nothing about lanes is stored on these nodes: the lane of a node is derived from the model.
    for (const node of await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph } })) expect(node.lane ?? null).toBeNull();
  });

  test("dropping a scope draws the nodes of its actors in the new lane", async () => {
    const { mcl, locator, graph, scopeIds } = await withScopes();
    const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Lyon", type: t.id, scope: scopeIds[1] } });
    await placeActors(mcl, locator, graph, [String(a.id)], { x: 0, y: 0 });
    const [laneId] = await addScopeLanes(mcl, locator, graph, [scopeIds[1]!], { x: 30, y: 40 });
    expect((await projectNodes(mcl, locator, graph, "en"))[0]!.laneId).toBe(laneId);
    expect((await projectLanes(mcl, locator, graph, "en"))[0]).toMatchObject({ scopeId: scopeIds[1], x: 30, y: 40 });
  });

  test("lane geometry, node lane moves and scope grouping persist", async () => {
    const { mcl, locator, graph, scopeIds } = await withScopes();
    await addScopeLanes(mcl, locator, graph, scopeIds, { x: 0, y: 0 });
    const lanes = await projectLanes(mcl, locator, graph, "en");
    await applyLaneGeometries(mcl, locator, [{ id: lanes[0]!.id, x: 40, y: 50, width: 1000, height: 300 }]);
    expect((await projectLanes(mcl, locator, graph, "en"))[0]).toMatchObject({ x: 40, y: 50, width: 1000, height: 300 });
    // An actor dropped into a lane takes the scope of the lane.
    const [t] = await run(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Plant" }, domains: ["physical"] } });
    const [a] = await run(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name: "Lyon", type: t.id } });
    await placeActors(mcl, locator, graph, [String(a.id)], { x: 0, y: 0 });
    await syncActorScope(mcl, locator, String(a.id), lanes[1]!.id);
    expect((await projectNodes(mcl, locator, graph, "en"))[0]!.laneId).toBe(lanes[1]!.id);
    // Grouping a lane writes the group on the lane of its graph, never on the scope.
    await setLaneGroup(mcl, locator, lanes[1]!.id, "coast");
    const [grouped] = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { id: lanes[1]!.id } });
    expect(grouped.group).toBe("coast");
    const [scope] = await run(mcl, locator, { kind: "query", schema: "scflow.scope", filters: { id: scopeIds[1] } });
    expect(scope.graph?.group).toBeUndefined();
    expect((await projectLanes(mcl, locator, graph, "en"))[1]).toMatchObject({ group: "coast" });
    await setLaneGroup(mcl, locator, lanes[1]!.id, null);
    expect((await projectLanes(mcl, locator, graph, "en"))[1]!.group).toBeUndefined();
  });
});
