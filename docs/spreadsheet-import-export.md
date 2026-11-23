# Import and export of the model as spreadsheets

`core-plugin` exports the business model to an Excel workbook or a CSV file and
imports one back, for every module installed in the document: the sheets come
from the schemas of the modules, nothing is specific to SCFLOW. The rules of
the sheets are those of `@scfloworg/spreadsheet`; this page is what a user and
a plugin author need.

## Commands

All three are in the **File** menu (declared in `plugins/core-plugin/ui.json`):

| Command | What it does |
| --- | --- |
| Export the model as a workbook (Excel) | One `.xlsx` file, one sheet per entity type. |
| Export a table as CSV | The table in front (else you choose one), as `<table>.csv`. |
| Import a workbook or a CSV | Reads the file, shows a preview, then writes on your yes. |

After an export the application lists what the file leaves out (the `skipped`
of the export, with its reason), so that nothing disappears in silence. When
nothing is left out, it only says that the export is done.

## The sheets

- One sheet per entity type; the first row holds the column headers, then one row per entity, sorted by name.
- Columns are the properties of the type, `name` first. A localized property has one column per language of the document: `name (fr)`, `name (en)`; a bare `name` header means the source language. A property a facet adds is written with its namespace: `graph.color`.
- A relation is the **name** of its target, as short as it stays unambiguous (`Lyon`, or `France / Lyon` when two share the name). A list of values is one cell, values separated by `;`. **No id is ever written.**
- Excel keeps numbers and booleans; CSV is text only. In Excel the header row is bold and frozen. An Excel sheet title is at most 31 characters without `\ / ? * [ ] :`.

## Importing

1. Pick a `.xlsx`, or a `.csv` / `.tsv` (UTF-8, with or without BOM, or Windows-1252; `,` `;` tab or `|` as separator, CRLF or LF). A CSV holds one table: its **file name** says which (`actor.csv`, `scflow.actor.csv`); when it matches no table, you are asked.
2. **Preview** (dry run): what would be created, updated, left unchanged, or refused, rules of the model included. Nothing is written.
3. If nothing is refused and something changes, **Import** writes. It is **one transaction**, so one *Undo* takes the whole import back. It goes through the actions of the model, as a table edit does, and **never deletes**: an entity absent from the file stays.
4. A refused row refuses the **whole** import: nothing is written, and the preview lists each refused row with its sheet, line (header = line 1), name and a readable reason, never an id. Fix the file and import again.

An existing name (in its scope) is an update, a new name a creation. An empty
cell clears an optional property on update; a column left out of the file leaves
the property alone. A reference may name an entity that the same file creates,
in any sheet.

## Modules kept out of spreadsheets

A plugin can keep a module out of the exchange: `core.installModules(id, modules, { notExported: ["scflow:graph"] })`. None of its schemas has a sheet, and none of the properties it adds to other schemas (facets, such as `graph.color` on a scope) has a column. An import ignores such columns and sheets in a file, so an older file still loads. SCFLOW uses it for its graph module: placement and look of a graph are presentation, not model. The group of a scope (`group`) and its position in it (`group_index`) are not graph data: `scflow:core` holds them on the scope, so they travel as ordinary columns of the `scope` sheet.

## What an import does not do

The application places nothing in a graph after an import: a graph is
presentation, never written from the business model here. A later "create a
graph from the model" action will do that.

## Code

| Where | What |
| --- | --- |
| `packages/spreadsheet-files-core/` | Pure: CSV and XLSX reading and writing, the texts of the preview. `bun test` without the shell. |
| `packages/document-runtime-core/` | `exportSheets` and `importSheets(docId, sheets, { dryRun })` on the dataset of a document; inside a framework transaction the import joins it (one undo), a preview leaves it as it found it. |
| `plugins/core-plugin/src/spreadsheet.ts` | The handlers (the only place the model changes), the file picker and the save. |
| `plugins/core-plugin/ui.json` | Commands, menu placements, English and French texts. |

**Library.** XLSX is a zip of XML parts. `spreadsheet-files-core` writes and
reads the few parts a table needs (inline strings, shared strings, booleans,
numbers; rich text joined) over [`fflate`](https://github.com/101arrowz/fflate)
(MIT, no dependency, about 30 kB minified, maintained). The alternatives were
heavier or not fit for Lovable: SheetJS `xlsx` on npm is frozen at 0.18.5 with
known advisories (newer builds are served outside npm), and `exceljs` weighs
about a megabyte and needs Node streams. CSV is a small parser of its own
(quotes, line breaks inside a field, BOM, separator detection). Dates in a
workbook read as the numbers Excel stores; the model has no date column to
receive them.

## Google Sheets (studied, not implemented)

Reading or writing a sheet in Google's cloud needs a Google sign-in (OAuth, a
consent and a token) and network calls from the browser. This code asks for,
stores and sends no credential, so it does not do that. Options:

1. **Today, with what exists**: export the workbook or the CSV, then *File > Import* in Google Sheets (or *Open with Google Sheets* from Drive); to come back, *Download as Excel / CSV* and import it here. Sheet names, headers, and the references by name survive; no code needed.
2. **A connector later**, as a separate plugin with its own consent screen: Google Identity Services for a short-lived token, scopes limited to the file the user picks (`drive.file` with the Picker), the Sheets API `values.get` / `values.update` mapped onto the same `Sheet` rows (they are already cells by header). It needs a Google Cloud project and OAuth client id owned by the organization, a privacy review of the consent screen, and a decision on where a token may live (memory only is the safe default).

Neither option changes the sheets: the rows are the neutral layer.
