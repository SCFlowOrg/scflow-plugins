/**
 * gen:tables — generate table views in plugins/<name>/ui.json from the MCL
 * manifest of packages/<name>-core/module.yaml or the published `@scfloworg/module-<name>-core` (or schemas.yaml, .json). It runs
 * with `bun run build`. The properties of a facet are not generated: a table
 * gets those columns when its plugin starts (document-runtime-core/facets.ts).
 *
 * Also generates property forms: one `propertyForms` section per root schema
 * (shell-owned shared properties panel, selection kind `core-plugin:<schema>`);
 * singletons keep a right-panel form
 * (`<schema>_properties`): singletons are bound to the document's unique
 * instance, other schemas to the row selected in their table. Singletons get
 * no table view.
 *
 * Usage: bun run gen:tables <plugin> [--document <docType>] [--include <schemas-file>]
 *
 * Non-destructive merge: existing views/columns keep their manual settings
 * (width, order, title, editable...); only missing keys are added. Columns
 * marked `"generated": false` and extra columns are left untouched.
 *
 * Pruning: entries of schemas that no longer exist are removed — generated
 * table views, property forms, singleton panels, `<schema>.*` i18n keys and
 * columns/fields whose property disappeared. Entries or columns marked
 * `"generated": false` survive.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as yaml from "js-yaml";
import { effectiveSchemas } from "./schema-properties";

type Json = Record<string, any>;

const [plugin, ...rest] = process.argv.slice(2);
if (!plugin) {
  console.error("usage: bun run gen:tables <plugin> [--document <docType>]");
  process.exit(1);
}
const docFlag = rest.indexOf("--document");
const docTypeArg = docFlag >= 0 ? rest[docFlag + 1] : undefined;

const root = process.cwd();
// A local business package, or else the published `@scfloworg/module-<plugin>-core`.
// A local directory counts only when it holds a manifest: a leftover folder (for example only
// node_modules after the package moved to npm) must not hide the published one.
const MANIFESTS = ["module.yaml", "schemas.yaml", "schemas.yml", "schemas.json", "src/schemas.yaml", "src/schemas.yml", "src/schemas.json"];
const localPkgDir = join(root, "packages", `${plugin}-core`);
const hasManifest = (dir: string) => MANIFESTS.some((name) => existsSync(join(dir, name)));
const pkgDir = hasManifest(localPkgDir) ? localPkgDir : join(root, "node_modules", "@scfloworg", `module-${plugin}-core`);
const uiPath = join(root, "plugins", plugin, "ui.json");

function loadSchemas(): Json {
  for (const name of MANIFESTS) {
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
  // Map types keyed by language: shown in the shell's current language by core-plugin.
  localized_string: "core-plugin:localized_string",
  localized_markdown: "core-plugin:localized_markdown",
};

/** True when `type` is the scalar `tag` or extends it. */
function isTagType(type: string, scalars: Map<string, Json>): boolean {
  let t = type;
  const seen = new Set<string>();
  while (!seen.has(t)) {
    if (t === "tag") return true;
    seen.add(t);
    const s = scalars.get(t);
    if (!s) return false;
    t = String(s.extends ?? s.type ?? "");
  }
  return false;
}

/** Maps a core property type to a shell column `{ type, config? }`, following `extends` chains. */
function columnType(prop: Json, scalars: Map<string, Json>, schemaNames: Set<string>): Json | null {
  let t = String(prop.type ?? "string");
  if (prop.is_array || prop.is_set) {
    // Scalars extending `tag` -> free tag editor with document-wide suggestions.
    if (isTagType(t, scalars)) return { type: "core-plugin:tag_set", config: { sources: tagSources } };
    // Enum sets (and enum lists, for now) -> checkbox set editor.
    const options = enumOptions(t, scalars);
    return options ? { type: "core-plugin:enum_set", config: { options } } : null;
  }
  if (schemaNames.has(t)) {
    // Single-valued relation: the value is the target key, edited by core-plugin's picker.
    const config: Json = { targetSchema: t };
    if (!prop.mandatory) config.optional = true;
    return { type: "core-plugin:relation", config };
  }
  const options = enumOptions(t, scalars);
  if (options) return { type: "enum", config: { options } };
  const seen = new Set<string>();
  while (scalars.has(t) && !seen.has(t)) {
    seen.add(t);
    const scalar = scalars.get(t)!;
    t = String(scalar.extends ?? scalar.type ?? "string");
  }
  return { type: BUILTIN_VALUE_TYPES[t] ?? "text" };
}

