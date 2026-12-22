import { expect, test } from "bun:test";
import { refId } from "scflow-graph-core";
import { graphImportFollowUp } from "../plugins/scflow/src/actions";
import { createModulesRuntime } from "./helpers/runtime";

const ENVELOPE = { type: "scflow-model", title: "T" };

/** The sheets of a small model: two scopes, three actors, two flows, a held item, a transformation. */
async function sheetsOfModel() {
  const source = createModulesRuntime();
  await source.createDocument("source", ["scflow:core"], ENVELOPE);
  const run = (id: string, params: Record<string, unknown>) => source.runModelAction("source", id, params);
  await run("scflow/create_actor_type", { name: "Plant" });
  await run("scflow/create_scope", { name: "North" });
  await run("scflow/create_scope", { name: "South" });
  for (const [name, scope] of [["A", "North"], ["B", "North"], ["C", "South"]] as const) await run("scflow/create_actor", { type: "Plant", name, scope });
  await run("scflow/create_flow", { source: "A", destination: "B" });
  await run("scflow/create_flow", { source: "B", destination: "C" });
  await run("scflow/create_item_type", { name: "Part", domain: "physical" });
  await run("scflow/create_item", { name: "Part A", type: "Part" });
  await run("scflow/hold_item", { actor: "A", item: "Part A" });
  await run("scflow/create_transformation_type", { name: "Assembly" });
  await run("scflow/create_transformation", { name: "Assemble", type: "Assembly", actor: "B" });
  return (await source.exportSheets("source")).sheets;
}

