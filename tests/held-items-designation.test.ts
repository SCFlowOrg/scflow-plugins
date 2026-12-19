import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { heldItemReferences, namedReferences, nameScopesOf } from "names-core";
import { csvToSheet, sheetToCsv, sheetsToXlsx, xlsxToSheets } from "spreadsheet-files-core";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { createModulesRuntime } from "./helpers/runtime";

const ENVELOPE = { type: "t", title: "A", languages: ["fr", "en"] };
type Runtime = ReturnType<typeof createModulesRuntime>;
const ui = JSON.parse(fs.readFileSync("plugins/scflow/ui.json", "utf8"));

const query = async (runtime: Runtime, doc: string, schema: string) =>
  (await runtime.mcl.runCommand(runtime.locatorOf(doc), { kind: "query", schema } as never)).after as Record<string, any>[];

/** The plant Lyon with an interior (Line 1, Line 2) and two named held items of Part A, fed by Supplier. */
async function plant(doc = "a") {
  const runtime = createModulesRuntime();
  await runtime.createDocument(doc, ["scflow:core"], ENVELOPE);
  const run = (action: string, params: Record<string, unknown>) => runtime.runModelAction(doc, action, params) as Promise<any>;
  await run("scflow/create_actor_type", { name: "Plant", domains: ["physical"] });
  await run("scflow/create_item_type", { name: "Component", domain: "physical" });
  await run("scflow/create_item", { name: "Part A", type: "Component" });
  await run("scflow/create_actor", { name: "Supplier", type: "Plant" });
  await run("scflow/create_actor", { name: "Lyon", type: "Plant" });
  await run("scflow/create_scope", { name: "Inside", owner_actor: "Lyon" });
  await run("scflow/create_actor", { name: "Line 1", type: "Plant", scope: "Inside" });
  await run("scflow/create_actor", { name: "Line 2", type: "Plant", scope: "Inside" });
  await run("scflow/create_flow", { source: "Supplier", destination: "Lyon", item: "Part A", destination_name: "for Line 1" });
  await run("scflow/create_flow", { source: "Supplier", destination: "Lyon", item: "Part A", destination_name: "for Line 2" });
  await run("scflow/create_flow", { source: "Lyon", destination: "Line 1", item: "Part A", source_name: "for Line 1" });
  await run("scflow/create_flow", { source: "Lyon", destination: "Line 2", item: "Part A", source_name: "for Line 2" });
  return { runtime, run, doc };
}

async function importInto(runtime: Runtime, doc: string, sheets: Awaited<ReturnType<Runtime["exportSheets"]>>["sheets"]) {
  await runtime.history.begin(doc, "Import");
  const report = await runtime.importSheets(doc, sheets);
  await runtime.history.prepare(doc);
  await runtime.history.commit(doc);
  return report;
}

