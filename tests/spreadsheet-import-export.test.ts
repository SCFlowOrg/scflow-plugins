import { expect, test } from "bun:test";
import { sheetsToXlsx, sheetToCsv, csvToSheet, xlsxToSheets } from "spreadsheet-files-core";
import { createModulesRuntime } from "./helpers/runtime";

const ENVELOPE = { type: "t", title: "A", languages: ["fr", "en"] };

async function model() {
  const runtime = createModulesRuntime();
  await runtime.createDocument("a", ["scflow:core"], ENVELOPE);
  await runtime.runModelAction("a", "scflow/create_actor_type", { name: { fr: "Usine", en: "Plant" }, domains: ["physical"] });
  await runtime.runModelAction("a", "scflow/create_actor", { name: "Lyon", type: "Usine" });
  return runtime;
}

const actors = async (runtime: Awaited<ReturnType<typeof model>>) =>
  ((await runtime.mcl.runCommand(runtime.locatorOf("a"), { kind: "query", schema: "scflow.actor" } as never)).after as Record<string, unknown>[]);

test("the model leaves as sheets, with what it cannot write told in skipped", async () => {
  const runtime = await model();
  const { sheets, languages, skipped } = await runtime.exportSheets("a");
  expect(languages).toEqual(["fr", "en"]);
  const actor = sheets.find((sheet) => sheet.name === "actor");
  expect(actor?.columns).toContain("name");
  expect(actor?.rows[0]).toMatchObject({ name: "Lyon", type: "Usine" });
  expect(JSON.stringify(sheets)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  expect(Array.isArray(skipped)).toBe(true);
});

test("export to a workbook, edit, import: a preview writes nothing, the import is one undo step", async () => {
  const runtime = await model();
  const { sheets } = await runtime.exportSheets("a");
  const workbook = xlsxToSheets(sheetsToXlsx(sheets));
  const actor = workbook.find((sheet) => sheet.name === "actor")!;
  actor.rows[0]!["description (fr)"] = "Usine principale";
  actor.rows.push({ ...Object.fromEntries(actor.columns.map((column) => [column, null])), name: "Paris", type: "Usine" });

  // The framework transaction around the handler: begin, preview, import, prepare, commit.
  await runtime.history.begin("a", "Import");
  const preview = await runtime.importSheets("a", workbook, { dryRun: true });
  expect(preview).toMatchObject({ ok: true, dryRun: true, applied: false, created: 1 });
  expect(await actors(runtime)).toHaveLength(1);
  const report = await runtime.importSheets("a", workbook);
  expect(report).toMatchObject({ ok: true, applied: true, created: 1, updated: 1 });
  const { changed, delta } = await runtime.history.prepare("a");
  await runtime.history.commit("a");
  expect(changed).toBe(true);
  expect((await actors(runtime)).map((row) => row.name).sort()).toEqual(["Lyon", "Paris"]);

  await runtime.history.begin("a", "undo");
  await runtime.history.revert("a", delta);
  await runtime.history.prepare("a");
  await runtime.history.commit("a");
  expect((await actors(runtime)).map((row) => row.name)).toEqual(["Lyon"]);
});

test("a refused row refuses the whole import, with a reason without any id", async () => {
  const runtime = await model();
  const sheet = csvToSheet("actor", "name,type\nParis,Usine\nNowhere,Missing type\n");
  await runtime.history.begin("a", "Import");
  const report = await runtime.importSheets("a", [sheet]);
  expect(report.ok).toBe(false);
  expect(report.refused).toBe(1);
  expect(report.rows.find((row) => row.status === "refused")?.reason).toMatch(/Missing type/);
  const { changed } = await runtime.history.prepare("a");
  await runtime.history.commit("a");
  expect(changed).toBe(false);
  expect(await actors(runtime)).toHaveLength(1);
});

test("a CSV of the sheet comes back as the same entities", async () => {
  const runtime = await model();
  const actor = (await runtime.exportSheets("a")).sheets.find((sheet) => sheet.name === "actor")!;
  const report = await runtime.importSheets("a", [csvToSheet("actor", sheetToCsv(actor))]);
  expect(report).toMatchObject({ ok: true, created: 0, unchanged: 1 });
});

test("a module kept out of spreadsheets has no sheet and adds no column, and its columns are ignored on import", async () => {
  const runtime = createModulesRuntime();
  await runtime.createDocument("a", ["scflow:core", "scflow:graph"], ENVELOPE);
  await runtime.runModelAction("a", "scflow/create_scope", { name: "Zone" });
  const before = await runtime.exportSheets("a");
  expect(before.sheets.some((sheet) => sheet.name.startsWith("graph"))).toBe(true);
  expect(before.sheets.find((sheet) => sheet.name === "scope")?.columns.some((column) => column.startsWith("graph."))).toBe(true);

  runtime.excludeFromSpreadsheets(["scflow:graph"]);
  const after = await runtime.exportSheets("a");
  expect(after.sheets.some((sheet) => (sheet.schema ?? sheet.name).startsWith("graph"))).toBe(false);
  const scope = after.sheets.find((sheet) => sheet.name === "scope")!;
  expect(scope.columns.some((column) => column.startsWith("graph."))).toBe(false);
  expect(after.skipped.some((entry) => entry.schema.startsWith("graph") || entry.property?.startsWith("graph."))).toBe(false);

  // A file from before still imports: its graph columns are not read.
  const old = { ...scope, columns: [...scope.columns, "graph.group_index"], rows: scope.rows.map((row) => ({ ...row, "graph.group_index": 7 })) };
  expect(await runtime.importSheets("a", [old])).toMatchObject({ ok: true, created: 0, updated: 0 });
});

test("the group of a scope travels in the scope sheet, even with the graph module kept out", async () => {
  const source = createModulesRuntime();
  await source.createDocument("a", ["scflow:core"], ENVELOPE);
  await source.runModelAction("a", "scflow/create_scope", { name: "Nord", group: "Europe", group_index: 2 });
  await source.runModelAction("a", "scflow/create_scope", { name: "Sud", group: "Europe", group_index: 1 });
  await source.runModelAction("a", "scflow/create_scope", { name: "Asie" });

  const { sheets } = await source.exportSheets("a");
  const scope = sheets.find((sheet) => sheet.name === "scope")!;
  expect(scope.columns).toEqual(expect.arrayContaining(["group", "group_index"]));
  expect(scope.rows.find((row) => row["name (fr)"] === "Nord" || row.name === "Nord")).toMatchObject({ group: "Europe", group_index: 2 });

  const target = createModulesRuntime();
  await target.createDocument("b", ["scflow:core"], ENVELOPE);
  await target.history.begin("b", "Import");
  expect(await target.importSheets("b", xlsxToSheets(sheetsToXlsx(sheets)))).toMatchObject({ ok: true, created: 3 });
  await target.history.prepare("b");
  await target.history.commit("b");
  const scopes = (await target.mcl.runCommand(target.locatorOf("b"), { kind: "query", schema: "scflow.scope" } as never)).after as Record<string, unknown>[];
  const byName = Object.fromEntries(scopes.map((row) => [String((row.name as Record<string, string>).fr ?? (row.name as Record<string, string>).en ?? row.name), row]));
  expect(byName.Nord).toMatchObject({ group: "Europe", group_index: 2 });
  expect(byName.Sud).toMatchObject({ group: "Europe", group_index: 1 });
  expect(byName.Asie).toMatchObject({ group: "" });
});
