/**
 * Import and export of the business model as spreadsheets: an Excel workbook
 * (one sheet per entity type) or a CSV (one table). The commands and menus are
 * declared in ui.json; this file holds the handlers, the only place the model
 * changes. The rows come from `@scfloworg/spreadsheet` (names, never ids; one
 * transaction, so one undo; nothing deleted), the files from
 * `spreadsheet-files-core`, loaded on first use so the zip code stays out of
 * the start-up bundle.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { ExportResult, ImportReport, Sheet } from "@scfloworg/spreadsheet";
import type { DocumentRuntime } from "document-runtime-core";

type Files = typeof import("spreadsheet-files-core");
const loadFiles = (): Promise<Files> => import("spreadsheet-files-core");

const EVENTS = { workbook: "core-plugin/spreadsheet.exportWorkbook", csv: "core-plugin/spreadsheet.exportCsv", import: "core-plugin/spreadsheet.import" } as const;
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const fill = (text: string, params?: Record<string, string | number>) => Object.entries(params ?? {}).reduce((out, [key, value]) => out.split(`{${key}}`).join(String(value)), text);

/** Asks the user for a file, as bytes: the file service of the shell reads text only, and a workbook is binary. */
function pickFile(accept: string): Promise<{ name: string; bytes: Uint8Array } | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    let settled = false;
    const finish = (value: { name: string; bytes: Uint8Array } | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      finish(file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null);
    });
    input.addEventListener("cancel", () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Saves bytes through the "save as" of the shell, else as a download of the browser. The filter names the
 * extension: without it a "save as" dialog may offer any file type and leave the name without its extension.
 */
async function saveBytes(ctx: PluginContext, bytes: Uint8Array, name: string, mimeType: string, filter: { name: string; extensions: string[] }): Promise<string | null> {
  const files = ctx.getServices().files;
  if (files.saveBinaryFile) return (await files.saveBinaryFile(bytes, { suggestedName: name, mimeType, filters: [filter] }))?.name ?? null;
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

const stem = (file: string) => file.replace(/\.[^.]*$/, "");
const slug = (text: string) => text.replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim() || "model";
/** Does the sheet called `name` designate the sheet `sheet` of the model: by short or qualified name, whatever the case. */
const designates = (name: string, sheet: Sheet) => [sheet.name, sheet.schema, sheet.schema?.split(".").pop()].some((candidate) => candidate && candidate.toLowerCase() === name.trim().toLowerCase());

export function registerSpreadsheet(ctx: PluginContext, runtime: DocumentRuntime, activeDocId: () => string | null, activeViewKey: (docId: string) => string | undefined): void {
  const t = (key: string, params?: Record<string, string | number>) => fill(ctx.i18n.t(`spreadsheet.${key}`), params);
  /** `Translate` of `spreadsheet-files-core`: keys come in full. */
  const translate = (key: string, params?: Record<string, string | number>) => fill(ctx.i18n.t(key), params);
  const dialogs = () => ctx.getServices().dialogs;
  const ok = () => [{ id: "ok", label: t("ok") }];

  const usable = () => {
    const docId = activeDocId();
    return docId && runtime.isOpen(docId) ? docId : null;
  };
  const writable = async (docId: string) => {
    if (!runtime.isReadOnly(docId)) return true;
    await dialogs()?.choose({ title: t("importTitle"), message: t("readOnly"), choices: ok() });
    return false;
  };
  const fail = async (title: string, error: unknown) => {
    console.error("[core-plugin] spreadsheet", error);
    await dialogs()?.choose({ title, message: error instanceof Error ? error.message : String(error), choices: ok() });
  };

  /** What the export leaves out is told after the export, never hidden. */
  async function tellSkipped(files: Files, result: ExportResult, done: string) {
    const lines = files.skippedLines(result.skipped, translate);
    const message = lines.length > 0 ? [done, "", t("notExportedIntro"), ...lines.map((line) => `- ${line}`)].join("\n") : done;
    await dialogs()?.choose({ title: lines.length > 0 ? t("notExported") : t("exported"), message, choices: ok() });
  }

  ctx.registerHandler(EVENTS.workbook, async () => {
    const docId = usable();
    if (!docId) return;
    try {
      const files = await loadFiles();
      const result = await runtime.exportSheets(docId);
      const name = await saveBytes(ctx, files.sheetsToXlsx(result.sheets), `${slug("model")}.xlsx`, XLSX_MIME, { name: ctx.i18n.t("spreadsheet.file.workbook"), extensions: ["xlsx"] });
      if (name) await tellSkipped(files, result, t("exportedBody", { count: result.sheets.length, file: name }));
    } catch (error) {
      await fail(t("exportFailed"), error);
    }
  });

  ctx.registerHandler(EVENTS.csv, async () => {
    const docId = usable();
    if (!docId) return;
    try {
      const files = await loadFiles();
      const result = await runtime.exportSheets(docId);
      if (result.sheets.length === 0) return;
      // The table in front, else the user chooses.
      const view = activeViewKey(docId)?.replace(/:\d+$/, "");
      let sheet = view ? result.sheets.find((entry) => designates(view.split(":").pop() ?? view, entry)) : undefined;
      if (!sheet) {
        const choice = await dialogs()?.choose({
          title: t("pickTable"),
          message: t("pickTableMessage"),
          choices: [...result.sheets.map((entry) => ({ id: entry.name, label: entry.name })), { id: "", label: t("cancel"), variant: "outline" as const }],
        });
        sheet = result.sheets.find((entry) => entry.name === choice);
      }
      if (!sheet) return;
      const csv = files.sheetToCsv(sheet);
      const name = await saveBytes(ctx, new TextEncoder().encode(csv), `${slug(sheet.name)}.csv`, "text/csv", { name: ctx.i18n.t("spreadsheet.file.csv"), extensions: ["csv"] });
      if (name) await tellSkipped(files, result, t("exportedCsvBody", { count: sheet.rows.length, sheet: sheet.name, file: name }));
    } catch (error) {
      await fail(t("exportFailed"), error);
    }
  });

  ctx.registerHandler(EVENTS.import, async () => {
    const docId = usable();
    if (!docId || !(await writable(docId))) return;
    const picked = await pickFile(".xlsx,.csv,.tsv,.txt,text/csv");
    if (!picked) return;
    let report: ImportReport;
    let sheets: Sheet[];
    try {
      const files = await loadFiles();
      if (/\.xlsx$/i.test(picked.name)) sheets = files.xlsxToSheets(picked.bytes);
      else {
        // A CSV has no sheet name: the file name says which table it holds, else the user does.
        const model = (await runtime.exportSheets(docId)).sheets;
        let table = model.find((entry) => designates(stem(picked.name), entry))?.name;
        if (!table) {
          const choice = await dialogs()?.choose({
            title: t("importTitle"),
            message: t("csvTable", { file: picked.name }),
            choices: [...model.map((entry) => ({ id: entry.name, label: entry.name })), { id: "", label: t("cancel"), variant: "outline" as const }],
          });
          table = choice || undefined;
        }
        if (!table) return;
        sheets = [files.csvToSheet(table, files.decodeText(picked.bytes))];
      }
      if (sheets.length === 0) {
        await dialogs()?.choose({ title: t("importTitle"), message: t("noSheet"), choices: ok() });
        return;
      }
      report = await runtime.importSheets(docId, sheets, { dryRun: true });
      const apply = report.ok && report.created + report.updated > 0;
      // A plugin that shows the model elsewhere (the graph) offers to do it with the import.
      const place = apply && runtime.hasImportFollowUp();
      // The first choice is the one proposed: placing into an empty graph, importing alone into one already drawn.
      const placeFirst = place && await runtime.suggestsImportFollowUp(docId);
      const placing = { id: "place", label: t("applyAndPlace"), ...(placeFirst ? {} : { variant: "outline" as const }) };
      const applying = { id: "apply", label: t("apply"), ...(placeFirst ? { variant: "outline" as const } : {}) };
      const answer = await dialogs()?.choose({
        title: t("previewTitle"),
        message: files.previewMessage(report, translate),
        choices: apply
          ? [
              ...(placeFirst ? [placing, applying] : place ? [applying, placing] : [applying]),
              { id: "cancel", label: t("cancel"), variant: "outline" as const },
            ]
          : ok(),
      });
      if (!apply || (answer !== "apply" && answer !== "place")) return;
      // The same handler writes: its transaction is the one undo step.
      report = await runtime.importSheets(docId, sheets, { place: answer === "place" });
      if (!report.ok) {
        await dialogs()?.choose({ title: t("importRefused"), message: files.previewMessage(report, translate), choices: ok() });
        return;
      }
      void ctx.getServices().notifications.notify(t("importDone"), t("importDoneBody", { created: report.created, updated: report.updated, unchanged: report.unchanged }));
    } catch (error) {
      await fail(t("importRefused"), error);
    }
  });

  ctx.ui.define({
    states: {
      spreadsheetState: {
        subscribe: (listener: () => void) => runtime.onChange(null, () => listener()),
        get: () => ({ enabled: usable() !== null }),
      },
    },
  } as never);
}
