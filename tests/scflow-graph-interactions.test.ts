/** The interactions that go with the pages of a graph: open, create the interior, move across levels, flows, scope nodes. */
import { expect, test } from "bun:test";
import {
  arrangeGraph, createEdge, createInterior, ensureGraph, hideEntities, holdItemsAtOwner, moveActorsIntoScope, projectLanes, projectNodes, qualifiedScopeName,
  scopeOfDropTarget, scopeToOpen, showEntities, viewKeyOfScope, contentOfNodes, SCOPE_NODE_FLOW_REFUSAL, NO_OWNER_REFUSAL, refId,
} from "scflow-graph-core";
import { refusalMessage } from "../plugins/core-plugin/src/refusal";
import { createTestDocument } from "./helpers/runtime";

type Row = Record<string, unknown>;
const scopeIdOf = (row: Row) => { const v = row.scope; return typeof v === "string" ? v : String((v as Row | undefined)?.id ?? ""); };

async function plant() {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Row) => runtime.runModelAction(docId, id, params) as Promise<Row>;
  const query = async (schema: string, filters: Row = {}) => (await mcl.runCommand(locator, { kind: "query", schema, filters } as never)).after as Row[];
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await exec("scflow/create_item_type", { name: "Part", domain: "physical" });
  for (const name of ["Part A", "Part B"]) await exec("scflow/create_item", { name, type: "Part" });
  const global = await ensureGraph(mcl, locator, "Global", "left-to-right", "graph:Global");
  const make = await exec("scflow/create_scope", { name: "Make" });
  const cell = await exec("scflow/create_scope", { name: "Cell", parent_scope: make.id });
  await exec("scflow/create_actor", { type: "Site", name: "France" });
  await exec("scflow/create_actor", { type: "Site", name: "Press", scope: make.id });
  await exec("scflow/create_actor", { type: "Site", name: "C1", scope: cell.id });
  const id = async (name: string) => String((await query("scflow.actor", { name }))[0]!.id);
  return { exec, query, id, mcl, locator, global, make: String(make.id), cell: String(cell.id) };
}

test("create the interior makes the scope of the actor, opens no graph, and an actor with one keeps it", async () => {
  const f = await plant();
  const before = (await f.query("graph.flow_graph")).length;
  expect(await scopeToOpen(f.mcl, f.locator, { actor: "France" })).toBeUndefined();
  const [france] = await f.query("scflow.actor", { name: "France" });
  const interior = await createInterior(f.mcl, f.locator, String(france!.id));
  expect(await scopeToOpen(f.mcl, f.locator, { actor: String(france!.id) })).toBe(interior);
  expect(await createInterior(f.mcl, f.locator, String(france!.id))).toBe(interior);
  expect((await f.query("scflow.scope", { owner_actor: france!.id }))).toHaveLength(1);
  expect(await f.query("graph.flow_graph")).toHaveLength(before);
  expect(await viewKeyOfScope(f.mcl, f.locator, interior)).toBeUndefined();
});

test("a page is titled with the qualified name of its scope, and the graph of a scope is found by its view key", async () => {
  const f = await plant();
  const [france] = await f.query("scflow.actor", { name: "France" });
  const interior = await createInterior(f.mcl, f.locator, String(france!.id));
  await f.exec("scflow/create_actor", { type: "Site", name: "Lyon", scope: interior });
  const [lyon] = await f.query("scflow.actor", { name: "Lyon" });
  const lyonInterior = await createInterior(f.mcl, f.locator, String(lyon!.id));
  expect(await qualifiedScopeName(f.mcl, f.locator, lyonInterior, "en")).toBe("France / Lyon");
  expect(await qualifiedScopeName(f.mcl, f.locator, f.cell, "en")).toBe("Make / Cell");
  const global = (await f.query("scflow.global_scope"))[0]!;
  expect(await qualifiedScopeName(f.mcl, f.locator, String(global.id), "en")).toBe("");
  await ensureGraph(f.mcl, f.locator, "Lyon", "left-to-right", "graph:lyon", lyonInterior);
  expect(await viewKeyOfScope(f.mcl, f.locator, lyonInterior)).toBe("graph:lyon");
  // Opening a scope node or a lane header names the scope itself.
  expect(await scopeToOpen(f.mcl, f.locator, { scope: f.cell })).toBe(f.cell);
});

