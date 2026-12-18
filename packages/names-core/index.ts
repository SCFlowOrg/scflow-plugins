/**
 * names-core — references by name. An instance is designated by its name, as
 * short as it stays unambiguous, with its scopes and `/` when two share it
 * (`Line 1`, `Lyon / Line 1`); its id is a technical key no interface shows.
 * Pure: the MclAccess is injected, the scopes come from the `name_scope` of the
 * schemas of the installed modules.
 */
import type { MclAccess } from "@scfloworg/core";

type Row = Record<string, unknown>;

/** Qualified schema name → `name_scope`, for the schemas that are referred to by name. */
export type NameScopes = Record<string, string[]>;

/** Name scopes of the schemas of the installed modules, under their qualified names. */
export function nameScopesOf(modules: readonly { manifest: { namespace?: unknown; schemas?: Row[] } }[]): NameScopes {
  return Object.fromEntries(modules.flatMap(({ manifest }) =>
    (manifest.schemas ?? []).filter((s) => Array.isArray(s.name_scope)).map((s) => [`${String(manifest.namespace)}.${String(s.name)}`, (s.name_scope as unknown[]).map(String)] as const)));
}

/**
 * The value of a scope relation of a row: a property, or a path of relations such as `scope.level.owner_actor`,
 * followed through `byId`, the rows of the dataset by id. Undefined when the path leaves the rows.
 */
function relationValue(row: Row, relation: string, byId?: ReadonlyMap<string, Row>): unknown {
  let current: Row | undefined = row;
  const steps = relation.split(".");
  for (const [i, step] of steps.entries()) {
    const value = current?.[step];
    if (i === steps.length - 1) return value;
    const id: unknown = value && typeof value === "object" ? (value as Row).id : value;
    current = typeof id === "string" ? byId?.get(id) : undefined;
  }
  return undefined;
}

export interface ReferenceOf {
  /** The name as short as it stays unambiguous among its schema: `Line 1`, or `Lyon / Line 1`. */
  reference: string;
  /** The qualified name, with every scope: `France / Lyon / Line 1`. */
  full: string;
}

/**
 * Languages in which a localized name is read, first that has a text, then any
 * language present. An interface passes its display order (the interface
 * language when the document declares it, else the source language); `en`
 * when none is given.
 */
export type NameLanguages = readonly string[];

const DEFAULT_LANGUAGES: NameLanguages = ["en"];

const textOf = (name: unknown, languages: NameLanguages): string => {
  if (typeof name === "string") return name;
  if (name && typeof name === "object") {
    const map = name as Record<string, unknown>;
    const text = [...languages.map((l) => map[l]), ...Object.values(map)].find((v) => typeof v === "string" && v);
    return typeof text === "string" ? text : "";
  }
  return "";
};

/**
 * The reference of every instance of the schemas that have a `name_scope`, by
 * id: its name, preceded by the names of its scopes only as far as another
 * instance of the schema shares the same ending. `rowsBySchema` holds the whole
 * dataset of those schemas (the scopes are read in it). Localized names are read
 * in `languages`, and two instances are told apart in that reading.
 */
export function referencesOf(rowsBySchema: Record<string, Row[]>, scopes: NameScopes, languages: NameLanguages = DEFAULT_LANGUAGES): Map<string, ReferenceOf> {
  const byId = new Map<string, { schema: string; row: Row }>();
  for (const [schema, rows] of Object.entries(rowsBySchema)) for (const row of rows) byId.set(String(row.id), { schema, row });
  const rowById = new Map([...byId].map(([id, entry]) => [id, entry.row] as const));
  const chainOf = (id: string, seen = new Set<string>()): string[] => {
    const entry = byId.get(id);
    if (!entry || seen.has(id)) return [];
    seen.add(id);
    const parent = (scopes[entry.schema] ?? []).map((relation) => relationValue(entry.row, relation, rowById)).find((v) => typeof v === "string" && v) as string | undefined;
    return [...(parent ? chainOf(parent, seen) : []), textOf(entry.row.name, languages)];
  };
  const out = new Map<string, ReferenceOf>();
  for (const [schema, rows] of Object.entries(rowsBySchema)) {
    if (!scopes[schema]) continue;
    const chains = rows.map((row) => ({ id: String(row.id), chain: chainOf(String(row.id)) }));
    const endings = new Map<string, number>();
    for (const { chain } of chains) {
      for (let n = 1; n <= chain.length; n++) {
        const key = chain.slice(-n).join(" / ");
        endings.set(key, (endings.get(key) ?? 0) + 1);
      }
    }
    for (const { id, chain } of chains) {
      let n = 1;
      while (n < chain.length && endings.get(chain.slice(-n).join(" / ")) !== 1) n++;
      out.set(id, { reference: chain.slice(-n).join(" / "), full: chain.join(" / ") });
    }
  }
  return out;
}

