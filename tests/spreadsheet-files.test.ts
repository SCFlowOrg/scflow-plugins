import { expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import type { Sheet } from "@scfloworg/spreadsheet";
import { csvToSheet, parseCsv, safeSheetTitle, sheetToCsv, sheetsToXlsx, writeCsv, xlsxToSheets } from "spreadsheet-files-core";

const sheet: Sheet = {
  name: "actor",
  columns: ["name (fr)", "name (en)", "parent_actor", "notes", "capacity", "active", "tags"],
  rows: [
    { "name (fr)": "Entrepôt, Lyon", "name (en)": 'The "Lyon" depot', parent_actor: "France / Lyon", notes: "line 1\nline 2", capacity: 12.5, active: true, tags: "a;b;c" },
    { "name (fr)": "Café <&> Co", "name (en)": null, parent_actor: null, notes: "  spaced  ", capacity: null, active: false, tags: null },
    { "name (fr)": "日本 ✓ é", "name (en)": "", parent_actor: null, notes: "=SUM(A1)", capacity: 0, active: null, tags: null },
  ],
};

test("csv: quoting, line breaks, accents and empty cells survive a round trip", () => {
  const back = csvToSheet("actor", sheetToCsv(sheet));
  expect(back.columns).toEqual(sheet.columns);
  // CSV carries text: numbers and booleans come back as their text, empty as null.
  expect(back.rows[0]).toMatchObject({ "name (fr)": "Entrepôt, Lyon", "name (en)": 'The "Lyon" depot', notes: "line 1\nline 2", capacity: "12.5", active: "true" });
  expect(back.rows[1]).toMatchObject({ "name (fr)": "Café <&> Co", "name (en)": null, notes: "  spaced  " });
  expect(back.rows[2]).toMatchObject({ "name (fr)": "日本 ✓ é", "name (en)": null, notes: "=SUM(A1)", capacity: "0" });
});

test("csv: BOM, CRLF, LF and CR, and the separator of the header line", () => {
  for (const eol of ["\r\n", "\n", "\r"]) {
    expect(parseCsv(`﻿a;b${eol}1;2${eol}`)).toEqual([["a", "b"], ["1", "2"]]);
  }
  expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  expect(parseCsv('a,b\n"x;y",2')).toEqual([["a", "b"], ["x;y", "2"]]);
  expect(parseCsv('a;b\n"x,y";2')).toEqual([["a", "b"], ["x,y", "2"]]);
  expect(writeCsv([["a"]], { bom: false })).toBe("a\r\n");
  expect(writeCsv([["a"]]).charCodeAt(0)).toBe(0xfeff);
});

test("csv: empty lines, trailing lines, empty quoted fields and short rows", () => {
  const read = csvToSheet("t", 'name,city\nLyon,France\n\n,\n"",x\nParis\n\n\n');
  expect(read.columns).toEqual(["name", "city"]);
  expect(read.rows).toEqual([
    { name: "Lyon", city: "France" },
    { name: null, city: null },
    { name: null, city: null },
    { name: null, city: "x" },
    { name: "Paris", city: null },
  ]);
});

test("csv: a column without a header is dropped, headers are trimmed", () => {
  expect(csvToSheet("t", " name ,,city\nA,ignored,B")).toEqual({ name: "t", columns: ["name", "city"], rows: [{ name: "A", city: "B" }] });
});

test("xlsx: a workbook round trips with types, specials and empty cells", () => {
  const second: Sheet = { name: "scflow.city", columns: ["name", "country"], rows: [{ name: "Lyon", country: "France" }, { name: "Nice", country: null }] };
  const back = xlsxToSheets(sheetsToXlsx([sheet, second]));
  expect(back.map((s) => s.name)).toEqual(["actor", "scflow.city"]);
  expect(back[0]?.columns).toEqual(sheet.columns);
  expect(back[0]?.rows[0]).toEqual(sheet.rows[0]!);
  expect(back[0]?.rows[1]).toEqual(sheet.rows[1]!);
  // An empty string and a missing cell are both empty.
  expect(back[0]?.rows[2]).toEqual({ ...sheet.rows[2]!, "name (en)": null });
  expect(back[1]?.rows).toEqual(second.rows);
});

test("xlsx: titles are made valid and unique, and an empty workbook reads back", () => {
  expect(safeSheetTitle("a/b:c?")).toBe("a_b_c_");
  expect(safeSheetTitle("x".repeat(40))).toHaveLength(31);
  const same = { name: "x".repeat(40), columns: ["a"], rows: [] };
  expect(xlsxToSheets(sheetsToXlsx([same, same])).map((s) => s.name)).toEqual(["x".repeat(31), `${"x".repeat(29)}_2`]);
  expect(xlsxToSheets(sheetsToXlsx([]))).toEqual([]);
});

test("xlsx: reads a workbook written by Excel (shared strings, rich text, sparse cells, booleans)", () => {
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const bytes = zipSync({
    "xl/workbook.xml": strToU8(`<workbook xmlns="${main}" xmlns:r="x"><sheets><sheet name="Cities &amp; co" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/sharedStrings.xml": strToU8(`<sst><si><t>name</t></si><si><t>pop</t></si><si><r><t>Ly</t></r><r><t xml:space="preserve">on </t></r><r><t>&amp;1</t></r></si><si><t>ok</t></si></sst>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${main}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>520000</v></c></row><row r="4"><c r="A4" t="b"><v>1</v></c><c r="B4" t="s"><v>3</v></c><c r="C4" t="str"><v>f</v></c></row></sheetData></worksheet>`),
  });
  const [read] = xlsxToSheets(bytes);
  expect(read?.name).toBe("Cities & co");
  // Column B has no header: dropped. Line 3 is empty and kept so that lines match the file.
  expect(read?.columns).toEqual(["name", "pop"]);
  expect(read?.rows).toEqual([{ name: "Lyon &1", pop: 520000 }, { name: null, pop: null }, { name: true, pop: "f" }]);
});

test("messages: counts, refusals by name and line, no id", async () => {
  const { previewMessage, skippedLines } = await import("spreadsheet-files-core");
  const t = (key: string, params: Record<string, string | number> = {}) => `${key} ${JSON.stringify(params)}`;
  const report = {
    ok: false, dryRun: true, applied: false, created: 0, updated: 0, unchanged: 0, refused: 1, order: [], errors: [],
    rows: [{ sheet: "actor", line: 3, name: "Paris", status: "refused", reason: "ref 123e4567-e89b-12d3-a456-426614174000 not found" }],
  } as never;
  const message = previewMessage(report, t);
  expect(message).toContain('"line":3');
  expect(message).not.toMatch(/123e4567/);
  expect(skippedLines([{ schema: "scflow.flow", reason: "no name" }, { schema: "scflow.actor", property: "tags", reason: "map" }], t)).toHaveLength(2);
});
