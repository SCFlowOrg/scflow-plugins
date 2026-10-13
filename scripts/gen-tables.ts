/**
 * gen:tables — generate table views in plugins/<name>/ui.json from the MCL
 * schemas of packages/<name>-core/schemas.yaml (or .json).
 *
 * Usage: bun run gen:tables <plugin> [--document <docType>]
 *
 * Non-destructive merge: existing views/columns keep their manual settings
 * (width, order, title, editable...); only missing keys are added. Columns
 * marked `"generated": false` and extra columns are left untouched.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as yaml from "js-yaml";

type Json = Record<string, any>;

const [plugin, ...rest] = process.argv.slice(2);
if (!plugin) {
  console.error("usage: bun run gen:tables <plugin> [--document <docType>]");
  process.exit(1);
}
const docFlag = rest.indexOf("--document");
const docTypeArg = docFlag >= 0 ? rest[docFlag + 1] : undefined;

const root = process.cwd();
const pkgDir = join(root, "packages", `${plugin}-core`);
const uiPath = join(root, "plugins", plugin, "ui.json");

function loadSchemas(): Json {
  for (const name of ["schemas.yaml", "schemas.yml", "schemas.json", "src/schemas.yaml", "src/schemas.yml", "src/schemas.json"]) {
    const p = join(pkgDir, name);
    if (existsSync(p)) {
      const text = readFileSync(p, "utf8");
      return (name.endsWith(".json") ? JSON.parse(text) : yaml.load(text)) as Json;
    }
  }
  throw new Error(`no schemas.yaml/schemas.json in ${pkgDir}`);
}

const SYSTEM_HIDDEN = new Set(["id"]);

function humanize(name: string): string {
  const s = name.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Built-in core scalar types -> shell value types. */
const BUILTIN_VALUE_TYPES: Record<string, string> = {
  string: "text",
  identifier: "text",
  uuid: "text",
  email: "email",
  markdown: "multiline",
  boolean: "boolean",
  integer: "number",
  number: "number",
  date: "date",
  date_time: "date",
  time: "text",
};

/** Maps a core property type to a shell column `{ type, config? }`, following `extends` chains. */
function columnType(prop: Json, scalars: Map<string, Json>, schemaNames: Set<string>): Json | null {
  if (prop.is_array) return null;
  let t = String(prop.type ?? "string");
  if (schemaNames.has(t)) {
    // Single-valued relation: the value is the target key, edited by core-plugin's picker.
    const config: Json = { targetSchema: t };
    if (!prop.mandatory) config.optional = true;
    return { type: "core-plugin:relation", config };
  }
  const seen = new Set<string>();
  while (scalars.has(t) && !seen.has(t)) {
    seen.add(t);
    const scalar = scalars.get(t)!;
    if (Array.isArray(scalar.enum)) {
      const options = (scalar.enum as unknown[]).map((v) => {
        const key = `${scalar.name}.${String(v)}`;
        ui.messages.en[key] ??= humanize(String(v));
        ui.messages.fr[key] ??= humanize(String(v));
        return { value: String(v), label: key };
      });
      return { type: "enum", config: { options } };
    }
    t = String(scalar.extends ?? scalar.type ?? "string");
  }
  return { type: BUILTIN_VALUE_TYPES[t] ?? "text" };
}

function mergeMissing(target: Json, source: Json): Json {
  for (const [k, v] of Object.entries(source)) {
    if (!(k in target)) target[k] = v;
    else if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object" && !Array.isArray(target[k])) {
      mergeMissing(target[k], v);
    }
  }
  return target;
}

const model = loadSchemas();
const schemas: Json[] = model.schemas ?? [];
const scalars = new Map<string, Json>((model.scalar_types ?? []).map((s: Json) => [s.name, s]));
const schemaNames = new Set(schemas.map((s) => s.name));

const ui: Json = existsSync(uiPath) ? JSON.parse(readFileSync(uiPath, "utf8")) : { version: 1 };
ui.views ??= [];
ui.messages ??= {};
ui.messages.en ??= {};
ui.messages.fr ??= {};

const report: string[] = [];
for (const schema of schemas) {
  if (!schema.is_root || schema.embedded || schema.ui_access === "hidden") continue;
  const readOnly = schema.ui_access === "read_only";
  const name: string = schema.name;
  const columns: Json[] = [];
  let order = 10;
  for (const prop of schema.properties ?? []) {
    if (SYSTEM_HIDDEN.has(prop.name) || prop.ui_access === "hidden") continue;
    const ct = columnType(prop, scalars, schemaNames);
    if (!ct) continue;
    const titleKey = `${name}.${prop.name}`;
    ui.messages.en[titleKey] ??= humanize(prop.name);
    ui.messages.fr[titleKey] ??= humanize(prop.name);
    columns.push({
      key: prop.name,
      ...ct,
      title: titleKey,
      editable: !readOnly && prop.ui_access !== "read_only" && !prop.constant,
      order,
    });
    order += 10;
  }
  const viewKey = `${name}.view`;
  const emptyKey = `${name}.empty`;
  ui.messages.en[viewKey] ??= humanize(name);
  ui.messages.fr[viewKey] ??= humanize(name);
  ui.messages.en[emptyKey] ??= "No row.";
  ui.messages.fr[emptyKey] ??= "Aucune ligne.";

  const generated: Json = {
    id: name,
    title: viewKey,
    type: "table",
    config: {
      rows: { ref: "core-plugin:tableRows" },
      creatable: !readOnly,
      deletable: !readOnly,
      emptyText: emptyKey,
      createEvent: "core-plugin/row.create",
      commitEvent: "core-plugin/row.update",
      deleteEvent: "core-plugin/row.delete",
      columns: [],
    },
  };
  if (docTypeArg) generated.document = docTypeArg;

  let view = ui.views.find((v: Json) => v.id === name);
  if (!view) {
    view = generated;
    ui.views.push(view);
    report.push(`+ view ${name}`);
  } else {
    mergeMissing(view, generated);
    report.push(`~ view ${name}`);
  }
  view.config.columns ??= [];
  for (const col of columns) {
    const existing = view.config.columns.find((c: Json) => c.key === col.key);
    if (!existing) {
      view.config.columns.push(col);
      report.push(`  + column ${col.key}`);
    } else if (existing.generated !== false) {
      // Type mapping is authoritative for generated columns; other keys stay hand-tunable.
      existing.type = col.type;
      if (col.config) existing.config = col.config;
      else delete existing.config;
      delete existing.options;
      mergeMissing(existing, col);
    }
  }
}

writeFileSync(uiPath, JSON.stringify(ui, null, 2) + "\n");
console.log(`gen:tables ${plugin} -> ${uiPath}\n${report.join("\n") || "(no root schema)"}`);
