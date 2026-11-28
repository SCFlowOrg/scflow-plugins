/**
 * ai-assistant — build and modify MCL instances in natural language.
 *
 * Generic over every schema registered with core-plugin. The conversation,
 * LLM connection and approval UI come from the framework's `ai` plugin; this
 * plugin only contributes read tools (describe the model and the active
 * document) and one assistant panel. Every change goes through model actions
 * (business actions or core-plugin's synthesized CRUD actions): the assistant
 * never writes MCL. Business plugins add domain guidelines per document type
 * through `addGuidelines`. The methods of the modules (skills) come from
 * core-plugin's catalogue, offered with `useSkills`.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { buildSystemPrompt, describeDataset, describeModel, nameScopesOf, namedReferences } from "ai-assistant-core";
import { describeGraph } from "scflow-graph-core";
import "../../core-plugin/src/api";
import type { AiApi, AiAssistantApi } from "./ai";

const TOOLS = ["describe_model", "describe_dataset", "describe_graph"];

const plugin: PluginDefinition = {
  id: "ai-assistant",
  name: "AI model assistant",
  version: "0.1.0",
  description: "Natural-language creation and editing of MCL instances, on top of AI Support.",
  dependsOn: ["ai", "core-plugin", "documents"],

  async setup(ctx: PluginContext) {
    const core = ctx.useApi("core-plugin");
    const docs = ctx.useApi("documents");
    if (!core || !docs) throw new Error("ai-assistant needs core-plugin and documents");
    await ctx.ui.load("ui.json");

    const guidelines = new Map<string, Set<string>>();
    const api: AiAssistantApi = {
      addGuidelines(docTypeId, lines) {
        const set = guidelines.get(docTypeId) ?? new Set<string>();
        lines.forEach((l) => set.add(l));
        guidelines.set(docTypeId, set);
        return () => lines.forEach((l) => set.delete(l));
      },
    };
    ctx.provideApi(api);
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
        name: "describe_model",
        description: "Schemas (properties, types, constraints), enum types and domain guidelines of the active document.",
        kind: "read",
        parameters: { type: "object", properties: {} },
        execute: async () => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const model = describeModel(await core.installedManifests() as never);
          return { ...model, guidelines: doc ? [...(guidelines.get(doc.typeId) ?? [])] : [] };
        },
      },
      {
        name: "describe_dataset",
        description: "Instances of the active document, at most 50 per schema. An instance that has a name shows its `reference` (the name as short as it stays unambiguous; `qualified_name` when scopes are needed) instead of an id, and relations to it use that reference; the others show their id.",
        kind: "read",
        parameters: {
          type: "object",
          properties: { schemas: { type: "array", items: { type: "string" }, description: "Only these schemas; omit for all" } },
        },
        execute: async ({ schemas }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const model = describeModel(await core.installedManifests() as never);
          const names = Array.isArray(schemas) && schemas.length ? schemas.map(String) : model.schemas.map((s) => s.name);
          return describeDataset(core.mcl, doc.locator, names, 50, nameScopesOf(await core.installedManifests() as never));
        },
      },
      {
        name: "describe_graph",
        description: "What a graph of the active document shows, as the user sees it: its reading settings, its lanes, and its visible nodes and edges, each with its label and the business key graph actions take; a node has its position and, outside a container, its cell (column along the reading direction, row across it). Without `graph`, the graph of the active view.",
        kind: "read",
        parameters: { type: "object", properties: { graph: { type: "string", description: "Id or name of the graph" } } },
        execute: async ({ graph }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          let graphs: Record<string, unknown>[];
          try {
            graphs = (await core.mcl.runCommand(doc.locator, { kind: "query", schema: "graph.flow_graph" })).after as Record<string, unknown>[];
          } catch (error) {
            if ((error as { code?: string }).code !== "unknown_schema") throw error;
            graphs = [];
          }
          const viewKey = docs.model.get().activeViewKey?.[doc.id];
          const named = (row: Record<string, unknown>) => row.id === graph || Object.values((row.name ?? {}) as object).includes(graph);
          const found = typeof graph === "string" && graph ? graphs.find(named) : graphs.find((row) => row.view_key === viewKey) ?? graphs[0];
          if (!found) return { error: graphs.length ? `There is no graph "${String(graph)}".` : "The document has no graph yet." };
          return describeGraph(core.mcl, doc.locator, String(found.id), ctx.i18n.locale, nameScopesOf(await core.installedManifests() as never));
        },
      },
    ]);

    // core-plugin builds the catalogue and refreshes it when modules are installed; it does not depend on `ai`.
    const disposeSkills = core.offerSkills(ai);
    // The user documentation of the installed modules, the framework and the plugins, read with `read_docs`.
    const disposeDocs = core.offerDocs(ai);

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
    });

    ctx.on<{ id?: string }>("plugins/deactivated", (event) => {
      if (event.payload?.id !== "ai-assistant") return;
      disposeTools();
      disposeSkills();
      disposeDocs();
      disposeLabels();
      assistant.dispose();
    });
  },
};

export default plugin;
