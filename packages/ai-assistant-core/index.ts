/**
 * ai-assistant-core — pure helpers for a natural-language assistant on MCL
 * documents: describe the schemas and the dataset to the model, check the
 * script it proposes, and summarise it for the user. Only MCL types; the
 * MclAccess and locators are injected.
 */
import type { MclAccess } from "@scfloworg/core";
import { namedReferences, type NameScopes } from "names-core";
import { NOTE_SCHEMA, summariseNotes, type NoteSummary, type SearchAccess } from "./notes";

export { NOTE_SCHEMA, readNotes, searchModel, summariseNotes, type NoteSummary, type SearchAccess, type SearchRequest } from "./notes";

export { nameScopesOf, namedReferences, referencesOf, type NameScopes, type ReferenceOf } from "names-core";

type Row = Record<string, unknown>;

/** Meta-schemas of the built-in: never described as business schemas. */
const META = new Set(["schema", "scalar_type", "dataset", "extension"]);

export interface PropertyInfo {
  name: string;
  type: string;
  constraints?: Row;
  default?: unknown;
}
export interface SchemaInfo {
  name: string;
  description?: string;
  extends?: string;
  singleton?: boolean;
  /** Names are unique among the instances that share the first of these relations that is set; `[]` = in the dataset. */
  name_scope?: string[];
  properties: PropertyInfo[];
}
export interface ScalarInfo {
  name: string;
  extends?: string;
  enum?: unknown[];
}
export interface ModelDescription {
  schemas: SchemaInfo[];
  scalar_types: ScalarInfo[];
}

const KEEP_CONSTRAINTS = [
  "mandatory", "constant", "is_array", "is_set", "owner", "inverse_name", "inverse_is_array",
  "min_length", "max_length", "minimum", "maximum", "enum", "pattern", "extension", "singleton",
];

