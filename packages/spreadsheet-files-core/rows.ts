import type { CellValue, Sheet } from "@scfloworg/spreadsheet";

const isEmpty = (cell: CellValue | undefined) => cell === null || cell === undefined || cell === "";

/**
 * A grid (first row = headers) to a sheet. Headers are trimmed; trailing empty
 * rows are dropped, empty rows inside are kept so that lines stay those of the file.
 */
export function rowsToSheet(name: string, grid: readonly (readonly CellValue[])[]): Sheet {
  let end = grid.length;
  while (end > 0 && (grid[end - 1] ?? []).every(isEmpty)) end -= 1;
  const [header = [], ...body] = grid.slice(0, end);
  const columns = header.map((cell) => (isEmpty(cell) ? "" : String(cell).trim()));
  // A column without a header carries nothing the import can place: it is dropped, and so are its cells.
  const kept = columns.map((column, index) => ({ column, index })).filter((entry) => entry.column !== "");
  const rows = body.map((cells) => {
    const row: Record<string, CellValue> = {};
    for (const { column, index } of kept) {
      const cell = cells[index];
      row[column] = isEmpty(cell) ? null : (cell as CellValue);
    }
    return row;
  });
  return { name, columns: kept.map((entry) => entry.column), rows };
}
