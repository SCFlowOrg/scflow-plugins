import type { ExportResult, Sheet } from "@scfloworg/spreadsheet";

/**
 * Modules kept out of spreadsheets (a presentation module such as the graph):
 * none of their schemas has a sheet, and none of the properties they add to
 * the schemas of other modules (facets, `graph.color`) has a column. Pure, over
 * the namespaces of those modules.
 */
const inNamespace = (qualified: string, namespaces: ReadonlySet<string>) => {
  const dot = qualified.indexOf(".");
  return dot > 0 && namespaces.has(qualified.slice(0, dot));
};

/** The qualified name of the schema of a sheet: its `schema`, else its title as the model names it. */
const schemaOf = (sheet: Sheet, qualify: (name: string) => string) => sheet.schema ?? qualify(sheet.name);

/** A sheet without the columns of the excluded namespaces, or `null` when its schema belongs to one. */
export function keepSheet(sheet: Sheet, namespaces: ReadonlySet<string>, qualify: (name: string) => string): Sheet | null {
  if (namespaces.size === 0) return sheet;
  if (inNamespace(schemaOf(sheet, qualify), namespaces)) return null;
  const columns = sheet.columns.filter((column) => !inNamespace(column, namespaces));
  if (columns.length === sheet.columns.length) return sheet;
  const kept = new Set(columns);
  return { ...sheet, columns, rows: sheet.rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => kept.has(column)))) };
}

export function keepSheets(sheets: readonly Sheet[], namespaces: ReadonlySet<string>, qualify: (name: string) => string): Sheet[] {
  return sheets.flatMap((sheet) => keepSheet(sheet, namespaces, qualify) ?? []);
}

/** An export result without what belongs to the excluded namespaces, `skipped` included. */
export function keepExported(result: ExportResult, namespaces: ReadonlySet<string>, qualify: (name: string) => string): ExportResult {
  if (namespaces.size === 0) return result;
  return {
    ...result,
    sheets: keepSheets(result.sheets, namespaces, qualify),
    skipped: result.skipped.filter((entry) => !inNamespace(entry.schema, namespaces) && !(entry.property && inNamespace(entry.property, namespaces))),
  };
}
