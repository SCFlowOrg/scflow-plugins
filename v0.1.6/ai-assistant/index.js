// ../../../packages/names-core/index.ts
function nameScopesOf(modules) {
  return Object.fromEntries(modules.flatMap(({ manifest }) => (manifest.schemas ?? []).filter((s) => Array.isArray(s.name_scope)).map((s) => [`${String(manifest.namespace)}.${String(s.name)}`, s.name_scope.map(String)])));
}
function relationValue(row, relation, byId) {
  let current = row;
  const steps = relation.split(".");
  for (const [i, step] of steps.entries()) {
    const value = current?.[step];
    if (i === steps.length - 1)
      return value;
    const id = value && typeof value === "object" ? value.id : value;
    current = typeof id === "string" ? byId?.get(id) : undefined;
  }
  return;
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
  const rowById = new Map([...byId].map(([id, entry]) => [id, entry.row]));
  const chainOf = (id, seen = new Set) => {
    const entry = byId.get(id);
    if (!entry || seen.has(id))
      return [];
    seen.add(id);
    const parent = (scopes[entry.schema] ?? []).map((relation) => relationValue(entry.row, relation, rowById)).find((v) => typeof v === "string" && v);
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

// ../../../packages/ai-assistant-core/notes.ts
var NOTE_SCHEMA = "scflow.note";
var READ_BUDGET = 8000;
var SEARCH_LIMIT = 30;
async function ownedNotes(mcl, locator, within) {
  const { hits } = await mcl.searchText(locator, {
    pattern: ".",
    schemas: [NOTE_SCHEMA],
    ...within ? { within } : {},
    limit: Number.MAX_SAFE_INTEGER
  });
  const owners = new Map;
  for (const hit of hits)
    if (hit.owner)
      owners.set(String(hit.id), { schema: hit.owner.schema, id: String(hit.owner.id) });
  if (owners.size === 0)
    return [];
  const rows = (await mcl.runCommand(locator, { kind: "query", schema: NOTE_SCHEMA })).after;
  return rows.flatMap((row) => {
    const owner = owners.get(String(row.id));
    return owner ? [{ owner, content: row.content }] : [];
  });
}
var lengthOf = (content) => Object.values(content ?? {}).reduce((sum, text) => sum + text.length, 0);
async function summariseNotes(mcl, locator, scopes = {}) {
  const references = await namedReferences(mcl, locator, scopes);
  const summaries = new Map;
  for (const { owner, content } of await ownedNotes(mcl, locator)) {
    const summary = summaries.get(owner.id) ?? { element: references.get(owner.id)?.reference ?? owner.id, kind: owner.schema, count: 0, characters: 0 };
    summary.count++;
    summary.characters += lengthOf(content);
    summaries.set(owner.id, summary);
  }
  return [...summaries.values()];
}
async function idsOf(mcl, locator, names, scopes) {
  const references = [...await namedReferences(mcl, locator, scopes)];
  const ids = [];
  for (const name of names) {
    const found = references.filter(([id, r]) => id === name || r.reference === name || r.full === name);
    if (found.length > 1)
      return { error: `"${name}" names several elements: give one of ${found.map(([, r]) => r.full).join(", ")}` };
    ids.push(found[0]?.[0] ?? name);
  }
  return ids;
}
async function searchModel(mcl, locator, request, scopes = {}) {
  const within = request.of?.length ? await idsOf(mcl, locator, request.of, scopes) : undefined;
  if (within && !Array.isArray(within))
    return within;
  let result;
  try {
    result = await mcl.searchText(locator, {
      pattern: request.pattern,
      ...request.schemas?.length ? { schemas: request.schemas } : {},
      ...within ? { within } : {},
      limit: SEARCH_LIMIT,
      offset: request.offset ?? 0
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  const references = await namedReferences(mcl, locator, scopes);
  return {
    hits: result.hits.map((hit) => {
      const element = hit.schema === NOTE_SCHEMA && hit.owner ? hit.owner : hit;
      return {
        element: references.get(String(element.id))?.reference ?? String(element.id),
        kind: element.schema,
        in: hit.schema,
        property: hit.property,
        ...hit.language ? { language: hit.language } : {},
        excerpt: hit.excerpt
      };
    }),
    total: result.total,
    remaining: result.remaining
  };
}
async function readNotes(mcl, locator, request, scopes = {}) {
  const within = request.of?.length ? await idsOf(mcl, locator, request.of, scopes) : undefined;
  if (within && !Array.isArray(within))
    return within;
  const references = await namedReferences(mcl, locator, scopes);
  const all = await ownedNotes(mcl, locator, within);
  const offset = request.offset ?? 0;
  const notes = [];
  let characters = 0;
  for (const { owner, content } of all.slice(offset)) {
    characters += lengthOf(content);
    if (notes.length > 0 && characters > READ_BUDGET)
      break;
    notes.push({ element: references.get(owner.id)?.reference ?? owner.id, kind: owner.schema, content });
  }
  const remaining = Math.max(0, all.length - offset - notes.length);
  return { notes, total: all.length, remaining, ...remaining ? { next_offset: offset + notes.length } : {} };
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
async function describeDataset(mcl, locator, schemaNames, limit = 50, scopes = {}, select = (_schema, rows) => rows) {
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
    if (schema === NOTE_SCHEMA && rows.length > 0) {
      description.element_notes = await summariseNotes(mcl, locator, scopes);
      continue;
    }
    if (schema !== DOCUMENT_NOTE_SCHEMA)
      rows = select(schema, rows);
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
async function currentContext(mcl, locator, provider) {
  const provided = provider ? await provider.current(locator) : {};
  const notes = (await describeDataset(mcl, locator, [DOCUMENT_NOTE_SCHEMA], 50)).document_notes;
  return { ...provided, document_notes: notes ?? [] };
}
async function describeByScope(mcl, locator, schemaNames, scopes, provider, scope) {
  if (!provider?.readScope) {
    return scope ? { error: "This document has no scopes to read by." } : describeDataset(mcl, locator, schemaNames, 50, scopes);
  }
  let reading;
  try {
    reading = await provider.readScope(locator, scope || undefined);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  const data = await describeDataset(mcl, locator, schemaNames, 50, scopes, reading.select);
  return { ...reading.scope ? { scope: reading.scope } : {}, ...data };
}
function buildSystemPrompt(guidelines = []) {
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
    ...guidelines.map((g) => `Domain guideline: ${g}`)
  ].join(`
`);
}

// index.tsx
var TOOLS = ["current_context", "describe_model", "describe_dataset", "search_model", "read_notes"];
var stringsOf = (value) => Array.isArray(value) && value.length ? value.map(String) : undefined;
var plugin = {
  id: "ai-assistant",
  name: "AI model assistant",
  version: "0.1.6",
  description: "Natural-language creation and editing of MCL instances, on top of AI Support.",
  dependsOn: ["ai", "core-plugin", "documents"],
  async setup(ctx) {
    const core = ctx.useApi("core-plugin");
    const docs = ctx.useApi("documents");
    if (!core || !docs)
      throw new Error("ai-assistant needs core-plugin and documents");
    await ctx.ui.load("ui.json");
    const guidelines = new Map;
    const providers = new Map;
    const api = {
      addContext(docTypeId, provider) {
        providers.set(docTypeId, provider);
        return () => {
          if (providers.get(docTypeId) === provider)
            providers.delete(docTypeId);
        };
      },
      addGuidelines(docTypeId, lines) {
        const set = guidelines.get(docTypeId) ?? new Set;
        lines.forEach((l) => set.add(l));
        guidelines.set(docTypeId, set);
        return () => lines.forEach((l) => set.delete(l));
      }
    };
    ctx.provideApi(api);
    ctx.registerHandler("ai-assistant/context.add", ({ payload }) => {
      if (payload?.docTypeId && payload.provider)
        api.addContext(payload.docTypeId, payload.provider);
    });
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
        name: "current_context",
        description: "Call first in each turn. The page the user is looking at (its scope, its owner, its lanes, a summary of its actors, the held items of its owner and the selection, by name), the notes of the document, the outline of the tree of scopes and the shared vocabulary. The scope of the page is the default for what you read and create, never a limit.",
        kind: "read",
        parameters: { type: "object", properties: {} },
        execute: async () => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          return currentContext(core.mcl, doc.locator, providers.get(doc.typeId));
        }
      },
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
          return { ...model, guidelines: [...await core.guidelines(doc.id), ...guidelines.get(doc.typeId) ?? []] };
        }
      },
      {
        name: "describe_dataset",
        description: "Instances of the active document, at most 50 per schema. An instance that has a name shows its `reference` (the name as short as it stays unambiguous; qualified with `/` when names are shared) instead of an id, and relations to it use that reference; the others show their id. `document_notes` gives in full and in order the notes about the whole document: its context. Without `scope`, the whole model, or what the actor or route of the current graph holds (a route with its stops and its flows); with `scope`, the actors of that scope with their held items, transformations and flows.",
        kind: "read",
        parameters: {
          type: "object",
          properties: {
            schemas: { type: "array", items: { type: "string" }, description: "Only these schemas; omit for all" },
            scope: { type: "string", description: "The scope to describe, by name; omit for the context of the current graph" }
          }
        },
        execute: async ({ schemas, scope }) => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          const model = describeModel(await core.installedManifests());
          const names = Array.isArray(schemas) && schemas.length ? schemas.map(String) : model.schemas.map((s) => s.name);
          return describeByScope(core.mcl, doc.locator, names, nameScopesOf(await core.installedManifests()), providers.get(doc.typeId), typeof scope === "string" ? scope : undefined);
        }
      },
      {
        name: "search_model",
        description: "Finds a regular expression in every text of the active document: notes, names, descriptions, tags. Case and accents are ignored. Each hit gives the element it belongs to (its reference, or its id when it has no name), its kind, where the text is and an excerpt. 30 hits at a time.",
        kind: "read",
        parameters: {
          type: "object",
          properties: {
            pattern: { type: "string", description: "A regular expression, such as `delay|lead time`" },
            schemas: { type: "array", items: { type: "string" }, description: "Only these schemas, such as scflow.note; omit for all" },
            of: { type: "array", items: { type: "string" }, description: "Only these elements and what they hold, by reference or id" },
            offset: { type: "integer", description: "Hits to skip" }
          },
          required: ["pattern"]
        },
        execute: async ({ pattern, schemas, of, offset }) => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          return searchModel(core.mcl, doc.locator, { pattern: String(pattern ?? ""), schemas: stringsOf(schemas), of: stringsOf(of), offset: Number(offset) || 0 }, nameScopesOf(await core.installedManifests()));
        }
      },
      {
        name: "read_notes",
        description: "The notes of elements, in full: those of the elements named in `of` and of what they hold, or all of them without `of`. A batch at a time: while `remaining` is not 0, call again with `next_offset` before concluding.",
        kind: "read",
        parameters: {
          type: "object",
          properties: {
            of: { type: "array", items: { type: "string" }, description: "Elements by reference or id; omit for every note" },
            offset: { type: "integer", description: "next_offset of the previous call" }
          }
        },
        execute: async ({ of, offset }) => {
          const doc = activeDoc();
          if (!doc)
            return noDoc;
          return readNotes(core.mcl, doc.locator, { of: stringsOf(of), offset: Number(offset) || 0 }, nameScopesOf(await core.installedManifests()));
        }
      }
    ]);
    const disposeSkills = core.offerSkills(ai);
    const disposeDocs = core.offerDocs(ai);
    const disposeState = core.offerState(ai);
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
      persist: false,
      available: () => activeDoc() ? { ok: true } : { ok: false, reason: ctx.i18n.t("panel.noDocument") },
      subscribeAvailability: (listener) => docs.model.subscribe(listener)
    });
    ctx.on("plugins/deactivated", (event) => {
      if (event.payload?.id !== "ai-assistant")
        return;
      disposeTools();
      disposeSkills();
      disposeDocs();
      disposeState();
      disposeLabels();
      assistant.dispose();
    });
  }
};
var src_default = plugin;
export {
  src_default as default
};
