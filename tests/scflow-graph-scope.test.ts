/**
 * The scope of a graph, and the lanes that carry their group and order: the schema of `scflow:graph`,
 * its rules, `graph/ensure_graph` with a scope, and what the deletion of a scope takes with it.
 */
import { expect, test } from "bun:test";
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { addScopeLanes, ensureGraph, graphScopeOf, placeActors, refId } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { writeRecords } from "./helpers/records";

type Row = Record<string, unknown>;
const manifest = readModuleManifest(fs.readFileSync("packages/scflow-graph-core/module.yaml", "utf8"));
const schema = (name: string) => (manifest.schemas as { name: string; properties?: { name: string }[] }[]).find((entry) => entry.name === name)!;
const propertyNames = (name: string) => schema(name).properties!.map((property) => property.name);

async function setup() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const act = (id: string, params: Row) => core.runModelAction("doc", id, params) as Promise<Row>;
  const query = async (name: string, filters?: Row) => (await core.mcl.runCommand(locator, { kind: "query", schema: name, ...(filters ? { filters } : {}) } as never)).after as Row[];
  const write = (command: Row) => writeRecords(core.mcl, locator, command as never);
  const [global] = await query("scflow.global_scope");
  return { core, locator, act, query, write, global: String(global!.id) };
}

test("the schema gives a graph its scope, and its lanes their group and order", () => {
  expect(propertyNames("flow_graph")).toContain("scope");
  expect(propertyNames("flow_graph")).not.toContain("context_actor");
  expect(propertyNames("flow_graph")).not.toContain("show_external");
  expect(propertyNames("graph_lane")).toEqual(expect.arrayContaining(["group", "group_index"]));
  expect(propertyNames("graph_lane_style")).not.toEqual(expect.arrayContaining(["group"]));
  expect(propertyNames("graph_lane_style")).not.toEqual(expect.arrayContaining(["group_index"]));
  expect(propertyNames("graph_node")).toContain("lane");
  expect(propertyNames("graph_node")).not.toContain("collapsed");
  const kinds = (manifest.scalar_types as { name: string; enum?: string[] }[]).find((type) => type.name === "graph_node_kind")!;
  expect(kinds.enum).toContain("scope");
  expect((manifest.actions as { id: string }[]).map((action) => action.id)).not.toContain("graph/fold_actor");
});

test("a graph is created with the global scope, or with the scope given", async () => {
  const f = await setup();
  const first = await ensureGraph(f.core.mcl, f.locator);
  expect(refId((await f.query("graph.flow_graph", { id: first }))[0]!.scope)).toBe(f.global);
  expect((await graphScopeOf(f.core.mcl, f.locator, first)).scopeId).toBe(f.global);

  const plant = await f.act("scflow/create_scope", { name: "Plant" });
  const given = await ensureGraph(f.core.mcl, f.locator, "Plant", "left-to-right", "graph:2", String(plant.id));
  expect((await graphScopeOf(f.core.mcl, f.locator, given)).scopeId).toBe(String(plant.id));

  // The action takes the scope by its name; an existing graph keeps its page.
  const byAction = await f.act("graph/ensure_graph", { view_key: "graph:3", name: "Named", scope: "Plant" }) as { graph: string };
  expect((await graphScopeOf(f.core.mcl, f.locator, byAction.graph)).scopeId).toBe(String(plant.id));
  await f.act("graph/ensure_graph", { view_key: "graph:3", name: "Named" });
  expect((await graphScopeOf(f.core.mcl, f.locator, byAction.graph)).scopeId).toBe(String(plant.id));

  // The graph of a scope that is the interior of an actor has an owner.
  await f.act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const site = await f.act("scflow/create_actor", { type: "Site", name: "Lyon" });
  const interior = await f.act("scflow/create_scope", { name: "Lyon interior", owner_actor: String(site.id) });
  const page = await ensureGraph(f.core.mcl, f.locator, "Lyon", "left-to-right", "graph:4", String(interior.id));
  expect(await graphScopeOf(f.core.mcl, f.locator, page)).toEqual({ scopeId: String(interior.id), ownerActorId: String(site.id) });
  await f.core.disposeDocument("doc");
});

test("a graph created without a scope shows the global scope", async () => {
  const f = await setup();
  const [created] = (await f.write({ kind: "create", schema: "graph.flow_graph", input: { name: { en: "Raw" } } })).after as Row[];
  expect((await graphScopeOf(f.core.mcl, f.locator, String(created!.id))).scopeId).toBe(f.global);
  await f.core.disposeDocument("doc");
});