/** Enum options of a scalar type (following `extends`), labels registered as i18n keys. */
function enumOptions(type: string, scalars: Map<string, Json>): Json[] | null {
  let t = type;
  const seen = new Set<string>();
  while (scalars.has(t) && !seen.has(t)) {
    seen.add(t);
    const scalar = scalars.get(t)!;
    if (Array.isArray(scalar.enum)) {
      return (scalar.enum as unknown[]).map((v) => {
        const key = `${scalar.name}.${String(v)}`;
        ui.messages.en[key] ??= humanize(String(v));
        ui.messages.fr[key] ??= humanize(String(v));
        return { value: String(v), label: key };
      });
    }
    t = String(scalar.extends ?? scalar.type ?? "string");
  }
  return null;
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

/** A manifest as the generator reads it: names of dependencies lose their namespace, facets are left out. */
function localNames(pkg: Json): Json {
  const short = (name: unknown) => (typeof name === "string" && !name.startsWith("{") ? name.slice(name.lastIndexOf(".") + 1) : name);
  return {
    ...pkg,
    schemas: (pkg.schemas ?? []).filter((schema: Json) => !schema.facet_of).map((schema: Json) => ({
      ...schema,
      ...(schema.extends ? { extends: short(schema.extends) } : {}),
      properties: (schema.properties ?? []).map((property: Json) => ({ ...property, type: short(property.type) })),
    })),
  };
}

const model = localNames(loadSchemas());
const included: Json[] = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] !== "--include") continue;
  const path = rest[i + 1];
  if (!path) throw new Error("--include requires a schemas file");
  const text = readFileSync(join(root, path), "utf8");
  included.push(localNames((path.endsWith(".json") ? JSON.parse(text) : yaml.load(text)) as Json));
  i += 1;
}
// Additional packages enrich primary tables, but do not introduce extra views.
const all = effectiveSchemas([...(model.schemas ?? []), ...included.flatMap((pkg) => pkg.schemas ?? [])]);
const primaryNames = new Set((model.schemas ?? []).map((s: Json) => s.name));
const schemas: Json[] = all.filter((s) => primaryNames.has(s.name));
const scalars = new Map<string, Json>([...(model.scalar_types ?? []), ...included.flatMap((pkg) => pkg.scalar_types ?? [])].map((s: Json) => [s.name, s]));
const schemaNames = new Set(all.map((s) => s.name));
// Every property typed with a scalar extending `tag`, a list of tags or one (the key of a tag style): suggestion
// sources of the tag editor.
const tagSources: Json[] = all.filter((s) => !all.some((o) => o.extends === s.name)).flatMap((s) =>
  (s.properties ?? []).filter((p: Json) => isTagType(String(p.type ?? ""), scalars)).map((p: Json) => ({ schema: s.name, key: p.name })),
);

const ui: Json = existsSync(uiPath) ? JSON.parse(readFileSync(uiPath, "utf8")) : { version: 1 };
ui.views ??= [];
ui.panels ??= [];
ui.messages ??= {};
ui.messages.en ??= {};
ui.messages.fr ??= {};

