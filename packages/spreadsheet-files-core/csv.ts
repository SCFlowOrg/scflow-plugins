import type { CellValue, Sheet } from "@scfloworg/spreadsheet";
import { rowsToSheet } from "./rows";

const BOM = "﻿";
const DELIMITERS = [",", ";", "\t", "|"] as const;

/** The delimiter of a text: the candidate that appears most in the header line outside quotes (`,` on a tie). */
function detectDelimiter(text: string): string {
  let quoted = false;
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === "\n" || char === "\r")) break;
    else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  let best: string = ",";
  for (const delimiter of DELIMITERS) if ((counts.get(delimiter) ?? 0) > (counts.get(best) ?? 0)) best = delimiter;
  return best;
}

/** Parses CSV text to a grid of strings: BOM, CRLF/LF/CR, quoted fields (doubled quotes, line breaks inside). */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const sep = delimiter ?? detectDelimiter(text);
  const grid: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let started = false; // the current record holds something, even an empty quoted field
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i] as string;
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"' && field === "") {
      quoted = true;
      started = true;
    } else if (char === sep) {
      row.push(field);
      field = "";
      started = true;
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      if (started || field !== "") {
        row.push(field);
        grid.push(row);
      } else grid.push([]);
      row = [];
      field = "";
      started = false;
    } else field += char;
  }
  if (started || field !== "" || row.length > 0) {
    row.push(field);
    grid.push(row);
  }
  return grid;
}

const needsQuotes = (value: string, sep: string) => value.includes(sep) || /["\r\n]/.test(value) || /^\s|\s$/.test(value);

/** Writes a grid as CSV: RFC 4180, CRLF, UTF-8 with a BOM so that Excel reads the accents. */
export function writeCsv(grid: readonly (readonly CellValue[])[], options: { delimiter?: string; bom?: boolean } = {}): string {
  const sep = options.delimiter ?? ",";
  const cell = (value: CellValue) => {
    if (value === null || value === undefined) return "";
    const text = typeof value === "boolean" ? (value ? "true" : "false") : String(value);
    return needsQuotes(text, sep) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = grid.map((row) => row.map(cell).join(sep)).join("\r\n") + "\r\n";
  return (options.bom === false ? "" : BOM) + body;
}

/** The CSV of one sheet: the columns, then a row per entity. */
export function sheetToCsv(sheet: Sheet, options: { delimiter?: string; bom?: boolean } = {}): string {
  return writeCsv([sheet.columns, ...sheet.rows.map((row) => sheet.columns.map((column) => row[column] ?? null))], options);
}

/** A sheet from CSV text, named `name` (a CSV file has no sheet name: the caller gives it). Cells are text; an empty one is `null`. */
export function csvToSheet(name: string, text: string, delimiter?: string): Sheet {
  return rowsToSheet(name, parseCsv(text, delimiter));
}
