/** The tags of a document and the elements that carry them. Read only. */
import type { MclAccess } from "@scfloworg/core";
import { ANNOTABLE } from "./notes";

type Row = Record<string, unknown>;

export interface ListedTag {
  tag: string;
  /** Elements carrying the tag, by schema without its namespace. */
  counts: Record<string, number>;
  total: number;
  /** The ids of the elements carrying the tag. */
  carriers: string[];
  /** What a graph highlights: the carriers, and the held items of a tagged item. */
  lit: string[];
}

const refOf = (value: unknown): string => (typeof value === "string" ? value : String((value as Row | null | undefined)?.id ?? ""));

export async function listTags(mcl: MclAccess, locator: string, language = "en"): Promise<ListedTag[]> {
  const rows = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema: `scflow.${schema}` } as never)).after as Row[];
  const tags = new Map<string, { counts: Record<string, number>; carriers: string[] }>();
  // The annotable schemas are the ones that carry tags.
  for (const kind of ANNOTABLE) {
    for (const row of await rows(kind)) {
      for (const tag of new Set(Array.isArray(row.tags) ? (row.tags as string[]) : [])) {
        const entry = tags.get(tag) ?? { counts: {}, carriers: [] };
        entry.counts[kind] = (entry.counts[kind] ?? 0) + 1;
        entry.carriers.push(String(row.id));
        tags.set(tag, entry);
      }
    }
  }
  if (!tags.size) return [];
  const held = await rows("held_item");
  return [...tags]
    .sort(([a], [b]) => a.localeCompare(b, language))
    .map(([tag, { counts, carriers }]) => {
      const own = new Set(carriers);
      const ofItems = held.filter((h) => own.has(refOf(h.item))).map((h) => String(h.id));
      return { tag, counts, total: carriers.length, carriers, lit: [...new Set([...carriers, ...ofItems])] };
    });
}