test("a move across levels is refused by the model with the flows it names, and the sentence says what to do", async () => {
  const f = await plant();
  const [france] = await f.query("scflow.actor", { name: "France" });
  const interior = await createInterior(f.mcl, f.locator, String(france!.id));
  await f.exec("scflow/create_flow", { source: "Press", destination: "C1", item: "Part A" });
  // Moving C1 into the interior of France takes the flow from Press out of its level.
  const error = await moveActorsIntoScope(f.mcl, f.locator, [String((await f.query("scflow.actor", { name: "C1" }))[0]!.id)], interior).then(() => null, (e: unknown) => e);
  expect(error).not.toBeNull();
  const text = refusalMessage(error);
  expect(text).toMatch(/flow_stays_in_level|level/);
  expect(text).toContain("hold an item at the owner");
  expect(text).toContain("move the flows first");
  // The actor stayed where it was; without a flow a move across levels is accepted.
  expect(scopeIdOf((await f.query("scflow.actor", { name: "C1" }))[0]!)).toBe(f.cell);
  const lone = await f.exec("scflow/create_actor", { type: "Site", name: "Lone", scope: f.cell });
  await moveActorsIntoScope(f.mcl, f.locator, [String(lone.id)], interior);
  expect(scopeIdOf((await f.query("scflow.actor", { name: "Lone" }))[0]!)).toBe(interior);
});

test("a drop on an actor with an interior, or on a scope node, names the scope the actor goes into", async () => {
  const f = await plant();
  const [press] = await f.query("scflow.actor", { name: "Press" });
  const interior = await createInterior(f.mcl, f.locator, String(press!.id));
  await showEntities(f.mcl, f.locator, f.global, { scopes: [f.make] });
  await showEntities(f.mcl, f.locator, f.global, { actors: [await f.id("Press")], scopes: [f.cell] });
  const nodes = await projectNodes(f.mcl, f.locator, f.global, "en");
  const pressNode = nodes.find((n) => n.label === "Press")!, cellNode = nodes.find((n) => n.kind === "scope")!;
  expect(await scopeOfDropTarget(f.mcl, f.locator, nodes, pressNode.id)).toBe(interior);
  expect(await scopeOfDropTarget(f.mcl, f.locator, nodes, cellNode.id)).toBe(f.cell);
  expect(await scopeOfDropTarget(f.mcl, f.locator, nodes, undefined)).toBeUndefined();
  // Moving an actor of the lane into the scope of the node keeps its level: no flow, no refusal.
  const lone = await f.exec("scflow/create_actor", { type: "Site", name: "Lone", scope: f.make });
  await moveActorsIntoScope(f.mcl, f.locator, [String(lone.id)], f.cell);
  expect(scopeIdOf((await f.query("scflow.actor", { name: "Lone" }))[0]!)).toBe(f.cell);
});

