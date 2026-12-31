/**
 * ai-assistant — build and modify MCL instances in natural language.
 *
 * Generic over every schema registered with core-plugin. The conversation,
 * LLM connection and approval UI come from the framework's `ai` plugin; this
 * plugin only contributes read tools (describe the model and the active
 * document) and one assistant panel. Every change goes through model actions
 * (business actions or core-plugin's synthesized CRUD actions): the assistant
 * never writes MCL. `describe_model` gives the guidelines of the modules of the
 * document, then those a business plugin adds per document type through
 * `addGuidelines`, about the application. The methods of the modules (skills) come from
 * core-plugin's catalogue, offered with `useSkills`.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { buildSystemPrompt, currentContext, describeByScope, describeModel, nameScopesOf, readNotes, searchModel, namedReferences } from "ai-assistant-core";
import "../../core-plugin/src/api";
import type { AiApi, AiAssistantApi, ContextProvider } from "./ai";

const TOOLS = ["current_context", "describe_model", "describe_dataset", "search_model", "read_notes"];
const stringsOf = (value: unknown) => (Array.isArray(value) && value.length ? value.map(String) : undefined);

const plugin: PluginDefinition = {
  id: "ai-assistant",
  name: "AI model assistant",
  version: "0.1.7",
  description: "Natural-language creation and editing of MCL instances, on top of AI Support.",
  dependsOn: ["ai", "core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    const docs = ctx.useApi("documents");
    if (!core || !docs) throw new Error("ai-assistant needs core-plugin and documents");
    await ctx.ui.load("ui.json");

    const guidelines = new Map<string, Set<string>>();
    const providers = new Map<string, ContextProvider>();
    const api: AiAssistantApi = {
      addContext(docTypeId, provider) {
        providers.set(docTypeId, provider);
        return () => { if (providers.get(docTypeId) === provider) providers.delete(docTypeId); };
      },
      addGuidelines(docTypeId, lines) {
        const set = guidelines.get(docTypeId) ?? new Set<string>();
        lines.forEach((l) => set.add(l));
        guidelines.set(docTypeId, set);
        return () => lines.forEach((l) => set.delete(l));
      },
    };
    ctx.provideApi(api);
    // The provider of a business plugin, sent by an event so that it never depends on this plugin.
    ctx.registerHandler<{ docTypeId: string; provider: ContextProvider }>("ai-assistant/context.add", ({ payload }) => {
      if (payload?.docTypeId && payload.provider) api.addContext(payload.docTypeId, payload.provider);
    });
    ctx.registerHandler<{ docTypeId: string; guidelines: string[] }>("ai-assistant/guidelines.add", ({ payload }) => {
      if (payload?.docTypeId && Array.isArray(payload.guidelines)) api.addGuidelines(payload.docTypeId, payload.guidelines);
    });

    const activeDoc = () => {
      const model = docs.model.get();
      const id = model.activeDocId;
      const meta = model.documents.find((d) => d.id === id);
      if (!id || !meta || !core.isOpen(id)) return null;
      return { id, typeId: meta.typeId, locator: core.locatorOf(id) };
    };
    const noDoc = { error: "No MCL document is active: open or create one first." };

    const ai = ctx.useApi<AiApi>("ai");
    if (!ai) return;

    const disposeTools = ai.registerTools("ai-assistant", [
      {
        name: "current_context",
        description: "Call first in each turn. The page the user is looking at (its scope, its owner, its lanes, a summary of its actors, the held items of its owner and the selection, by name), the notes of the document, the outline of the tree of scopes and the shared vocabulary. The scope of the page is the default for what you read and create, never a limit.",
        kind: "read",
        parameters: { type: "object", properties: {} },
        execute: async () => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          return currentContext(core.mcl, doc.locator, providers.get(doc.typeId));
        },
      },
      {
        name: "describe_model",
        description: "Schemas (properties, types, constraints), enum types and domain guidelines of the active document.",
        kind: "read",
        parameters: { type: "object", properties: {} },
        execute: async () => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const model = describeModel(await core.installedManifests() as never);
          return { ...model, guidelines: [...await core.guidelines(doc.id), ...(guidelines.get(doc.typeId) ?? [])] };
        },
      },
      {
        name: "describe_dataset",
        description: "Instances of the active document, at most 50 per schema. An instance that has a name shows its `reference` (the name as short as it stays unambiguous; qualified with `/` when names are shared) instead of an id, and relations to it use that reference; the others show their id. `document_notes` gives in full and in order the notes about the whole document: its context. Without `scope`, the whole model, or what the actor or route of the current graph holds (a route with its stops and its flows); with `scope`, the actors of that scope with their held items, transformations and flows.",
        kind: "read",
        parameters: {
          type: "object",
          properties: {
            schemas: { type: "array", items: { type: "string" }, description: "Only these schemas; omit for all" },
            scope: { type: "string", description: "The scope to describe, by name; omit for the context of the current graph" },
          },
        },
        execute: async ({ schemas, scope }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const model = describeModel(await core.installedManifests() as never);
          const names = Array.isArray(schemas) && schemas.length ? schemas.map(String) : model.schemas.map((s) => s.name);
          return describeByScope(core.mcl, doc.locator, names, nameScopesOf(await core.installedManifests() as never), providers.get(doc.typeId), typeof scope === "string" ? scope : undefined);
        },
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
            offset: { type: "integer", description: "Hits to skip" },
          },
          required: ["pattern"],
        },
        execute: async ({ pattern, schemas, of, offset }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          return searchModel(core.mcl, doc.locator, { pattern: String(pattern ?? ""), schemas: stringsOf(schemas), of: stringsOf(of), offset: Number(offset) || 0 }, nameScopesOf(await core.installedManifests() as never));
        },
      },
      {
        name: "read_notes",
        description: "The notes of elements, in full: those of the elements named in `of` and of what they hold, or all of them without `of`. A batch at a time: while `remaining` is not 0, call again with `next_offset` before concluding.",
        kind: "read",
        parameters: {
          type: "object",
          properties: {
            of: { type: "array", items: { type: "string" }, description: "Elements by reference or id; omit for every note" },
            offset: { type: "integer", description: "next_offset of the previous call" },
          },
        },
        execute: async ({ of, offset }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          return readNotes(core.mcl, doc.locator, { of: stringsOf(of), offset: Number(offset) || 0 }, nameScopesOf(await core.installedManifests() as never));
        },
      },
    ]);

    // core-plugin builds the catalogue and refreshes it when modules are installed; it does not depend on `ai`.
    const disposeSkills = core.offerSkills(ai);
    // The user documentation of the installed modules, the framework and the plugins, read with `read_docs`.
    const disposeDocs = core.offerDocs(ai);
    // AI traces record the open documents, and a replay puts them back.
    const disposeState = core.offerState(ai);

    // The approval cards name an object by its reference (its name, qualified when two share it), never by its id.
    const disposeLabels = ai.registerLabeler("ai-assistant", async (schema, id) => {
      const docId = docs.model.get().activeDocId;
      if (typeof docId !== "string" || !core.isOpen(docId)) return undefined;
      const locator = core.locatorOf(docId);
      const scopes = nameScopesOf(await core.installedManifests() as never);
      const own = (await namedReferences(core.mcl, locator, scopes)).get(id);
      if (own) return own.reference;
      const result = await core.mcl.runCommand(locator, { kind: "query", schema });
      for (const instance of result.after as Record<string, unknown>[]) {
        if (!Object.values(instance).includes(id)) continue;
        const name = instance.name;
        if (typeof name === "string") return name;
        if (name && typeof name === "object") {
          const first = Object.values(name as Record<string, unknown>)[0];
          return typeof first === "string" ? first : undefined;
        }
      }
      return undefined;
    });

    const assistant = ai.createAssistant(ctx, {
      assistantId: "model",
      title: ctx.i18n.key("panel.title"),
      icon: "sparkles",
      surface: "leftSidebar",
      order: 50,
      systemPrompt: buildSystemPrompt(),
      toolNames: TOOLS,
      // Semantic model actions registered by business plugins (e.g. scflow/create_actor).
      useActions: true,
      // The skills of the installed modules (scflow/image_to_model…), each offered only when every action it uses is.
      useSkills: true,
      // Answers from the `user` topics only: the developer audiences are for the extension builder.
      useDocs: true,
      instructions: true,
      scripts: true,
      // Conversations about a live document must not survive a reload.
      persist: false,
      // Without a document, no message reaches the model.
      available: () => (activeDoc() ? { ok: true } : { ok: false, reason: ctx.i18n.t("panel.noDocument") }),
      subscribeAvailability: (listener) => docs.model.subscribe(listener),
    });

    ctx.on<{ id?: string }>("plugins/deactivated", (event) => {
      if (event.payload?.id !== "ai-assistant") return;
      disposeTools();
      disposeSkills();
      disposeDocs();
      disposeState();
      disposeLabels();
      assistant.dispose();
    });
  },
};

export default plugin;