describe("the spreadsheet designates held items, flows, scopes and interiors", () => {
  test("an interior and two named held items of one item make the round trip through a workbook without loss", async () => {
    const { runtime, doc } = await plant();
    const { sheets, skipped } = await runtime.exportSheets(doc);
    expect(skipped).toEqual([]);

    const held = sheets.find((sheet) => sheet.name === "item_at_actor")!;
    expect(held.columns).toEqual(expect.arrayContaining(["actor", "item", "name"]));
    expect(held.rows.filter((row) => row.actor === "Lyon").map((row) => row.name).sort()).toEqual(["for Line 1", "for Line 2"]);
    const flows = sheets.find((sheet) => sheet.name === "flow")!;
    expect(flows.rows.map((row) => `${row.from_held_item} > ${row.to_held_item}`).sort()).toEqual([
      "Lyon | Part A | for Line 1 > Line 1 | Part A",
      "Lyon | Part A | for Line 2 > Line 2 | Part A",
      "Supplier | Part A > Lyon | Part A | for Line 1",
      "Supplier | Part A > Lyon | Part A | for Line 2",
    ]);
    const scope = sheets.find((sheet) => sheet.name === "scope")!;
    expect(scope.rows.find((row) => row.owner_actor === "Lyon")).toMatchObject({ "name (fr)": "Inside", parent_scope: null });
    expect(sheets.find((sheet) => sheet.name === "actor")!.rows.find((row) => row.name === "Line 1")).toMatchObject({ scope: "Inside" });
    expect(JSON.stringify(sheets)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);

    // Through the file, into an empty document, and out again: the same sheets.
    const target = createModulesRuntime();
    await target.createDocument("b", ["scflow:core"], ENVELOPE);
    const report = await importInto(target, "b", xlsxToSheets(sheetsToXlsx(sheets)));
    expect(report).toMatchObject({ ok: true, applied: true, refused: 0 });
    expect((await target.exportSheets("b")).sheets).toEqual(sheets);
    expect((await query(target, "b", "scflow.scope")).filter((row) => row.owner_actor)).toHaveLength(1);
    expect(await query(target, "b", "scflow.item_at_actor")).toHaveLength(5);
    expect(await query(target, "b", "scflow.flow")).toHaveLength(4);

    // Importing the same file again changes nothing.
    expect(await importInto(target, "b", xlsxToSheets(sheetsToXlsx(sheets)))).toMatchObject({ ok: true, created: 0, updated: 0 });
  });

  test("an import creates the scopes, interiors and held items its rows need, and the CSV of a table does too", async () => {
    const { runtime, doc } = await plant();
    const { sheets } = await runtime.exportSheets(doc);
    const target = createModulesRuntime();
    await target.createDocument("b", ["scflow:core"], ENVELOPE);
    // The actors with their scopes and interiors, then the held items and then the flows, each as the CSV of its table.
    const csv = (...names: string[]) => names.map((name) => csvToSheet(name, sheetToCsv(sheets.find((entry) => entry.name === name)!)));
    for (const step of [["actor_type", "item_type", "item", "scope", "actor"], ["item_at_actor"], ["flow"]]) {
      expect(await importInto(target, "b", csv(...step))).toMatchObject({ ok: true, refused: 0 });
    }
    expect((await target.exportSheets("b")).sheets).toEqual(sheets);
  });

  test("a held item is found by its actor, its item and its name: the same item under another name is another held item", async () => {
    const { runtime, doc } = await plant();
    const { sheets } = await runtime.exportSheets(doc);
    const held = sheets.find((sheet) => sheet.name === "item_at_actor")!;
    const quarantine = { ...held, rows: [...held.rows, { ...held.rows.find((row) => row.name === "for Line 1")!, name: "quarantine" }] };
    const report = await importInto(runtime, doc, [quarantine]);
    expect(report).toMatchObject({ ok: true, created: 1, unchanged: 5 });
    expect((await query(runtime, doc, "scflow.item_at_actor")).filter((row) => row.name === "quarantine")).toHaveLength(1);
  });

  test("a flow whose held item does not exist is refused with a reason that names it", async () => {
    const { runtime, doc } = await plant();
    const flow = (await runtime.exportSheets(doc)).sheets.find((sheet) => sheet.name === "flow")!;
    const bad = { ...flow, rows: [{ ...flow.rows[0]!, from_held_item: "Lyon | Part A | for Line 3" }] };
    const report = await importInto(runtime, doc, [bad]);
    expect(report.ok).toBe(false);
    expect(report.rows.find((row) => row.status === "refused")?.reason).toMatch(/for Line 3/);
  });
});

describe("the tables and the forms designate held items and scopes", () => {
  test("a held item is shown with its actor, its item and its name, whatever the scopes of its actor", async () => {
    const { runtime, doc } = await plant();
    const scopes = nameScopesOf((await runtime.installedManifests()) as never);
    const references = await namedReferences(runtime.mcl, runtime.locatorOf(doc), scopes, ["en"]);
    const labels = heldItemReferences(await query(runtime, doc, "scflow.item_at_actor"), references, ["en"]);
    expect([...labels.values()].sort()).toEqual([
      "Line 1 | Part A", "Line 2 | Part A", "Lyon | Part A | for Line 1", "Lyon | Part A | for Line 2", "Supplier | Part A",
    ]);
  });

  test("two lines of one name in two interiors are told apart in the label of their held items", async () => {
    const { runtime, run, doc } = await plant();
    await run("scflow/create_actor", { name: "Paris", type: "Plant" });
    await run("scflow/create_scope", { name: "Inside", owner_actor: "Paris" });
    await run("scflow/create_actor", { name: "Line 1", type: "Plant", scope: "Paris / Inside" });
    await run("scflow/hold_item", { actor: "Paris / Line 1", item: "Part A" });
    const scopes = nameScopesOf((await runtime.installedManifests()) as never);
    const references = await namedReferences(runtime.mcl, runtime.locatorOf(doc), scopes, ["en"]);
    const labels = [...heldItemReferences(await query(runtime, doc, "scflow.item_at_actor"), references, ["en"]).values()];
    expect(labels).toEqual(expect.arrayContaining(["Lyon / Line 1 | Part A", "Paris / Line 1 | Part A"]));
  });

  test("a table creates a scope as a lane or an interior, and a held item with its name", async () => {
    const { runtime, run, doc } = await plant();
    const writer = createTableWriter(runtime);
    await run("scflow/create_scope_type", { name: "Region" });
    const region = (await query(runtime, doc, "scflow.scope_type"))[0]!;
    await writer.createRow(doc, "scope", { name: { en: "Sourcing" }, type: region.id });
    await writer.createRow(doc, "scope", { name: { en: "Inside" }, owner_actor: (await query(runtime, doc, "scflow.actor")).find((row) => row.name === "Supplier")!.id });
    const scopes = await query(runtime, doc, "scflow.scope");
    const supplier = (await query(runtime, doc, "scflow.actor")).find((row) => row.name === "Supplier")!;
    expect(scopes.find((row) => row.owner_actor === supplier.id)).toBeDefined();
    const global = scopes.find((row) => !row.parent_scope && !row.owner_actor)!;
    expect(scopes.find((row) => (row.name as any).en === "Sourcing")!.parent_scope).toBe(global.id);

    const item = (await query(runtime, doc, "scflow.item"))[0]!;
    await writer.createRow(doc, "item_at_actor", { actor: supplier.id, item: item.id, name: "quarantine" });
    const held = (await query(runtime, doc, "scflow.item_at_actor")).find((row) => row.actor === supplier.id && row.name === "quarantine")!;
    await writer.setProperty(doc, "item_at_actor", held.id, "name", "returns");
    expect((await query(runtime, doc, "scflow.item_at_actor")).find((row) => row.id === held.id)!.name).toBe("returns");
  });

  test("a table creates a flow between two held items, and refuses two held items of two items", async () => {
    const { runtime, run, doc } = await plant();
    await run("scflow/create_item", { name: "Part B", type: "Component" });
    const writer = createTableWriter(runtime);
    const held = await query(runtime, doc, "scflow.item_at_actor");
    const actors = await query(runtime, doc, "scflow.actor");
    const idOf = (name: string) => actors.find((row) => row.name === name)!.id;
    const heldOf = (actor: string, name: string | null = null) => held.find((row) => row.actor === idOf(actor) && (row.name || null) === name)!.id;
    const before = (await query(runtime, doc, "scflow.flow")).length;
    await writer.createRow(doc, "flow", { from_held_item: heldOf("Line 1"), to_held_item: heldOf("Lyon", "for Line 2") });
    expect(await query(runtime, doc, "scflow.flow")).toHaveLength(before + 1);

    await run("scflow/hold_item", { actor: "Supplier", item: "Part B" });
    const partB = (await query(runtime, doc, "scflow.item_at_actor")).find((row) => row.actor === idOf("Supplier") && row.item !== held[0]!.item)!;
    await expect(writer.createRow(doc, "flow", { from_held_item: partB.id, to_held_item: heldOf("Line 2") })).rejects.toThrow();
  });
});

