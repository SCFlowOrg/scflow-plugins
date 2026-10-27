/**
 * ai-assistant-core — pure helpers for a natural-language assistant on MCL
 * documents: describe the schemas and the dataset to the model, check the
 * script it proposes, and summarise it for the user. Only MCL types; the
 * MclAccess and locators are injected.
 */
import type { MclAccess } from "@scfloworg/core";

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

/** Compact description of every business schema and scalar type of the built-in. */
export async function describeModel(mcl: MclAccess, builtin: string): Promise<ModelDescription> {
  const schemas = (await mcl.runCommand(builtin, { kind: "query", schema: "schema" } as never)).after as Row[];
  const scalars = (await mcl.runCommand(builtin, { kind: "query", schema: "scalar_type" } as never)).after as Row[];
  return {
    schemas: schemas
      .filter((s) => typeof s.name === "string" && !META.has(s.name as string))
      .map((s) => {
        const constraints = (s.constraints ?? {}) as Row;
        const properties = ((s.properties ?? []) as Row[])
          .filter((p) => !((p.constraints as Row | undefined)?.__generated))
          .map((p) => {
            const info: PropertyInfo = { name: String(p.name), type: String(p.type) };
            const c = compactConstraints(p.constraints);
            if (c) info.constraints = c;
            if (p.default_value !== null && p.default_value !== undefined) info.default = p.default_value;
            return info;
          });
        const info: SchemaInfo = { name: String(s.name), properties };
        if (typeof s.description === "string" && s.description) info.description = s.description;
        if (typeof s.extends === "string" && s.extends) info.extends = s.extends;
        if (s.singleton === true || constraints.singleton === true) info.singleton = true;
        return info;
      }),
    scalar_types: scalars
      .filter((t) => Array.isArray((t.constraints as Row | undefined)?.enum) || Array.isArray(t.enum))
      .map((t) => ({
        name: String(t.name),
        extends: typeof t.extends === "string" ? t.extends : undefined,
        enum: ((t.constraints as Row | undefined)?.enum ?? t.enum) as unknown[],
      })),
  };
}

export interface DatasetDescription {
  /** Instances per schema, possibly truncated. */
  instances: Record<string, Row[]>;
  /** Schemas whose list was cut at `limit`, with their real count. */
  truncated: Record<string, number>;
}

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

/** Instances of the document, empty values dropped, at most `limit` per schema. */
export async function describeDataset(
  mcl: MclAccess,
  locator: string,
  schemaNames: string[],
  limit = 50,
): Promise<DatasetDescription> {
  const instances: Record<string, Row[]> = {};
  const truncated: Record<string, number> = {};
  for (const schema of schemaNames) {
    let rows: Row[];
    try {
      rows = (await mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
    } catch {
      continue; // extension schemas are not addressable: their fields come with the target
    }
    if (rows.length === 0) continue;
    instances[schema] = rows.slice(0, limit).map((row) => (compactValue(row) ?? {}) as Row);
    if (rows.length > limit) truncated[schema] = rows.length;
  }
  return { instances, truncated };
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
  for (const key of ["display_name", "name", "title"]) {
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

/** System prompt: the goal, the command language, and the plugin guidelines. */
export function buildSystemPrompt(guidelines: string[] = []): string {
  return [
    "You help the user build and modify instances of an MCL model in natural language.",
    "Always start by calling describe_model, then describe_dataset, before proposing changes.",
    "When business action tools are offered (names like scflow_create_actor), prefer them: they take names instead of ids, fill defaults and keep the model consistent. Each call is one approved, undoable step.",
    "In actions_batch, `action` is the action id with slashes (e.g. \"scflow/create_item\"), never the tool name with underscores (\"scflow_create_item\"): use exactly one of the ids listed in its enum.",
    "Otherwise, answer with a short explanation, then call apply_script ONCE with the whole change as an MCL script; the user approves or refuses it.",
    "When a tool returns an error, read it, fix the arguments and retry; quote the error to the user if you cannot fix it.",
    "Call check_script first and fix every error it reports.",
    "MCL script: { commands: [ { kind: 'create'|'update'|'delete'|'query', schema, input?, filters?, as? } ] }.",
    "create: input is an object or an array of objects, one per instance; omitted properties take their default.",
    "update/delete: filters select instances, e.g. { id: '<uuid>' }, { or: [{id: 'a'},{id: 'b'}] }; update input patches only named properties.",
    "Relations take the id of the target instance. To reference an instance created earlier in the script, name that step with `as` and use a placeholder like \"${t.after.0.id}\" (index in the `after` list).",
    "localized_string / localized_markdown values are maps keyed by language, e.g. { en: 'Plant', fr: 'Usine' }.",
    "Properties of extension schemas are written directly on their target schema; never address an extension schema.",
    "Never invent ids: use ids read from describe_dataset or placeholders.",
    "If the request is ambiguous, ask a question instead of proposing a script.",
    "Project specific instructions, when given, take priority over these generic rules and the domain guidelines if they conflict.",
    ...guidelines.map((g) => `Domain guideline: ${g}`),
  ].join("\n");
}
