/**
 * The notes of the elements, as the assistant reads them: a summary with the
 * model, a text search, then the notes of the elements it names, in full.
 * Read only; an element is named by its reference, or by its id when it has
 * no name, such as a flow.
 */
import type { MclAccess, TextSearch, TextSearchResult } from "@scfloworg/core";
import { namedReferences, type NameScopes } from "names-core";

type Row = Record<string, unknown>;

/** Schema of the notes of the elements. */
export const NOTE_SCHEMA = "scflow.note";

/** An access that also searches text, as the one of a document. */
export interface SearchAccess extends MclAccess {
  searchText(locator: string, search: TextSearch): Promise<TextSearchResult>;
}

/** The characters of notes that one `read_notes` gives; a longer note is given alone, whole. */
const READ_BUDGET = 8000;
const SEARCH_LIMIT = 30;

export interface NoteSummary {
  element: string;
  kind: string;
  count: number;
  characters: number;
}

/** Every note with the element it annotates and that element's schema. */
async function ownedNotes(mcl: SearchAccess, locator: string, within?: string[]) {
  const { hits } = await mcl.searchText(locator, {
    pattern: ".",
    schemas: [NOTE_SCHEMA],
    ...(within ? { within } : {}),
    limit: Number.MAX_SAFE_INTEGER,
  });
  const owners = new Map<string, { schema: string; id: string }>();
  for (const hit of hits) if (hit.owner) owners.set(String(hit.id), { schema: hit.owner.schema, id: String(hit.owner.id) });
  if (owners.size === 0) return [];
  const rows = (await mcl.runCommand(locator, { kind: "query", schema: NOTE_SCHEMA } as never)).after as Row[];
  return rows.flatMap((row) => {
    const owner = owners.get(String(row.id));
    return owner ? [{ owner, content: row.content as Record<string, string> }] : [];
  });
}

const lengthOf = (content: Record<string, string>) => Object.values(content ?? {}).reduce((sum, text) => sum + text.length, 0);

/** Which elements have notes, how many and how long, without their text. */
export async function summariseNotes(mcl: SearchAccess, locator: string, scopes: NameScopes = {}): Promise<NoteSummary[]> {
  const references = await namedReferences(mcl, locator, scopes);
  const summaries = new Map<string, NoteSummary>();
  for (const { owner, content } of await ownedNotes(mcl, locator)) {
    const summary = summaries.get(owner.id) ?? { element: references.get(owner.id)?.reference ?? owner.id, kind: owner.schema, count: 0, characters: 0 };
    summary.count++;
    summary.characters += lengthOf(content);
    summaries.set(owner.id, summary);
  }
  return [...summaries.values()];
}

/** The ids of the elements named by reference, qualified name or id; an unknown or shared name is an error. */
async function idsOf(mcl: SearchAccess, locator: string, names: readonly string[], scopes: NameScopes): Promise<string[] | { error: string }> {
  const references = [...(await namedReferences(mcl, locator, scopes))];
  const ids: string[] = [];
  for (const name of names) {
    const found = references.filter(([id, r]) => id === name || r.reference === name || r.full === name);
    if (found.length > 1) return { error: `"${name}" names several elements: give one of ${found.map(([, r]) => r.full).join(", ")}` };
    // An element without a name is designated by its id.
    ids.push(found[0]?.[0] ?? name);
  }
  return ids;
}

export interface SearchRequest {
  pattern: string;
  schemas?: string[];
  /** The elements to search, with what they own. */
  of?: string[];
  offset?: number;
}

/** Searches the text of the model: each hit names the element it belongs to and gives an excerpt. */
export async function searchModel(mcl: SearchAccess, locator: string, request: SearchRequest, scopes: NameScopes = {}) {
  const within = request.of?.length ? await idsOf(mcl, locator, request.of, scopes) : undefined;
  if (within && !Array.isArray(within)) return within;
  let result: TextSearchResult;
  try {
    result = await mcl.searchText(locator, {
      pattern: request.pattern,
      ...(request.schemas?.length ? { schemas: request.schemas } : {}),
      ...(within ? { within } : {}),
      limit: SEARCH_LIMIT,
      offset: request.offset ?? 0,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  const references = await namedReferences(mcl, locator, scopes);
  return {
    hits: result.hits.map((hit) => {
      // A note is told by the element it annotates.
      const element = hit.schema === NOTE_SCHEMA && hit.owner ? hit.owner : hit;
      return {
        element: references.get(String(element.id))?.reference ?? String(element.id),
        kind: element.schema,
        in: hit.schema,
        property: hit.property,
        ...(hit.language ? { language: hit.language } : {}),
        excerpt: hit.excerpt,
      };
    }),
    total: result.total,
    remaining: result.remaining,
  };
}

/** The notes of the named elements and of what they own, in full; all the notes without `of`. In batches. */
export async function readNotes(mcl: SearchAccess, locator: string, request: { of?: string[]; offset?: number }, scopes: NameScopes = {}) {
  const within = request.of?.length ? await idsOf(mcl, locator, request.of, scopes) : undefined;
  if (within && !Array.isArray(within)) return within;
  const references = await namedReferences(mcl, locator, scopes);
  const all = await ownedNotes(mcl, locator, within);
  const offset = request.offset ?? 0;
  const notes: { element: string; kind: string; content: Record<string, string> }[] = [];
  let characters = 0;
  for (const { owner, content } of all.slice(offset)) {
    characters += lengthOf(content);
    if (notes.length > 0 && characters > READ_BUDGET) break;
    notes.push({ element: references.get(owner.id)?.reference ?? owner.id, kind: owner.schema, content });
  }
  const remaining = Math.max(0, all.length - offset - notes.length);
  return { notes, total: all.length, remaining, ...(remaining ? { next_offset: offset + notes.length } : {}) };
}