async function target() {
  const runtime = createModulesRuntime();
  await runtime.createDocument("target", ["scflow:core", "scflow:graph"], ENVELOPE);
  runtime.registerImportFollowUp(graphImportFollowUp({}));
  const locator = runtime.locatorOf("target");
  const query = async (schema: string) => (await runtime.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  return { runtime, query };
}

test("an import that asks for it shows what it created in a graph, with one undo step", async () => {
  const sheets = await sheetsOfModel();
  const { runtime, query } = await target();
  await runtime.history.begin("target", "Import");
  const report = await runtime.importSheets("target", sheets, { place: true });
  expect(report.ok).toBe(true);
  const { delta } = await runtime.history.prepare("target");
  await runtime.history.commit("target");

  const actors = await query("scflow.actor");
  const nodes = await query("graph.graph_node");
  const kinds = (kind: string) => nodes.filter((node) => node.kind === kind);
  expect(kinds("actor")).toHaveLength(3);
  // A was given Part A and B transforms: both are open and show what their flows carry. C stays a plain node.
  const held = await query("scflow.item_at_actor");
  const ownerName = (node: Record<string, unknown>) => actors.find((a) => a.id === refId(held.find((h) => h.id === refId(node.item_at_actor))?.actor))?.name;
  expect(new Set(kinds("item_at_actor").map(ownerName))).toEqual(new Set(["A", "B"]));
  expect(kinds("item_at_actor")).toHaveLength(3);
  expect(kinds("transformation")).toHaveLength(1);
  // The edges are drawn from the model: none is stored.
  expect(await query("graph.graph_edge")).toHaveLength(0);
  expect((await query("graph.graph_lane")).map((lane) => lane.scope).length).toBe(2);
  const at = (name: string) => nodes.find((node) => refId(node.actor) === actors.find((actor) => actor.name === name)?.id);
  expect(Number(at("B")?.x)).toBeGreaterThan(Number(at("A")?.x));

  await runtime.history.begin("target", "undo");
  await runtime.history.revert("target", delta);
  await runtime.history.prepare("target");
  await runtime.history.commit("target");
  expect(await query("scflow.actor")).toHaveLength(0);
  expect(await query("graph.graph_node")).toHaveLength(0);
});

test("an import that does not ask for it, a preview and a refused import show nothing", async () => {
  const sheets = await sheetsOfModel();
  const { runtime, query } = await target();
  await runtime.history.begin("target", "Import");
  await runtime.importSheets("target", sheets, { dryRun: true, place: true });
  expect(await query("graph.graph_node")).toHaveLength(0);
  const report = await runtime.importSheets("target", sheets);
  expect(report.ok).toBe(true);
  expect(await query("scflow.actor")).toHaveLength(3);
  expect(await query("graph.graph_node")).toHaveLength(0);
  await runtime.history.prepare("target");
  await runtime.history.commit("target");
});

test("a refused import places nothing", async () => {
  const sheets = await sheetsOfModel();
  const broken = sheets.map((sheet) => sheet.name === "actor" ? { ...sheet, rows: sheet.rows.map((row, i) => i === 0 ? { ...row, type: "Missing" } : row) } : sheet);
  const { runtime, query } = await target();
  await runtime.history.begin("target", "Import");
  const report = await runtime.importSheets("target", broken, { place: true });
  expect(report.ok).toBe(false);
  await runtime.history.prepare("target");
  await runtime.history.commit("target");
  expect(await query("graph.graph_node")).toHaveLength(0);
  expect(await query("graph.flow_graph")).toHaveLength(0);
});

test("a document already holding a graph gets the new elements in it, not a second graph", async () => {
  const sheets = await sheetsOfModel();
  const { runtime, query } = await target();
  await runtime.history.begin("target", "Import");
  await runtime.importSheets("target", sheets.filter((sheet) => ["actor_type", "scope", "actor"].includes(sheet.name)), { place: true });
  await runtime.importSheets("target", sheets, { place: true });
  await runtime.history.prepare("target");
  await runtime.history.commit("target");
  expect(await query("graph.flow_graph")).toHaveLength(1);
  expect((await query("graph.graph_node")).filter((node) => node.kind === "actor")).toHaveLength(3);
  expect(await query("graph.graph_edge")).toHaveLength(0);
});

test("a plan that fails before any write leaves the import in place, unplaced, with a warning", async () => {
  const sheets = await sheetsOfModel();
  const runtime = createModulesRuntime();
  await runtime.createDocument("target", ["scflow:core", "scflow:graph"], ENVELOPE);
  const warnings: unknown[] = [];
  // A graph whose read fails: the plan cannot be made, and nothing was written for it.
  runtime.registerImportFollowUp(graphImportFollowUp({ onPlaceFailed: (error) => warnings.push(error), graphName: undefined as never, viewKeyOf: () => { throw new Error("no plan"); } }));
  const locator = runtime.locatorOf("target");
  await runtime.history.begin("target", "Import");
  const report = await runtime.importSheets("target", sheets, { place: true });
  await runtime.history.prepare("target");
  await runtime.history.commit("target");
  expect(report.ok).toBe(true);
  expect(warnings).toHaveLength(1);
  const query = async (schema: string) => (await runtime.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Record<string, unknown>[];
  expect((await query("scflow.actor")).length).toBe(3);
  expect((await query("graph.graph_node")).length).toBe(0);
});

test("without a warning handler, a failed plan still refuses the import", async () => {
  const sheets = await sheetsOfModel();
  const runtime = createModulesRuntime();
  await runtime.createDocument("target", ["scflow:core", "scflow:graph"], ENVELOPE);
  runtime.registerImportFollowUp(graphImportFollowUp({ viewKeyOf: () => { throw new Error("no plan"); } }));
  await runtime.history.begin("target", "Import");
  await expect(runtime.importSheets("target", sheets, { place: true })).rejects.toThrow("no plan");
});

test("an import shows the raw material and the products of a transforming plant, and leaves the others plain", async () => {
  const source = createModulesRuntime();
  await source.createDocument("source", ["scflow:core"], ENVELOPE);
  const run = (id: string, params: Record<string, unknown>) => source.runModelAction("source", id, params);
  await run("scflow/create_actor_type", { name: "Plant" });
  await run("scflow/create_item_type", { name: "Part", domain: "physical" });
  for (const name of ["Raw", "Finished 1", "Finished 2"]) await run("scflow/create_item", { name, type: "Part" });
  for (const name of ["Supplier", "Plant", "Customer"]) await run("scflow/create_actor", { type: "Plant", name });
  await run("scflow/create_flow", { source: "Supplier", destination: "Plant", item: "Raw" });
  for (const item of ["Finished 1", "Finished 2"]) await run("scflow/create_flow", { source: "Plant", destination: "Customer", item });
  await run("scflow/create_transformation_type", { name: "Assembly" });
  await run("scflow/create_transformation", { name: "Assemble", type: "Assembly", actor: "Plant" });

  const { runtime, query } = await target();
  expect((await runtime.importSheets("target", (await source.exportSheets("source")).sheets, { place: true })).ok).toBe(true);
  const held = await query("scflow.item_at_actor");
  const actors = await query("scflow.actor");
  const shown = (await query("graph.graph_node")).filter((n) => n.kind === "item_at_actor")
    .map((n) => actors.find((a) => a.id === refId(held.find((h) => h.id === refId(n.item_at_actor))?.actor))?.name);
  expect(shown).toEqual(["Plant", "Plant", "Plant"]);
});

test("the preview proposes the placement first for an empty graph only, and a graph already drawn keeps its nodes where they are", async () => {
  const sheets = await sheetsOfModel();
  const { runtime, query } = await target();
  // No graph yet.
  expect(await runtime.suggestsImportFollowUp("target")).toBe(true);
  const importing = async (imported: typeof sheets) => {
    await runtime.history.begin("target", "Import");
    const report = await runtime.importSheets("target", imported, { place: true });
    expect(report.errors).toEqual([]);
    await runtime.history.prepare("target");
    await runtime.history.commit("target");
  };
  await importing(sheets);
  expect(await runtime.suggestsImportFollowUp("target")).toBe(false);

  const places = async () => new Map((await query("graph.graph_node")).map((node) => [String(node.id), [node.x, node.y]]));
  const drawn = await places();
  // The same model with one actor more: only that one is new.
  await importing(sheets.map((sheet) => sheet.name === "actor" ? { ...sheet, rows: [...sheet.rows, { ...sheet.rows.find((row) => row.name === "C")!, name: "D" }] } : sheet));
  const after = await places();
  for (const [id, at] of drawn) expect(after.get(id)).toEqual(at);
  expect(after.size).toBe(drawn.size + 1);
});