const report: string[] = [];
// Abstract bases (extended by other schemas, e.g. `annotable`) never get a view or panel:
// their properties are shown on every concrete schema that inherits them.
const baseNames = new Set(all.map((s) => s.extends).filter(Boolean));
for (const schema of schemas) {
  if (baseNames.has(schema.name)) continue;
  if (!schema.is_root || schema.embedded || schema.ui_access === "hidden") continue;
  const singleton = schema.singleton === true;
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
      // `constant` properties are set at creation: editable in the table's input row
      // (MCL refuses later changes), read-only in the properties panel.
      editable: !readOnly && prop.ui_access !== "read_only" && (schema.crud?.update !== "none" || typeof prop.updated_by === "string"),
      ...(prop.constant ? { constant: true } : {}),
      order,
    });
    order += 10;
  }
  // Abstract bases (e.g. `annotable`) have no displayable property: the shell
  // refuses a table without columns, so generate neither view nor panel.
  if (columns.length === 0) continue;
  generatePanel(schema, columns, singleton, readOnly);
  if (singleton) {
    const i = ui.views.findIndex((v: Json) => v.id === name && v.config?.rows?.ref === "core-plugin:tableRows");
    if (i >= 0) {
      ui.views.splice(i, 1);
      report.push(`- view ${name} (singleton)`);
    }
    continue;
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
      creatable: !readOnly && schema.crud?.create !== "none",
      deletable: !readOnly && schema.crud?.delete !== "none",
      emptyText: emptyKey,
      createEvent: "core-plugin/row.create",
      commitEvent: "core-plugin/row.update",
      deleteEvent: "core-plugin/row.delete",
      selectEvent: "core-plugin/row.select",
      activeId: { ref: "core-plugin:selectedId" },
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
  // Drop columns whose property disappeared from the schema (unless hand-kept).
  const colKeys = new Set(columns.map((c) => c.key));
  view.config.columns = view.config.columns.filter((c: Json) => {
    if (colKeys.has(c.key) || c.generated === false) return true;
    report.push(`  - column ${c.key} (removed from schema)`);
    return false;
  });
  for (const full of columns) {
    const { constant, ...col } = full;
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
      if (constant) existing.editable = col.editable;
      mergeMissing(existing, col);
    }
  }
}

