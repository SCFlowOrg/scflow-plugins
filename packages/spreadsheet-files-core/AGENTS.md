# spreadsheet-files-core

- Pure conversion between the `Sheet`s of `@scfloworg/spreadsheet` and files: CSV (`csv.ts`) and XLSX (`xlsx.ts`). No kernel, no React, no DOM (the XLSX XML is read by scanning the text, so `bun test` runs it), no knowledge of any module.
- The only dependency is `fflate` (zip). `core-plugin` loads this package lazily (dynamic import) so the zip code stays out of the start-up bundle.
- A cell is `string | number | boolean | null`; an empty cell is `null`. CSV carries only text; XLSX keeps numbers and booleans.
- Reading is tolerant (BOM, `,` `;` tab or `|` separators, CRLF/LF/CR, quoted fields with line breaks); writing is strict RFC 4180, CRLF, UTF-8 with a BOM so that Excel reads the accents.
- Never alters a value (no formula escaping): a cell starting with `=` is data.
- An Excel title is at most 31 characters and has no `\ / ? * [ ] :`: a longer name is cut (`safeSheetTitle`), and an import then reports an unknown sheet instead of guessing.
