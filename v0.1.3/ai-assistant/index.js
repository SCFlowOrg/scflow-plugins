// ../../../packages/names-core/index.ts
function nameScopesOf(modules) {
  return Object.fromEntries(modules.flatMap(({ manifest }) => (manifest.schemas ?? []).filter((s) => Array.isArray(s.name_scope)).map((s) => [`${String(manifest.namespace)}.${String(s.name)}`, s.name_scope.map(String)])));
}
var DEFAULT_LANGUAGES = ["en"];
var textOf = (name, languages) => {
  if (typeof name === "string")
    return name;
  if (name && typeof name === "object") {
    const map = name;
    const text = [...languages.map((l) => map[l]), ...Object.values(map)].find((v) => typeof v === "string" && v);
    return typeof text === "string" ? text : "";
  }
  return "";
};
function referencesOf(rowsBySchema, scopes, languages = DEFAULT_LANGUAGES) {
  const byId = new Map;
  for (const [schema, rows] of Object.entries(rowsBySchema))
    for (const row of rows)
      byId.set(String(row.id), { schema, row });
  const chainOf = (id, seen = new Set) => {
    const entry = byId.get(id);
    if (!entry || seen.has(id))
      return [];
    seen.add(id);
    const parent = (scopes[entry.schema] ?? []).map((relation) => entry.row[relation]).find((v) => typeof v === "string" && v);
    return [...parent ? chainOf(parent, seen) : [], textOf(entry.row.name, languages)];
  };
  const out = new Map;
  for (const [schema, rows] of Object.entries(rowsBySchema)) {
    if (!scopes[schema])
      continue;
    const chains = rows.map((row) => ({ id: String(row.id), chain: chainOf(String(row.id)) }));
    const endings = new Map;
    for (const { chain } of chains) {
      for (let n = 1;n <= chain.length; n++) {
        const key = chain.slice(-n).join(" / ");
        endings.set(key, (endings.get(key) ?? 0) + 1);
      }
    }
    for (const { id, chain } of chains) {
      let n = 1;
      while (n < chain.length && endings.get(chain.slice(-n).join(" / ")) !== 1)
        n++;
      out.set(id, { reference: chain.slice(-n).join(" / "), full: chain.join(" / ") });
    }
  }
  return out;
}
async function namedReferences(mcl, locator, scopes, languages = DEFAULT_LANGUAGES) {
  const rows = {};
  for (const schema of Object.keys(scopes)) {
    try {
      rows[schema] = (await mcl.runCommand(locator, { kind: "query", schema })).after;
    } catch {
      rows[schema] = [];
    }
  }
  return referencesOf(rows, scopes, languages);
}