function generatePanel(schema: Json, columns: Json[], singleton: boolean, readOnly: boolean) {
  const name: string = schema.name;
  const id = `${name}_properties`;
  const titleKey = `${name}.properties`;
  const emptyKey = `${name}.propertiesEmpty`;
  ui.messages.en[titleKey] ??= humanize(name);
  ui.messages.fr[titleKey] ??= humanize(name);
  ui.messages.en[emptyKey] ??= singleton ? "Open a document." : `Select a row in the ${humanize(name).toLowerCase()} table.`;
  ui.messages.fr[emptyKey] ??= singleton ? "Ouvrez un document." : "Sélectionnez une ligne dans la table.";
  const fields = columns.map((c) => {
    const f: Json = { key: c.key, type: c.type, label: c.title, order: c.order };
    if (c.config) f.config = c.config;
    if (readOnly || !c.editable || c.constant) f.readonly = true;
    return f;
  });
  if (!singleton) {
    // Shell-owned properties panel: one section per selected schema, all in one panel.
    const old = ui.panels.findIndex((p: Json) => p.id === id && p.generated !== false);
    if (old >= 0) {
      ui.panels.splice(old, 1);
      report.push(`- panel ${id} (now propertyForms)`);
    }
    ui.messages.en[`${name}.propertiesMany`] ??= `${humanize(name)} (multiple)`;
    ui.messages.fr[`${name}.propertiesMany`] ??= `${humanize(name)} (plusieurs)`;
    ui.propertyForms ??= [];
    const genForm: Json = {
      id: name,
      selection: `core-plugin:${name}`,
      title: titleKey,
      titleMany: `${name}.propertiesMany`,
      order: 20,
      values: { ref: "core-plugin:selectedRows" },
      event: "core-plugin/property.set",
      fields: [],
    };
    let form = ui.propertyForms.find((f: Json) => f.id === name);
    if (!form) {
      form = genForm;
      ui.propertyForms.push(form);
      report.push(`+ propertyForm ${name}`);
    } else mergeMissing(form, genForm);
    const formKeys = new Set(fields.map((f) => f.key));
    form.fields = form.fields.filter((x: Json) => {
      if (formKeys.has(x.key) || x.generated === false) return true;
      report.push(`  - field ${x.key} (removed from schema)`);
      return false;
    });
    for (const f of fields) {
      const existing = form.fields.find((x: Json) => x.key === f.key);
      if (!existing) form.fields.push(f);
      else if (existing.generated !== false) {
        existing.type = f.type;
        if (f.config) existing.config = f.config;
        else delete existing.config;
        // Editability follows the schema: a property that stopped being constant becomes editable.
        if (f.readonly) existing.readonly = true;
        else delete existing.readonly;
        mergeMissing(existing, f);
      }
    }
    return;
  }
  const generated: Json = {
    id,
    surface: "rightPanel",
    title: titleKey,
    icon: "pencil",
    order: 10,
    form: {
      values: { ref: `core-plugin:singleton_${name}` },
      event: `core-plugin/${name}.property.set`,
      emptyText: emptyKey,
      fields: [],
    },
  };
  let panel = ui.panels.find((p: Json) => p.id === id);
  if (!panel) {
    panel = generated;
    ui.panels.push(panel);
    report.push(`+ panel ${id}`);
  } else {
    mergeMissing(panel, generated);
    report.push(`~ panel ${id}`);
  }
  panel.form.fields ??= [];
  const panelKeys = new Set(fields.map((f) => f.key));
  panel.form.fields = panel.form.fields.filter((x: Json) => {
    if (panelKeys.has(x.key) || x.generated === false) return true;
    report.push(`  - field ${x.key} (removed from schema)`);
    return false;
  });
  for (const f of fields) {
    const existing = panel.form.fields.find((x: Json) => x.key === f.key);
    if (!existing) panel.form.fields.push(f);
    else if (existing.generated !== false) {
      existing.type = f.type;
      if (f.config) existing.config = f.config;
      else delete existing.config;
      mergeMissing(existing, f);
    }
  }
}