function compactConstraints(raw: unknown): Row | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Row = {};
  for (const key of KEEP_CONSTRAINTS) {
    const value = (raw as Row)[key];
    if (value !== undefined && value !== null && value !== false) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

interface ManifestLike {
  namespace?: unknown;
  schemas?: Row[];
  scalar_types?: Row[];
}

/** Compact description of the schemas and enum types of the modules, under their qualified names. */
export function describeModel(modules: readonly { manifest: ManifestLike }[]): ModelDescription {
  const qualified = ({ namespace }: ManifestLike, name: unknown) => `${String(namespace)}.${String(name)}`;
  return {
    schemas: modules.flatMap(({ manifest }) =>
      (manifest.schemas ?? []).filter((s) => !s.facet_of).map((s) => {
        const properties = ((s.properties ?? []) as Row[]).map((p) => {
          const info: PropertyInfo = { name: String(p.name), type: String(p.type) };
          const c = compactConstraints(p);
          if (c) info.constraints = c;
          if (p.default_value !== null && p.default_value !== undefined) info.default = p.default_value;
          return info;
        });
        const info: SchemaInfo = { name: qualified(manifest, s.name), properties };
        if (typeof s.description === "string" && s.description) info.description = s.description;
        if (typeof s.extends === "string" && s.extends) info.extends = s.extends;
        if (s.singleton === true) info.singleton = true;
        if (Array.isArray(s.name_scope)) info.name_scope = s.name_scope.map(String);
        return info;
      }),
    ),
    scalar_types: modules.flatMap(({ manifest }) =>
      (manifest.scalar_types ?? []).filter((t) => Array.isArray(t.enum)).map((t) => ({
        name: qualified(manifest, t.name),
        extends: typeof t.extends === "string" ? t.extends : undefined,
        enum: t.enum as unknown[],
      })),
    ),
  };
}

export interface DatasetDescription {
  /** Instances per schema, possibly truncated. */
  instances: Record<string, Row[]>;
  /** Schemas whose list was cut at `limit`, with their real count. */
  truncated: Record<string, number>;
  /**
   * The notes about the document as a whole, by position, with their full
   * title and content: the context of the document. Absent when there is none.
   */
  document_notes?: Row[];
  /** Which elements have notes, without their text: `read_notes` gives it. Absent when none has. */
  element_notes?: NoteSummary[];
}

/** Schema of the notes about the whole document; they are the context of the dataset, not one of its entities. */
export const DOCUMENT_NOTE_SCHEMA = "scflow.document_note";

function compactValue(value: unknown): unknown {
  if (typeof value === "string" && value.length > 200) return `${value.slice(0, 200)}…`;
  if (Array.isArray(value)) return value.length === 0 ? undefined : value.map(compactValue);
  if (value && typeof value === "object") {
    const out: Row = {};
    for (const [k, v] of Object.entries(value)) {
      const c = compactValue(v);
      if (c !== undefined && c !== null && c !== "") out[k] = c;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}

/** Name scopes of the schemas of a model description. */

/**
 * Instances of the document, empty values dropped, at most `limit` per schema.
 * With `scopes`, an instance that is referred to by name shows its `reference`
 * instead of its id, and so does every relation that points to one: the
 * assistant designates entities by name, never by id.
 */
export async function describeDataset(
  mcl: MclAccess,
  locator: string,
  schemaNames: string[],
  limit = 50,
  scopes: NameScopes = {},
  /** Keeps from the rows of a schema those to describe, such as one level of the model. */
  select: (schema: string, rows: Row[]) => Row[] = (_schema, rows) => rows,
): Promise<DatasetDescription> {
  const references = await namedReferences(mcl, locator, scopes);
  const swap = (v: unknown) => (typeof v === "string" ? references.get(v)?.reference ?? v : v);
  const show = (row: Row): Row => {
    const { id, ...rest } = (compactValue(row) ?? {}) as Row;
    const own = references.get(String(row.id));
    const out: Row = own ? { reference: own.reference, ...(own.full !== own.reference ? { qualified_name: own.full } : {}) } : { id };
    for (const [key, value] of Object.entries(rest)) out[key] = Array.isArray(value) ? value.map(swap) : swap(value);
    return out;
  };
  const instances: Record<string, Row[]> = {};
  const truncated: Record<string, number> = {};
  const description: DatasetDescription = { instances, truncated };
  for (const schema of schemaNames) {
    let rows: Row[];
    try {
      rows = (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
    } catch {
      continue; // extension schemas are not addressable: their fields come with the target
    }
    if (schema === NOTE_SCHEMA && rows.length > 0) {
      // A note cut short loses information: only say where the notes are.
      description.element_notes = await summariseNotes(mcl as SearchAccess, locator, scopes);
      continue;
    }
    if (schema !== DOCUMENT_NOTE_SCHEMA) rows = select(schema, rows);
    if (rows.length === 0) continue;
    if (schema === DOCUMENT_NOTE_SCHEMA) {
      // Context, read in full and in order: neither cut at 200 characters nor at `limit`.
      description.document_notes = [...rows]
        .sort((a, b) => Number(a.position) - Number(b.position))
        .map(({ id, title, content, position }) => ({ id, position, title, content }));
      continue;
    }
    instances[schema] = rows.slice(0, limit).map(show);
    if (rows.length > limit) truncated[schema] = rows.length;
  }
  return description;
}

/** A part of the model, as a business plugin reads it: one scope when it is named, else what its context shows. */
export interface ScopeReading {
  scope?: string;
  select(schema: string, rows: Row[]): Row[];
}

/** What a business plugin tells the assistant about the document the user is looking at. */
export interface ContextProvider {
  /** The context of the active document, computed when it is called. */
  current(locator: string): Promise<Row>;
  /** The model of one scope by name; without a name, what the context shows. Throws when the scope does not exist. */
  readScope?(locator: string, scope?: string): Promise<ScopeReading>;
}

/** The result of `current_context`: what the provider says, and the notes of the document, in full. */
export async function currentContext(mcl: MclAccess, locator: string, provider?: ContextProvider): Promise<Row> {
  const provided = provider ? await provider.current(locator) : {};
  const notes = (await describeDataset(mcl, locator, [DOCUMENT_NOTE_SCHEMA], 50)).document_notes;
  return { ...provided, document_notes: notes ?? [] };
}

/**
 * `describe_dataset` by scope: what the provider selects when it reads by scope, else the whole dataset.
 * A scope that does not exist is refused with the names of the scopes.
 */
export async function describeByScope(
  mcl: MclAccess,
  locator: string,
  schemaNames: string[],
  scopes: NameScopes,
  provider?: ContextProvider,
  scope?: string,
): Promise<DatasetDescription | { error: string }> {
  if (!provider?.readScope) {
    return scope ? { error: "This document has no scopes to read by." } : describeDataset(mcl, locator, schemaNames, 50, scopes);
  }
  let reading: ScopeReading;
  try {
    reading = await provider.readScope(locator, scope || undefined);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  const data = await describeDataset(mcl, locator, schemaNames, 50, scopes, reading.select);
  return { ...(reading.scope ? { scope: reading.scope } : {}), ...data } as never;
}

export type ScriptStep = Row & { kind?: string; schema?: string; as?: string; input?: unknown; filters?: unknown };

const KINDS = ["query", "create", "update", "delete"];

/** Accept both `{kind, schema}` and the short `{create: "actor"}` form; return the normalised step. */
export function normaliseStep(step: ScriptStep): ScriptStep {
  if (typeof step.kind === "string") return step;
  for (const kind of KINDS) {
    if (typeof step[kind] === "string") {
      const { [kind]: schema, ...rest } = step;
      return { ...rest, kind, schema: schema as string };
    }
  }
  return step;
}

/**
 * Static check of a proposed script against the model: known kinds, known
 * schemas, known property names in create/update inputs. Returns errors; an
 * empty list means the script may be run.
 */
export function checkScript(commands: unknown, model: ModelDescription): string[] {
  if (!Array.isArray(commands) || commands.length === 0) return ["the script needs at least one command"];
  const errors: string[] = [];
  const byName = new Map(model.schemas.map((s) => [s.name, s]));
  const propsOf = (name: string): Set<string> => {
    const out = new Set<string>(["id", "name"]);
    let schema = byName.get(name);
    const seen = new Set<string>();
    while (schema && !seen.has(schema.name)) {
      seen.add(schema.name);
      for (const p of schema.properties) out.add(p.name);
      schema = schema.extends ? byName.get(schema.extends) : undefined;
    }
    // extension fields are flattened into their target
    for (const s of model.schemas) {
      const link = s.properties.find((p) => p.constraints?.extension === true);
      if (link?.type === name) for (const p of s.properties) if (p !== link) out.add(p.name);
    }
    return out;
  };
  commands.forEach((raw, index) => {
    const n = index + 1;
    if (!raw || typeof raw !== "object") return void errors.push(`#${n}: not an object`);
    const step = normaliseStep(raw as ScriptStep);
    if (!step.kind || !KINDS.includes(step.kind)) return void errors.push(`#${n}: unknown kind ${JSON.stringify(step.kind)}`);
    if (!step.schema || !byName.has(step.schema)) return void errors.push(`#${n}: unknown schema ${JSON.stringify(step.schema)}`);
    if (step.kind === "create" || step.kind === "update") {
      if (step.input === undefined) return void errors.push(`#${n}: ${step.kind} needs an input`);
      const known = propsOf(step.schema);
      const entries = Array.isArray(step.input) ? step.input : [step.input];
      for (const entry of entries) {
        if (!entry || typeof entry !== "object") { errors.push(`#${n}: input entries must be objects`); continue; }
        for (const key of Object.keys(entry)) {
          if (!known.has(key)) errors.push(`#${n}: ${step.schema} has no property "${key}"`);
        }
      }
    }
  });
  return errors;
}

function labelOf(entry: unknown, language: string): string | null {
  if (!entry || typeof entry !== "object") return null;
  const e = entry as Row;
  for (const key of ["name", "title"]) {
    const v = e[key];
    if (typeof v === "string") return v;
    if (v && typeof v === "object") {
      const map = v as Record<string, unknown>;
      const text = map[language] ?? map.en ?? Object.values(map)[0];
      if (typeof text === "string") return text;
    }
  }
  return null;
}

/** One human line per created/updated/deleted instance, e.g. `create actor "C1"`. */
export function summariseScript(commands: ScriptStep[], language = "en"): string[] {
  const lines: string[] = [];
  for (const raw of commands) {
    const step = normaliseStep(raw);
    if (step.kind === "query") continue;
    const entries = step.input === undefined ? [undefined] : Array.isArray(step.input) ? step.input : [step.input];
    for (const entry of entries) {
      const label = labelOf(entry, language);
      lines.push(`${step.kind} ${step.schema}${label ? ` "${label}"` : ""}`);
    }
  }
  return lines;
}

/** System prompt: the goal, the action-only editing rules, and the plugin guidelines. */
export function buildSystemPrompt(guidelines: string[] = []): string {
  return [
    "You help the user build and modify a model in natural language.",
    "Begin each turn by calling current_context: it gives the graph the user is looking at (the whole network, or the inside of one actor or of one route) with the selection, the notes of the document, the scopes and the shared vocabulary. Then call describe_model, then describe_dataset, before proposing changes.",
    "The current graph is the default, never a limit: on the graph of an actor or of a route, create and read inside it when the request names no other. describe_dataset reads the whole model, or that actor or route on its graph; give its `scope` to read the actors of one scope only.",
    "The document_notes that describe_dataset returns are the context of the document, such as its purpose and its assumptions: read them before answering, and follow them.",
    "The notes of the elements carry information the model does not hold, such as lead times or capacities. describe_dataset only says which elements have notes, in element_notes: before answering from them, call read_notes on every element the question concerns, such as every actor and flow of a path. search_model finds words in notes, names and descriptions; give it variants (delay|lead time). A search with no result does not prove the information is missing: read the notes of the elements concerned first.",
    "In an answer drawn from notes, name the elements whose notes you used, and say which elements concerned have no such information.",
    "Every change is made with action tools; there is no other way to write. Business actions (such as scflow-create_actor) fill defaults and keep the model consistent: prefer them. Generic actions named <plugin>-create_<schema>, <plugin>-update_<schema> and <plugin>-delete_<schema> cover the other schemas.",
    "Each action call is one approved, undoable step. Whenever a request needs more than one change, call actions_batch once with all of them, never several action tools in the same answer: the user approves one card and the whole change is one undo step.",
    "Write the steps of actions_batch as its description says: the action ids of its enum, and its syntax for using the result of an earlier step.",
    "A reference such as `${name}` or `${name.path}` is only for the result of a step; name anything that existed before the request by its name.",
    "When a tool returns an error, read it, fix the arguments and retry; quote the error to the user if you cannot fix it.",
    "localized_string / localized_markdown values are maps keyed by language, e.g. { en: 'Plant', fr: 'Usine' }.",
    "Designate an entity by its name, as short as it stays unambiguous (`Line 1`), or qualified with `/` when two share it (`Lyon / Assembly`): the `reference` that describe_dataset and the actions return. Names are unique among siblings (describe_model gives each schema's name_scope), and a name cannot contain `/`. When a name is ambiguous the error lists the candidates: pick one. Never show an id to the user, and never invent one: only the entities without a name (a flow, a held item, a stop of a route, a note) are given by the id that describe_dataset or an earlier action returned.",
    "If no action can make the requested change, say so instead of approximating it.",
    "If the request is ambiguous, ask a question instead of acting.",
    "Project specific instructions, when given, take priority over these generic rules and the domain guidelines if they conflict.",
    ...guidelines.map((g) => `Domain guideline: ${g}`),
  ].join("\n");
}