/** The whole dataset of the schemas referred to by name, read to compute their references. */
export async function namedReferences(mcl: MclAccess, locator: string, scopes: NameScopes, languages: NameLanguages = DEFAULT_LANGUAGES): Promise<Map<string, ReferenceOf>> {
  const rows: Record<string, Row[]> = {};
  for (const schema of Object.keys(scopes)) {
    try {
      rows[schema] = (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
    } catch {
      rows[schema] = [];
    }
  }
  return referencesOf(rows, scopes, languages);
}


/** Every text of a name, in every language (names are compared in all of them). */
function textsOf(name: unknown): string[] {
  if (typeof name === "string") return [name.trim()].filter(Boolean);
  if (name && typeof name === "object") return Object.values(name as Row).filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean);
  return [];
}

/** The first relation of a `name_scope` that is set on a row, with its value: the scope the name is unique in. */
function scopeKeyOf(row: Row, scope: readonly string[], byId?: ReadonlyMap<string, Row>): string {
  for (const relation of scope) {
    const value = relationValue(row, relation, byId);
    if (typeof value === "string" && value) return `${relation}:${value}`;
  }
  return "";
}

/**
 * The name that `candidate` would share with another instance of its schema in
 * the same scope, or undefined. `rows` are the instances of the schema; the
 * candidate is excluded by `id` when it already exists. The engine refuses
 * such a name when the transaction ends, with the ids of both instances: asking
 * first lets an interface say it in words.
 */
export function nameConflict(rows: readonly Row[], scope: readonly string[], candidate: Row, related: readonly Row[] = []): string | undefined {
  const mine = textsOf(candidate.name);
  if (mine.length === 0) return undefined;
  // A relation of the scope can be a path, such as `scope.level.owner_actor`: `related` holds the rows it goes through.
  const byId = new Map([...related, ...rows].map((row) => [String(row.id), row] as const));
  const key = scopeKeyOf(candidate, scope, byId);
  for (const row of rows) {
    if (candidate.id !== undefined && row.id === candidate.id) continue;
    if (scopeKeyOf(row, scope, byId) !== key) continue;
    const taken = textsOf(row.name);
    const clash = mine.find((text) => taken.includes(text));
    if (clash !== undefined) return clash;
  }
  return undefined;
}

/**
 * The reference of every held item (`item_at_actor`), by id: its actor, its item and its name when it has one,
 * joined by ` | `, each part as short as it stays unambiguous (`Lyon | Part A | for Line 1`). It is the text a
 * spreadsheet writes for a held item and the text a table shows for the end of a flow. `references` holds those of
 * the actors and the items, as `referencesOf` computes them.
 */
export function heldItemReferences(held: readonly Row[], references: ReadonlyMap<string, ReferenceOf>, languages: NameLanguages = DEFAULT_LANGUAGES): Map<string, string> {
  const part = (value: unknown) => {
    const id = value && typeof value === "object" ? (value as Row).id : value;
    return typeof id === "string" ? references.get(id)?.reference ?? "" : "";
  };
  return new Map(held.map((row) => {
    const name = textOf(row.name, languages).trim();
    return [String(row.id), [part(row.actor), part(row.item), ...(name ? [name] : [])].join(" | ")] as const;
  }));
}