// ../../../packages/ai-assistant-core/index.ts
var META = new Set(["schema", "scalar_type", "dataset", "extension"]);
var KEEP_CONSTRAINTS = [
  "mandatory",
  "constant",
  "is_array",
  "is_set",
  "owner",
  "inverse_name",
  "inverse_is_array",
  "min_length",
  "max_length",
  "minimum",
  "maximum",
  "enum",
  "pattern",
  "extension",
  "singleton"
];
function compactConstraints(raw) {
  if (!raw || typeof raw !== "object")
    return;
  const out = {};
  for (const key of KEEP_CONSTRAINTS) {
    const value = raw[key];
    if (value !== undefined && value !== null && value !== false)
      out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}
function describeModel(modules) {
  const qualified = ({ namespace }, name) => `${String(namespace)}.${String(name)}`;
  return {
    schemas: modules.flatMap(({ manifest }) => (manifest.schemas ?? []).filter((s) => !s.facet_of).map((s) => {
      const properties = (s.properties ?? []).map((p) => {
        const info = { name: String(p.name), type: String(p.type) };
        const c = compactConstraints(p);
        if (c)
          info.constraints = c;
        if (p.default_value !== null && p.default_value !== undefined)
          info.default = p.default_value;
        return info;
      });
      const info = { name: qualified(manifest, s.name), properties };
      if (typeof s.description === "string" && s.description)
        info.description = s.description;
      if (typeof s.extends === "string" && s.extends)
        info.extends = s.extends;
      if (s.singleton === true)
        info.singleton = true;
      if (Array.isArray(s.name_scope))
        info.name_scope = s.name_scope.map(String);
      return info;
    })),
    scalar_types: modules.flatMap(({ manifest }) => (manifest.scalar_types ?? []).filter((t) => Array.isArray(t.enum)).map((t) => ({
      name: qualified(manifest, t.name),
      extends: typeof t.extends === "string" ? t.extends : undefined,
      enum: t.enum
    })))
  };
}
var DOCUMENT_NOTE_SCHEMA = "scflow.document_note";
function compactValue(value) {
  if (typeof value === "string" && value.length > 200)
    return `${value.slice(0, 200)}…`;
  if (Array.isArray(value))
    return value.length === 0 ? undefined : value.map(compactValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const c = compactValue(v);
      if (c !== undefined && c !== null && c !== "")
        out[k] = c;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}
async function describeDataset(mcl, locator, schemaNames, limit = 50, scopes = {}) {
  const references = await namedReferences(mcl, locator, scopes);
  const swap = (v) => typeof v === "string" ? references.get(v)?.reference ?? v : v;
  const show = (row) => {
    const { id, ...rest } = compactValue(row) ?? {};
    const own = references.get(String(row.id));
    const out = own ? { reference: own.reference, ...own.full !== own.reference ? { qualified_name: own.full } : {} } : { id };
    for (const [key, value] of Object.entries(rest))
      out[key] = Array.isArray(value) ? value.map(swap) : swap(value);
    return out;
  };
  const instances = {};
  const truncated = {};
  const description = { instances, truncated };
  for (const schema of schemaNames) {
    let rows;
    try {
      rows = (await mcl.runCommand(locator, { kind: "query", schema })).after;
    } catch {
      continue;
    }
    if (rows.length === 0)
      continue;
    if (schema === DOCUMENT_NOTE_SCHEMA) {
      description.document_notes = [...rows].sort((a, b) => Number(a.position) - Number(b.position)).map(({ id, title, content, position }) => ({ id, position, title, content }));
      continue;
    }
    instances[schema] = rows.slice(0, limit).map(show);
    if (rows.length > limit)
      truncated[schema] = rows.length;
  }
  return description;
}
function buildSystemPrompt(guidelines = []) {
  return [
    "You help the user build and modify a model in natural language.",
    "Always start by calling describe_model, then describe_dataset, before proposing changes.",
    "The document_notes that describe_dataset returns are the context of the document, such as its purpose and its assumptions: read them before answering, and follow them.",
    "Every change is made with action tools; there is no other way to write. Business actions (such as scflow-create_actor) fill defaults and keep the model consistent: prefer them. Generic actions named <plugin>-create_<schema>, <plugin>-update_<schema> and <plugin>-delete_<schema> cover the other schemas.",
    "Each action call is one approved, undoable step. Whenever a request needs more than one change, call actions_batch once with all of them, never several action tools in the same answer: the user approves one card and the whole change is one undo step.",
    "Write the steps of actions_batch as its description says: the action ids of its enum, and its syntax for using the result of an earlier step.",
    "A reference such as `${name}` or `${name.path}` is only for the result of a step; name anything that existed before the request by its name.",
    "When a tool returns an error, read it, fix the arguments and retry; quote the error to the user if you cannot fix it.",
    "localized_string / localized_markdown values are maps keyed by language, e.g. { en: 'Plant', fr: 'Usine' }.",
    "Designate an entity by its name, as short as it stays unambiguous (`Line 1`), or with its scopes and `/` when two share it (`Lyon / Line 1`): the `reference` that describe_dataset and the actions return. Names are unique among siblings (describe_model gives each schema's name_scope), and a name cannot contain `/`. When a name is ambiguous the error lists the candidates: pick one. Never show an id to the user, and never invent one: only the entities without a name (a flow, a conversion, a held item, a stop of a route, a note) are given by the id that describe_dataset or an earlier action returned.",
    "If no action can make the requested change, say so instead of approximating it.",
    "If the request is ambiguous, ask a question instead of acting.",
    "Project specific instructions, when given, take priority over these generic rules and the domain guidelines if they conflict.",
    ...guidelines.map((g) => `Domain guideline: ${g}`)
  ].join(`
`);
}

// index.tsx
var TOOLS = ["describe_model", "describe_dataset"];
var plugin = {
  id: "ai-assistant",
  name: "AI model assistant",
  version: "0.1.3",
  description: "Natural-language creation and editing of MCL instances, on top of AI Support.",
  dependsOn: ["ai", "core-plugin", "documents"],
  async setup(ctx) {
    const core = ctx.useApi("core-plugin");
    const docs = ctx.useApi("documents");
    if (!core || !docs)
      throw new Error("ai-assistant needs core-plugin and documents");
    await ctx.ui.load("ui.json");
    const guidelines = new Map;
    const api = {
      addGuidelines(docTypeId, lines) {
        const set = guidelines.get(docTypeId) ?? new Set;
        lines.forEach((l) => set.add(l));
        guidelines.set(docTypeId, set);
        return () => lines.forEach((l) => set.delete(l));
      }
    };
    ctx.provideApi(api);
    ctx.registerHandler("ai-assistant/guidelines.add", ({ payload }) => {
      if (payload?.docTypeId && Array.isArray(payload.guidelines))
        api.addGuidelines(payload.docTypeId, payload.guidelines);
    });
    const activeDoc = () => {
      const model = docs.model.get();
      const id = model.activeDocId;
      const meta = model.documents.find((d) => d.id === id);
      if (!id || !meta || !core.isOpen(id))
        return null;
      return { id, typeId: meta.typeId, locator: core.locatorOf(id) };
    };
    const noDoc = { error: "No MCL document is active: open or create one first." };
    const ai = ctx.useApi("ai");
    if (!ai)
      return;
    const disposeTools = ai.registerTools("ai-assistant", [
      {
        name: "describe_model",
        description: "Schemas (properties, types, constraints), enum types and domain guidelines of the active document.",
        kind: "read",
        parameters: { type: "object", properties: {} },
        execute: async () => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          const model = describeModel(await core.installedManifests());
          return { ...model, guidelines: doc ? [...guidelines.get(doc.typeId) ?? []] : [] };
        }
      },
      {
        name: "describe_dataset",
        description: "Instances of the active document, at most 50 per schema. An instance that has a name shows its `reference` (the name as short as it stays unambiguous; `qualified_name` when scopes are needed) instead of an id, and relations to it use that reference; the others show their id. `document_notes` gives in full and in order the notes about the whole document: its context.",
        kind: "read",
        parameters: {
          type: "object",
          properties: { schemas: { type: "array", items: { type: "string" }, description: "Only these schemas; omit for all" } }
        },
        execute: async ({ schemas }) => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          const model = describeModel(await core.installedManifests());
          const names = Array.isArray(schemas) && schemas.length ? schemas.map(String) : model.schemas.map((s) => s.name);
          return describeDataset(core.mcl, doc.locator, names, 50, nameScopesOf(await core.installedManifests()));
        }
      }
    ]);
    const disposeSkills = core.offerSkills(ai);
    const disposeDocs = core.offerDocs(ai);
    const disposeLabels = ai.registerLabeler("ai-assistant", async (schema, id) => {
      const docId = docs.model.get().activeDocId;
      if (typeof docId !== "string" || !core.isOpen(docId))
        return;
      const locator = core.locatorOf(docId);
      const scopes = nameScopesOf(await core.installedManifests());
      const own = (await namedReferences(core.mcl, locator, scopes)).get(id);
      if (own)
        return own.reference;
      const result = await core.mcl.runCommand(locator, { kind: "query", schema });
      for (const instance of result.after) {
        if (!Object.values(instance).includes(id))
          continue;
        const name = instance.name;
        if (typeof name === "string")
          return name;
        if (name && typeof name === "object") {
          const first = Object.values(name)[0];
          return typeof first === "string" ? first : undefined;
        }
      }
      return;
    });
    const assistant = ai.createAssistant(ctx, {
      assistantId: "model",
      title: ctx.i18n.key("panel.title"),
      icon: "sparkles",
      surface: "leftSidebar",
      order: 50,
      systemPrompt: buildSystemPrompt(),
      toolNames: TOOLS,
      useActions: true,
      useSkills: true,
      useDocs: true,
      instructions: true,
      scripts: true,
      persist: false
    });
    ctx.on("plugins/deactivated", (event) => {
      if (event.payload?.id !== "ai-assistant")
        return;
      disposeTools();
      disposeSkills();
      disposeDocs();
      disposeLabels();
      assistant.dispose();
    });
  }
};
var src_default = plugin;
export {
  src_default as default
};
