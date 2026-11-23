import type { ImportReport, Skipped } from "@scfloworg/spreadsheet";

/** A translator: a key and its `{name}` parameters to a text. */
export type Translate = (key: string, params?: Record<string, string | number>) => string;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** An id is a technical key: no message shows one, whatever a reason carries. */
const plain = (text: string) => text.replace(UUID, "…");
const LIMIT = 12;

function limited(lines: string[], t: Translate): string[] {
  return lines.length > LIMIT ? [...lines.slice(0, LIMIT), t("spreadsheet.more", { count: lines.length - LIMIT })] : lines;
}

/** What an export leaves out, one line each; empty when it leaves out nothing. */
export function skippedLines(skipped: readonly Skipped[], t: Translate): string[] {
  return limited(
    skipped.map((entry) =>
      entry.property
        ? t("spreadsheet.skippedProperty", { schema: entry.schema, property: entry.property, reason: entry.reason })
        : t("spreadsheet.skippedSchema", { schema: entry.schema, reason: entry.reason }),
    ),
    t,
  );
}

/** What an import refuses, one line per refused row and per refused sheet. */
export function refusalLines(report: ImportReport, t: Translate): string[] {
  const rows = report.rows
    .filter((row) => row.status === "refused")
    .map((row) => t("spreadsheet.refusedRow", { sheet: row.sheet, line: row.line, name: plain(row.name) || "–", reason: plain(row.reason ?? "") }));
  const errors = report.errors.map((error) =>
    error.sheet ? t("spreadsheet.refusedSheet", { sheet: error.sheet, message: plain(error.message) }) : t("spreadsheet.refusedGeneric", { message: plain(error.message) }),
  );
  return limited([...errors, ...rows], t);
}

/** The text of the preview of an import: the counts, or what refuses it. */
export function previewMessage(report: ImportReport, t: Translate): string {
  if (!report.ok) return [t("spreadsheet.previewRefused", { refused: report.refused || report.errors.length }), "", ...refusalLines(report, t)].join("\n");
  if (report.created + report.updated === 0) return t("spreadsheet.previewNothing");
  return t("spreadsheet.previewOk", { created: report.created, updated: report.updated, unchanged: report.unchanged });
}