test("showing a closed scope creates its scope node in the lane of its container, hiding removes it, and arrange places it", async () => {
  const f = await plant();
  await showEntities(f.mcl, f.locator, f.global, { scopes: [f.make] });
  await showEntities(f.mcl, f.locator, f.global, { actors: [await f.id("Press")] });
  expect((await projectNodes(f.mcl, f.locator, f.global, "en")).map((n) => n.kind)).toEqual(["actor"]);
  const created = await showEntities(f.mcl, f.locator, f.global, { scopes: [f.cell] });
  expect(created).toHaveLength(1);
  let nodes = await projectNodes(f.mcl, f.locator, f.global, "en");
  const node = nodes.find((n) => n.kind === "scope")!;
  expect(node).toMatchObject({ scopeId: f.cell, laneId: nodes.find((n) => n.label === "Press")!.laneId });
  // Showing it again creates nothing.
  expect(await showEntities(f.mcl, f.locator, f.global, { scopes: [f.cell] })).toEqual([]);
  // A flow from Press to C1 is drawn to the scope node, and arrange places both.
  await f.exec("scflow/create_flow", { source: "Press", destination: "C1", item: "Part A" });
  await arrangeGraph(f.mcl, f.locator, f.global);
  nodes = await projectNodes(f.mcl, f.locator, f.global, "en");
  const press = nodes.find((n) => n.label === "Press")!, cell = nodes.find((n) => n.kind === "scope")!;
  expect(cell.x).not.toBe(press.x);
  // Hiding the node removes the record and nothing in the model.
  expect(contentOfNodes(nodes, [cell.id])).toEqual({ scopes: [f.cell] });
  await hideEntities(f.mcl, f.locator, f.global, { scopes: [f.cell] });
  expect((await projectNodes(f.mcl, f.locator, f.global, "en")).some((n) => n.kind === "scope")).toBe(false);
  expect(await f.query("scflow.scope", { id: f.cell })).toHaveLength(1);
});

test("no flow is created on a scope node", async () => {
  const f = await plant();
  await showEntities(f.mcl, f.locator, f.global, { scopes: [f.make] });
  await showEntities(f.mcl, f.locator, f.global, { actors: [await f.id("France"), await f.id("Press")], scopes: [f.cell] });
  const nodes = await projectNodes(f.mcl, f.locator, f.global, "en");
  const france = nodes.find((n) => n.label === "France")!, cell = nodes.find((n) => n.kind === "scope")!;
  await expect(createEdge(f.mcl, f.locator, f.global, france.id, cell.id)).rejects.toThrow(SCOPE_NODE_FLOW_REFUSAL);
  await expect(createEdge(f.mcl, f.locator, f.global, cell.id, france.id)).rejects.toThrow("Open the scope to link its actors");
  expect(await f.query("scflow.flow")).toEqual([]);
});

test("an item dropped on the page of an interior is held at the owner; a page without owner refuses it", async () => {
  const f = await plant();
  const [france] = await f.query("scflow.actor", { name: "France" });
  const interior = await createInterior(f.mcl, f.locator, String(france!.id));
  const page = await ensureGraph(f.mcl, f.locator, "France", "left-to-right", "graph:france", interior);
  const [item] = await f.query("scflow.item", { name: "Part A" });
  await holdItemsAtOwner(f.mcl, f.locator, page, [String(item!.id)]);
  const held = await f.query("scflow.item_at_actor", { actor: france!.id });
  expect(held).toHaveLength(1);
  expect((await projectNodes(f.mcl, f.locator, page, "en")).map((n) => n.kind)).toEqual(["item_at_actor"]);
  await expect(holdItemsAtOwner(f.mcl, f.locator, f.global, [String(item!.id)])).rejects.toThrow(NO_OWNER_REFUSAL);
});

test("the graph of a scope goes with it", async () => {
  const f = await plant();
  const [france] = await f.query("scflow.actor", { name: "France" });
  const interior = await createInterior(f.mcl, f.locator, String(france!.id));
  await ensureGraph(f.mcl, f.locator, "France", "left-to-right", "graph:france", interior);
  await f.exec("scflow/delete_scope", { id: interior });
  expect(await viewKeyOfScope(f.mcl, f.locator, interior)).toBeUndefined();
  expect((await f.query("graph.flow_graph")).map((g) => g.view_key)).toEqual(["graph:Global"]);
});