test("a graph has at most one lane per scope, and the group of a lane belongs to its graph", async () => {
  const f = await setup();
  const scope = await f.act("scflow/create_scope", { name: "North" });
  const one = await ensureGraph(f.core.mcl, f.locator, "One", "left-to-right", "graph:1");
  const two = await ensureGraph(f.core.mcl, f.locator, "Two", "left-to-right", "graph:2");
  const [lane] = await addScopeLanes(f.core.mcl, f.locator, one, [String(scope.id)], { x: 0, y: 0 });
  await addScopeLanes(f.core.mcl, f.locator, two, [String(scope.id)], { x: 0, y: 0 });
  await expect(f.write({ kind: "create", schema: "graph.graph_lane", input: { graph: one, scope: String(scope.id) } })).rejects.toThrow();

  await f.act("graph/set_lane_group", { graph: one, id: "North", group: "G", group_index: 2 });
  const lanes = await f.query("graph.graph_lane");
  expect(lanes.map((entry) => [entry.id === lane, entry.group ?? "", entry.group_index])).toEqual(
    expect.arrayContaining([[true, "G", 2], [false, "", 1]]));
  // Neither the group nor its order is written on the scope.
  const [stored] = await f.query("scflow.scope", { id: String(scope.id) });
  expect((stored!.graph as Row | undefined)?.group).toBeUndefined();
  await f.core.disposeDocument("doc");
});

test("the lane of a node is a lane of its graph", async () => {
  const f = await setup();
  const scope = await f.act("scflow/create_scope", { name: "North" });
  await f.act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const site = await f.act("scflow/create_actor", { type: "Site", name: "Lyon" });
  const one = await ensureGraph(f.core.mcl, f.locator, "One", "left-to-right", "graph:1");
  const two = await ensureGraph(f.core.mcl, f.locator, "Two", "left-to-right", "graph:2");
  await addScopeLanes(f.core.mcl, f.locator, one, [String(scope.id)], { x: 0, y: 0 });
  const [node] = await placeActors(f.core.mcl, f.locator, one, [String(site.id)], { x: 10, y: 10 });
  // The graph one has the lane: the node may name it.
  await f.write({ kind: "update", schema: "graph.graph_node", filters: { id: node! }, input: { lane: String(scope.id) } });
  expect(refId((await f.query("graph.graph_node", { id: node! }))[0]!.lane)).toBe(String(scope.id));
  // The graph two has none.
  const [other] = await placeActors(f.core.mcl, f.locator, two, [String(site.id)], { x: 10, y: 10 });
  await expect(f.write({ kind: "update", schema: "graph.graph_node", filters: { id: other! }, input: { lane: String(scope.id) } })).rejects.toThrow();
  await f.core.disposeDocument("doc");
});

test("deleting a scope deletes its graphs, lanes, nodes and edges", async () => {
  const f = await setup();
  const north = await f.act("scflow/create_scope", { name: "North" });
  const south = await f.act("scflow/create_scope", { name: "South" });
  await f.act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const site = await f.act("scflow/create_actor", { type: "Site", name: "Lyon", scope: String(north.id) });
  const keep = await f.act("scflow/create_actor", { type: "Site", name: "Nice", scope: String(south.id) });
  const global = await ensureGraph(f.core.mcl, f.locator, "Global", "left-to-right", "graph:1");
  const page = await ensureGraph(f.core.mcl, f.locator, "North", "left-to-right", "graph:2", String(north.id));
  const other = await ensureGraph(f.core.mcl, f.locator, "South", "left-to-right", "graph:3", String(south.id));
  await addScopeLanes(f.core.mcl, f.locator, global, [String(north.id), String(south.id)], { x: 0, y: 0 });
  await placeActors(f.core.mcl, f.locator, global, [String(site.id), String(keep.id)], { x: 10, y: 10 });
  await f.write({ kind: "create", schema: "graph.graph_edge", input: { graph: global, kind: "flow_group", actor: String(site.id), other_actor: String(keep.id) } });

  await f.act("scflow/delete_scope", { id: String(north.id), cascade: true });
  const graphs = (await f.query("graph.flow_graph")).map((graph) => graph.id);
  expect(graphs).toContain(global);
  expect(graphs).toContain(other);
  expect(graphs).not.toContain(page);
  const lanes = await f.query("graph.graph_lane");
  expect(lanes.map((lane) => refId(lane.scope))).toEqual([String(south.id)]);
  expect((await f.query("graph.graph_node")).map((node) => refId(node.actor))).toEqual([String(keep.id)]);
  expect(await f.query("graph.graph_edge")).toEqual([]);
  await f.core.disposeDocument("doc");
});
