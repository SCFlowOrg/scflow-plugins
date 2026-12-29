type Row = Record<string, unknown>;

const refId = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Row).id === "string" ? (value as Row).id as string : undefined;

/**
 * The ends of a flow are derived from its held items and never stored: its source, its destination and its item. A
 * row read from the model carries the two held items only, so the ends are added to it here.
 */
export function withHeldEnds(rows: Row[], held: Row[]): Row[] {
  const byId = new Map(held.map((h) => [String(h.id), h]));
  return rows.map((row) => {
    const from = byId.get(refId(row.from_held_item) ?? ""), to = byId.get(refId(row.to_held_item) ?? "");
    return { ...row, source: refId(from?.holder), destination: refId(to?.holder), item: refId(from?.item) };
  });
}