// Owned sub-items: each owner relation with an array inverse becomes a
// `type: "table"` field (named after the inverse) in the parent's propertyForm,
// fed by core-plugin's `children__<child>__<key>` source and events. What a `holder` owns gets its sub-table on the
// form of each schema that extends it (actor, route); the other abstract owners have none.
// Not listed on the form of their owner: the stops of a route are read and edited on its graph.
const NO_SUB_TABLE = new Set(["route_stop.route"]);
const concreteOf = (type: string): string[] => (type === "holder" ? all.filter((s) => s.extends === type).map((s) => s.name) : [type]);
for (const child of all) {
  if (child.singleton) continue;
  for (const rel of child.properties ?? []) {
    if (rel.owner !== true || !rel.inverse_is_array || typeof rel.inverse_name !== "string" || NO_SUB_TABLE.has(`${child.name}.${rel.name}`)) continue;
    for (const parent of concreteOf(String(rel.type))) {
      const form = (ui.propertyForms ?? []).find((f: Json) => f.id === parent && f.selection === `core-plugin:${parent}`);
      // A form written by hand keeps the fields its author chose.
      if (!form || form.generated === false) continue;
      const columns: Json[] = [];
      let order = 10;
      for (const prop of child.properties ?? []) {
        if (prop === rel || SYSTEM_HIDDEN.has(prop.name) || prop.ui_access === "hidden") continue;
        const ct = columnType(prop, scalars, schemaNames);
        if (!ct) continue;
        const titleKey = `${child.name}.${prop.name}`;
        ui.messages.en[titleKey] ??= humanize(prop.name);
        ui.messages.fr[titleKey] ??= humanize(prop.name);
        columns.push({ key: prop.name, ...ct, title: titleKey, editable: child.ui_access !== "read_only" && prop.ui_access !== "read_only", order });
        order += 10;
      }
      const label = `${parent}.${rel.inverse_name}`;
      ui.messages.en[label] ??= humanize(rel.inverse_name);
      ui.messages.fr[label] ??= humanize(rel.inverse_name);
      const emptyKey = `${child.name}.empty`;
      ui.messages.en[emptyKey] ??= "No row.";
      ui.messages.fr[emptyKey] ??= "Aucune ligne.";
      const ev = (op: string) => `core-plugin/children.${child.name}.${rel.name}.${op}`;
      const field: Json = {
        key: rel.inverse_name,
        type: "table",
        label,
        multi: false,
        order: 1000,
        config: {
          rows: { ref: `core-plugin:children__${child.name}__${rel.name}` },
          creatable: child.ui_access !== "read_only",
          deletable: child.ui_access !== "read_only",
          emptyText: emptyKey,
          createEvent: ev("create"),
          commitEvent: ev("update"),
          deleteEvent: ev("delete"),
          columns,
        },
      };
      const existing = form.fields.find((x: Json) => x.key === field.key);
      if (!existing) {
        form.fields.push(field);
        report.push(`  + sub-table ${parent}.${rel.inverse_name}`);
      } else if (existing.generated !== false) {
        const keep = existing.config?.columns ?? [];
        existing.type = "table";
        existing.config = field.config;
        // Keep hand-tuned column settings (width, order...) on regeneration.
        for (const col of field.config.columns) {
          const old = keep.find((c: Json) => c.key === col.key);
          if (old) Object.assign(col, { ...old, type: col.type, config: col.config });
        }
        mergeMissing(existing, field);
      }
    }
  }
}

// Prune entries of schemas that no longer exist. `generated: false` survives.
const known = new Set(schemas.map((s) => s.name));
const pruned = new Set<string>();
ui.views = ui.views.filter((v: Json) => {
  if (v.config?.rows?.ref !== "core-plugin:tableRows" || known.has(v.id) || v.generated === false) return true;
  pruned.add(v.id);
  report.push(`- view ${v.id} (schema removed)`);
  return false;
});
ui.propertyForms = (ui.propertyForms ?? []).filter((f: Json) => {
  if (typeof f.selection !== "string" || !f.selection.startsWith("core-plugin:") || known.has(f.id) || f.generated === false) return true;
  pruned.add(f.id);
  report.push(`- propertyForm ${f.id} (schema removed)`);
  return false;
});
ui.panels = ui.panels.filter((p: Json) => {
  const m = /^(.+)_properties$/.exec(String(p.id ?? ""));
  if (!m || known.has(m[1]) || p.generated === false) return true;
  pruned.add(m[1]);
  report.push(`- panel ${p.id} (schema removed)`);
  return false;
});
for (const lang of [ui.messages.en, ui.messages.fr]) {
  for (const key of Object.keys(lang ?? {})) {
    const schema = key.slice(0, key.indexOf("."));
    if (pruned.has(schema)) {
      delete lang[key];
      report.push(`- message ${key}`);
    }
  }
}

// Every tag field suggests every tag, those of handwritten forms included.
function suggestEveryTag(node: unknown): void {
  if (!node || typeof node !== "object") return;
  const entry = node as Json;
  if (entry.type === "core-plugin:tag_set") entry.config = { ...entry.config, sources: tagSources };
  for (const value of Object.values(entry)) suggestEveryTag(value);
}
suggestEveryTag(ui.views);
suggestEveryTag(ui.panels);
suggestEveryTag(ui.propertyForms);

writeFileSync(uiPath, JSON.stringify(ui, null, 2) + "\n");
console.log(`gen:tables ${plugin} -> ${uiPath}\n${report.join("\n") || "(no root schema)"}`);
