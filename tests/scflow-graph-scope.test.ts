/**
 * The actor of a graph, and the lanes that carry their group and order: the schema of `scflow:graph`,
 * its rules, `graph/ensure_graph` with an actor, and what the deletion of a scope takes with it.
 */
import { expect, test } from "bun:test";
import fs from "node:fs";
import { readModuleManifest } from "@scfloworg/core";
import { addScopeLanes, ensureGraph, graphActorOf, placeActors, refId } from "scflow-graph-core";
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
  return { core, locator, act, query, write };
}

test("the schema gives a graph its actor, and its lanes their group and order", () => {
  expect(propertyNames("flow_graph")).toContain("actor");
  expect(propertyNames("flow_graph")).not.toContain("scope");
  expect(propertyNames("flow_graph")).not.toContain("context_actor");
  expect(propertyNames("flow_graph")).not.toContain("show_external");
  expect(propertyNames("graph_lane")).toEqual(expect.arrayContaining(["group", "group_index"]));
  expect(propertyNames("graph_lane_style")).not.toEqual(expect.arrayContaining(["group"]));
  expect(propertyNames("graph_lane_style")).not.toEqual(expect.arrayContaining(["group_index"]));
  expect(propertyNames("graph_node")).not.toContain("lane");
  expect(propertyNames("graph_node")).not.toContain("scope");
  expect(propertyNames("graph_node")).not.toContain("collapsed");
  const kinds = (manifest.scalar_types as { name: string; enum?: string[] }[]).find((type) => type.name === "graph_node_kind")!;
  expect(kinds.enum).not.toContain("scope");
  expect((manifest.actions as { id: string }[]).map((action) => action.id)).not.toContain("graph/fold_actor");
});

test("a graph shows the network, or the inside of the actor given", async () => {
  const f = await setup();
  const first = await ensureGraph(f.core.mcl, f.locator);
  expect(await graphActorOf(f.core.mcl, f.locator, first)).toBeUndefined();

  await f.act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const site = await f.act("scflow/create_actor", { type: "Site", name: "Lyon" });
  const given = await ensureGraph(f.core.mcl, f.locator, "Lyon", "left-to-right", "graph:2", String(site.id));
  expect(await graphActorOf(f.core.mcl, f.locator, given)).toBe(String(site.id));

  // The action takes the actor by its name; an existing graph keeps its context.
  const byAction = await f.act("graph/ensure_graph", { view_key: "graph:3", name: "Named", actor: "Lyon" }) as { graph: string };
  expect(await graphActorOf(f.core.mcl, f.locator, byAction.graph)).toBe(String(site.id));
  await f.act("graph/ensure_graph", { view_key: "graph:3", name: "Named" });
  expect(await graphActorOf(f.core.mcl, f.locator, byAction.graph)).toBe(String(site.id));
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

test("deleting a scope deletes its lanes, and keeps its actors and their nodes", async () => {
  const f = await setup();
  const north = await f.act("scflow/create_scope", { name: "North" });
  const south = await f.act("scflow/create_scope", { name: "South" });
  await f.act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const site = await f.act("scflow/create_actor", { type: "Site", name: "Lyon", scope: String(north.id) });
  const keep = await f.act("scflow/create_actor", { type: "Site", name: "Nice", scope: String(south.id) });
  const global = await ensureGraph(f.core.mcl, f.locator, "Global", "left-to-right", "graph:1");
  await addScopeLanes(f.core.mcl, f.locator, global, [String(north.id), String(south.id)], { x: 0, y: 0 });
  await placeActors(f.core.mcl, f.locator, global, [String(site.id), String(keep.id)], { x: 10, y: 10 });

  await f.act("scflow/delete_scope", { id: String(north.id) });
  expect((await f.query("graph.graph_lane")).map((lane) => refId(lane.scope))).toEqual([String(south.id)]);
  expect((await f.query("graph.graph_node")).map((node) => refId(node.actor)).sort()).toEqual([String(site.id), String(keep.id)].sort());
  await f.core.disposeDocument("doc");
});
