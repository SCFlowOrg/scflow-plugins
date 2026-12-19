/**
 * The palette of the types of scope: a type dropped on a graph creates a scope of that type, drawn as a lane
 * of the page, and the lane takes its look from the type, unless its scope has a color of its own.
 */
import { expect, test } from "bun:test";
import { createTypeFromPalette, createScopesFromTypes, ensureGraph, projectLanes, projectNodes, projectScopeTypePalette, refId } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";

type Row = Record<string, unknown>;
const at = { x: 0, y: 0 };

async function setup() {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const act = (id: string, params: Row) => core.runModelAction("doc", id, params) as Promise<Row>;
  const query = async (name: string) => (await core.mcl.runCommand(locator, { kind: "query", schema: name } as never)).after as Row[];
  return { core, locator, act, query };
}

test("a model starts without a type: the palette is empty until the first type is created, with its look", async () => {
  const f = await setup();
  expect(await projectScopeTypePalette(f.core.mcl, f.locator, "en")).toEqual([]);
  const id = await createTypeFromPalette(f.core.mcl, f.locator, "scope_type", "en");
  await f.act("graph/style_scope_type", { type: id, color: "#ff0000", icon: "globe" });
  const [tile] = await projectScopeTypePalette(f.core.mcl, f.locator, "en");
  expect(tile).toMatchObject({ id, label: "Scope type", style: { color: "#ff0000", icon: "globe" } });
  expect((await f.query("scflow.scope_type"))).toHaveLength(1);
});

test("a type dropped on a graph creates a scope of that type, drawn as a lane, named after the type", async () => {
  const f = await setup();
  const region = await f.act("scflow/create_scope_type", { name: "Region" });
  const graph = await ensureGraph(f.core.mcl, f.locator);
  const [global] = await f.query("scflow.global_scope");
  const created = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id), String(region.id)], at, "en");
  expect(created).toHaveLength(2);
  const scopes = (await f.query("scflow.scope")).filter((scope) => created.includes(String(scope.id)));
  expect(scopes.map((scope) => (scope.name as Record<string, string>).en).sort()).toEqual(["Region", "Region 2"]);
  expect(scopes.every((scope) => refId(scope.type) === String(region.id) && refId(scope.parent_scope) === String(global!.id))).toBe(true);
  const lanes = await projectLanes(f.core.mcl, f.locator, graph, "en");
  expect(lanes.map((lane) => lane.scopeId).sort()).toEqual([...created].sort());
});

test("a lane takes the color and the icon of its type, and a color of its own wins over the type", async () => {
  const f = await setup();
  const region = await f.act("scflow/create_scope_type", { name: "Region" });
  await f.act("graph/style_scope_type", { type: region.id, color: "#112233", icon: "globe" });
  const graph = await ensureGraph(f.core.mcl, f.locator);
  const [first, second] = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id), String(region.id)], at, "en");
  let lanes = await projectLanes(f.core.mcl, f.locator, graph, "en");
  expect(lanes.map((lane) => [lane.color, lane.icon])).toEqual([["#112233", "globe"], ["#112233", "globe"]]);
  await f.act("graph/style_scope", { scope: second!, color: "#445566" });
  lanes = await projectLanes(f.core.mcl, f.locator, graph, "en");
  expect(lanes.find((lane) => lane.scopeId === first)!.color).toBe("#112233");
  expect(lanes.find((lane) => lane.scopeId === second)!.color).toBe("#445566");
  // The type changes: the lanes without a color of their own follow it.
  await f.act("graph/style_scope_type", { type: region.id, color: "#778899" });
  lanes = await projectLanes(f.core.mcl, f.locator, graph, "en");
  expect(lanes.map((lane) => lane.color).sort()).toEqual(["#445566", "#778899"]);
});

test("a type dropped on the page of an interior creates a lane of that interior", async () => {
  const f = await setup();
  await f.act("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  const plant = await f.act("scflow/create_actor", { name: "Lyon", type: "Plant" });
  const interior = await f.act("scflow/create_scope", { name: "Lyon interior", owner_actor: String(plant.id) });
  const region = await f.act("scflow/create_scope_type", { name: "Line" });
  const graph = await ensureGraph(f.core.mcl, f.locator, "Lyon", "left-to-right", "graph:2", String(interior.id));
  const [created] = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id)], at, "en");
  const scope = (await f.query("scflow.scope")).find((row) => String(row.id) === created)!;
  expect(refId(scope.parent_scope)).toBe(String(interior.id));
  expect((await projectLanes(f.core.mcl, f.locator, graph, "en")).map((lane) => lane.scopeId)).toEqual([created]);
});

test("a type dropped on a lane creates a scope inside its scope, drawn as a scope node in that lane", async () => {
  const f = await setup();
  const region = await f.act("scflow/create_scope_type", { name: "Region" });
  const graph = await ensureGraph(f.core.mcl, f.locator);
  const [outer] = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id)], at, "en");
  const [lane] = await projectLanes(f.core.mcl, f.locator, graph, "en");
  const [inner] = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id)], { x: 80, y: 120 }, "en", { laneId: lane!.id });
  const scope = (await f.query("scflow.scope")).find((row) => String(row.id) === inner)!;
  expect(refId(scope.parent_scope)).toBe(outer!);
  expect(await projectLanes(f.core.mcl, f.locator, graph, "en")).toHaveLength(1);
  const node = (await projectNodes(f.core.mcl, f.locator, graph, "en")).find((n) => n.kind === "scope")!;
  expect(node).toMatchObject({ scopeId: inner, laneId: lane!.id, style: { icon: "" } });
  await f.act("graph/style_scope_type", { type: region.id, icon: "globe" });
  expect((await projectNodes(f.core.mcl, f.locator, graph, "en")).find((n) => n.kind === "scope")!.style.icon).toBe("globe");
  // Dropped on that node, the type goes one level further down, where this page draws nothing.
  const [deep] = await createScopesFromTypes(f.core.mcl, f.locator, graph, [String(region.id)], { x: 80, y: 120 }, "en", { laneId: lane!.id, nodeId: node.id });
  expect(refId((await f.query("scflow.scope")).find((row) => String(row.id) === deep)!.parent_scope)).toBe(inner!);
  expect((await projectNodes(f.core.mcl, f.locator, graph, "en")).filter((n) => n.kind === "scope")).toHaveLength(1);
});