describe("the declared tables and forms", () => {
  const view = (id: string) => ui.views.find((v: any) => v.id === id);
  const form = (id: string) => ui.propertyForms.find((f: any) => f.id === id);

  test("the table of scopes shows the container of a scope: its lane or its owner", () => {
    const columns = view("scope").config.columns;
    expect(columns.find((c: any) => c.key === "parent_scope")).toMatchObject({ type: "core-plugin:relation", config: { targetSchema: "scope" } });
    expect(columns.find((c: any) => c.key === "owner_actor")).toMatchObject({ type: "core-plugin:relation", config: { targetSchema: "actor" } });
    expect(form("scope").fields.map((f: any) => f.key)).toEqual(expect.arrayContaining(["parent_scope", "owner_actor"]));
  });

  test("the tables of actors and flows show the scope and the held items; the form of an actor shows its interior under its scope", () => {
    expect(view("actor").config.columns.find((c: any) => c.key === "scope").config.targetSchema).toBe("scope");
    expect(view("flow").config.columns.map((c: any) => c.key)).toEqual(expect.arrayContaining(["from_held_item", "to_held_item"]));
    expect(view("conversion").config.columns.map((c: any) => c.key)).toEqual(expect.arrayContaining(["from_held_item", "to_held_item"]));
    const keys = form("actor").fields.map((f: any) => f.key);
    expect(keys.indexOf("interior")).toBe(keys.indexOf("scope") + 1);
    expect(form("actor").fields.find((f: any) => f.key === "held_items").config.columns.map((c: any) => c.key)).toEqual(expect.arrayContaining(["item", "name"]));
  });

  test("the form of a held item has its actor, its item and its name, which is editable", () => {
    const fields = form("item_at_actor").fields;
    expect(fields.find((f: any) => f.key === "name").readonly).toBeUndefined();
    expect(fields.find((f: any) => f.key === "item").readonly).toBe(true);
    expect(fields.find((f: any) => f.key === "actor").readonly).toBe(true);
  });

  test("every label has its English text and its French text, the French ones following the glossary", () => {
    for (const key of ["scope.parent_scope", "scope.owner_actor", "actor.interior", "item_at_actor.name", "item_at_actor.item", "flow.from_held_item", "flow.to_held_item"]) {
      expect(ui.messages.en[key]).toBeTruthy();
      expect(ui.messages.fr[key]).toBeTruthy();
    }
    expect(ui.messages.fr["actor.interior"]).toBe("Intérieur");
    expect(ui.messages.fr["actor.held_items"]).toBe("Items détenus");
    expect(ui.messages.fr["actor.scope"]).toBe("Périmètre");
  });
});
