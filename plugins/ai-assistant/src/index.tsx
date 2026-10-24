/**
 * ai-assistant — build and modify MCL instances in natural language.
 *
 * Generic over every schema registered with core-plugin. The conversation,
 * LLM connection and approval UI come from the framework's `ai` plugin; this
 * plugin only contributes tools (describe the model and the active document,
 * check a script, apply it after approval) and one assistant panel. Business
 * plugins add domain guidelines per document type through `addGuidelines`.
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import {
  buildSystemPrompt,
  checkScript,
  describeDataset,
  describeModel,
  normaliseStep,
  summariseScript,
  type ScriptStep,
} from "ai-assistant-core";
import "../../core-plugin/src/api";
import type { AiApi, AiAssistantApi } from "./ai";

/** Built-in dataset holding every registered schema (core-plugin area `app`). */
const BUILTIN = "js:app";

const TOOLS = ["describe_model", "describe_dataset", "check_script", "apply_script"];

const commandsParam = {
  type: "array",
  description: "MCL script commands: { kind, schema, input?, filters?, as? }",
  items: { type: "object" },
};

type ApplyPayload = { docId: string; commands: ScriptStep[]; done: (result: unknown) => void };

/**
 * Business follow-up of an applied script, run in the same undo step.
 * `before` runs ahead of the script, `after` receives its result.
 */
export interface ApplyHook<S = unknown> {
  docTypeId: string;
  before(locator: string, docId: string): Promise<S>;
  after(locator: string, docId: string, state: S): Promise<void>;
}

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
    const hooks = new Set<ApplyHook>();
    ctx.registerHandler<ApplyHook>("ai-assistant/hook.add", ({ payload }) => {
      if (payload?.docTypeId && typeof payload.before === "function" && typeof payload.after === "function") hooks.add(payload);
    });
    const typeOf = (docId: string) => docs.model.get().documents.find((d) => d.id === docId)?.typeId;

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

    // Apply inside a handler so the whole script is one undoable step.
    ctx.registerHandler<ApplyPayload>("ai-assistant/apply", async ({ payload }) => {
      try {
        const commands = payload.commands.map(normaliseStep);
        const locator = core.locatorOf(payload.docId);
        const mine = [...hooks].filter((h) => h.docTypeId === typeOf(payload.docId));
        const states = await Promise.all(mine.map((h) => h.before(locator, payload.docId)));
        await core.mcl.runScript(locator, { commands } as never);
        for (const [i, h] of mine.entries()) await h.after(locator, payload.docId, states[i]);
        payload.done({ ok: true, applied: summariseScript(commands, ctx.i18n.locale) });
      } catch (error) {
        // Full error in the browser console: chat cards may truncate it.
        console.error("[ai-assistant] apply_script failed", { commands: payload.commands, error });
        payload.done({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });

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
          const model = await describeModel(core.mcl, BUILTIN);
          return { ...model, guidelines: doc ? [...(guidelines.get(doc.typeId) ?? [])] : [] };
        },
      },
      {
        name: "describe_dataset",
        description: "Instances of the active document (ids and values), at most 50 per schema.",
        kind: "read",
        parameters: {
          type: "object",
          properties: { schemas: { type: "array", items: { type: "string" }, description: "Only these schemas; omit for all" } },
        },
        execute: async ({ schemas }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const names = Array.isArray(schemas) && schemas.length
            ? schemas.map(String)
            : (await describeModel(core.mcl, BUILTIN)).schemas.map((s) => s.name);
          return describeDataset(core.mcl, doc.locator, names);
        },
      },
      {
        name: "check_script",
        description: "Check a proposed MCL script against the schemas without running it. Returns the errors to fix.",
        kind: "read",
        parameters: { type: "object", properties: { commands: commandsParam }, required: ["commands"] },
        execute: async ({ commands }) => {
          const errors = checkScript(commands, await describeModel(core.mcl, BUILTIN));
          return errors.length ? { ok: false, errors } : { ok: true, summary: summariseScript(commands as ScriptStep[], ctx.i18n.locale) };
        },
      },
      {
        name: "apply_script",
        description: "Apply an MCL script to the active document, as one undoable step, after the user approves it.",
        kind: "action",
        parameters: {
          type: "object",
          properties: {
            summary: { type: "string", description: "One line per change, for the user" },
            commands: commandsParam,
          },
          required: ["summary", "commands"],
        },
        // Numbered, human-readable list on the approval card instead of raw JSON.
        formatSummary: (args) => {
          const commands = Array.isArray(args.commands) ? (args.commands as ScriptStep[]) : [];
          return summariseScript(commands, ctx.i18n.locale)
            .map((line, i) => `${i + 1}. ${line}`)
            .join("\n");
        },
        execute: async ({ commands }) => {
          const doc = activeDoc();
          if (!doc) return noDoc;
          const errors = checkScript(commands, await describeModel(core.mcl, BUILTIN));
          if (errors.length) return { ok: false, errors };
          return new Promise((done) =>
            ctx.emit("ai-assistant/apply", { docId: doc.id, commands: commands as ScriptStep[], done } satisfies ApplyPayload),
          );
        },
      },
    ]);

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
      instructions: true,
      scripts: true,
      // Conversations about a live document must not survive a reload.
      persist: false,
    });

    ctx.on<{ id?: string }>("plugins/deactivated", (event) => {
      if (event.payload?.id !== "ai-assistant") return;
      disposeTools();
      assistant.dispose();
    });
  },
};

export default plugin;