test("creating the interior of a shown actor draws it as a lane on every page that showed it, and on no other", async () => {
  const f = await plant();
  const second = await ensureGraph(f.mcl, f.locator, "Second", "left-to-right", "graph:Second");
  const unrelated = await ensureGraph(f.mcl, f.locator, "Unrelated", "left-to-right", "graph:Unrelated");
  const france = await f.id("France");
  await showEntities(f.mcl, f.locator, f.global, { actors: [france] });
  await showEntities(f.mcl, f.locator, second, { actors: [france] });
  expect((await projectNodes(f.mcl, f.locator, f.global, "en")).map((n) => n.kind)).toEqual(["actor"]);
  expect(await projectLanes(f.mcl, f.locator, f.global, "en")).toHaveLength(0);
  const interior = await createInterior(f.mcl, f.locator, france);
  for (const graph of [f.global, second]) {
    expect(await projectNodes(f.mcl, f.locator, graph, "en")).toHaveLength(0);
    const lanes = await projectLanes(f.mcl, f.locator, graph, "en");
    expect(lanes).toHaveLength(1);
    expect(await scopeToOpen(f.mcl, f.locator, { actor: france })).toBe(interior);
  }
  expect(await projectNodes(f.mcl, f.locator, unrelated, "en")).toHaveLength(0);
  expect(await projectLanes(f.mcl, f.locator, unrelated, "en")).toHaveLength(0);
  // An actor shown nowhere gets its interior and no lane appears.
  const press = await f.id("Press");
  await createInterior(f.mcl, f.locator, press);
  expect(await projectLanes(f.mcl, f.locator, unrelated, "en")).toHaveLength(0);
});

test("a view just created does not take over the graph a deleted view left under its key", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const scope = (await runtime.runModelAction(docId, "scflow/create_scope", { name: "Make" })) as { id: string };
  await runtime.runModelAction(docId, "graph/ensure_graph", { view_key: "graph:2", name: "Graph", scope: scope.id });
  await runtime.runModelAction(docId, "graph/ensure_graph", { view_key: "graph:2", name: "Graph", replace: true });
  const graphs = ((await mcl.runCommand(locator, { kind: "query", schema: "graph.flow_graph" } as never)).after as Array<Record<string, unknown>>);
  expect(graphs).toHaveLength(1);
  expect(refId(graphs[0]!.scope)).not.toBe(scope.id);
});

test("the page of a scope shows its content when it is prepared, and a page that draws something is left as it is", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument();
  const exec = (id: string, params: Record<string, unknown>) => runtime.runModelAction(docId, id, params) as Promise<{ id: string; graph: string }>;
  await exec("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const make = await exec("scflow/create_scope", { name: "Make" });
  const cell = await exec("scflow/create_scope", { name: "Cell", parent_scope: make.id });
  await exec("scflow/create_scope", { name: "Station", parent_scope: cell.id });
  await exec("scflow/create_actor", { type: "Site", name: "Press", scope: make.id });
  await exec("scflow/create_actor", { type: "Site", name: "C1", scope: cell.id });
  const { graph } = await exec("graph/ensure_graph", { view_key: "graph:make", name: "Graph", scope: make.id });
  const drawn = async () => ({
    lanes: (await projectLanes(mcl, locator, graph, "en")).map((lane) => lane.title),
    nodes: (await projectNodes(mcl, locator, graph, "en")).map((node) => node.label).sort(),
  });
  expect(await drawn()).toEqual({ lanes: ["Cell"], nodes: ["C1", "Press", "Station (0)"] });
  await hideEntities(mcl, locator, graph, { scopes: [cell.id] });
  const kept = await drawn();
  await exec("graph/ensure_graph", { view_key: "graph:make", name: "Graph" });
  expect(await drawn()).toEqual(kept);
  // Opening completes the page with what it lacks.
  await exec("graph/ensure_graph", { view_key: "graph:make", name: "Graph", complete: true });
  expect((await drawn()).lanes).toEqual(["Cell"]);
});
