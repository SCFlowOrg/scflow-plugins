import { expect, test } from "bun:test";
import type { AssistantOptions, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi, ModuleSkill, SkillCatalogHost } from "document-runtime-core";
import assistantPlugin from "../plugins/ai-assistant/src/index";
import corePlugin from "../plugins/core-plugin/src/index";
import { GRAPH_MODULE, SCFLOW_MODULE } from "../packages/scflow-graph-core";

type Catalog = { skills: ModuleSkill[]; load(id: string): Promise<string> };

/** A fake `ai` plugin that keeps the catalogue of each plugin, as `registerSkillCatalog` does. */
function fakeAi() {
  const catalogs = new Map<string, Catalog>();
  let options: AssistantOptions | undefined;
  const ai = {
    catalogs,
    get options() { return options; },
    registerTools: () => () => {},
    registerLabeler: () => () => {},
    registerSkillCatalog(pluginId: string, catalog: Catalog) {
      catalogs.set(pluginId, catalog);
      return () => { if (catalogs.get(pluginId) === catalog) catalogs.delete(pluginId); };
    },
    createAssistant: (_ctx: unknown, supplied: AssistantOptions) => {
      options = supplied;
      return { dispose() {} };
    },
  };
  return ai;
}

/** A context whose every unknown member is a callable no-op, enough for a plugin's setup. */
function looseContext(pluginId: string, overrides: Record<string, unknown>): PluginContext {
  const handlers: Array<(event: { payload?: unknown }) => void> = [];
  const loose: any = new Proxy(function () {}, {
    get: (_target, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : loose),
    apply: () => loose,
  });
  const base: Record<string, unknown> = {
    pluginId,
    on: (event: string, handler: (event: { payload?: unknown }) => void) => { if (event === "plugins/deactivated") handlers.push(handler); },
    deactivate: () => handlers.forEach((handler) => handler({ payload: { id: pluginId } })),
    ...overrides,
  };
  return new Proxy(base, { get: (target, key) => (key in target ? target[key as string] : loose) }) as unknown as PluginContext;
}

test("the model assistant opts into the module skills instead of shipping its own", async () => {
  const ai = fakeAi();
  const offered: SkillCatalogHost[] = [];
  const offeredDocs: unknown[] = [];
  const core = { offerSkills: (host: SkillCatalogHost) => { offered.push(host); return () => {}; }, offerDocs: (host: unknown) => { offeredDocs.push(host); return () => {}; }, offerState: () => () => {}, isOpen: () => false };
  const ctx = looseContext("ai-assistant", {
    useApi: (id: string) => (id === "ai" ? ai : id === "core-plugin" ? core : {}),
    ui: { load: async () => {} },
    i18n: { key: (key: string) => key },
    provideApi() {},
    registerHandler() {},
  });

  await assistantPlugin.setup?.(ctx);
  const options = ai.options;
  if (!options) throw new Error("The model assistant was not created");
  expect(options.assistantId).toBe("model");
  expect(options.useSkills).toBe(true);
  expect(options.useDocs).toBe(true);
  expect(offeredDocs).toEqual([ai]);
  expect(options.skills ?? []).toEqual([]);
  expect(options.toolNames).toEqual(["current_context", "describe_model", "describe_dataset", "search_model", "read_notes"]);
  expect(options.useActions).toBe(true);
  expect(options.persist).toBe(false);
  expect(offered).toEqual([ai as never]);
  expect(await Bun.file("plugins/ai-assistant/skills/scflow-image-to-model.md").exists()).toBe(false);
});

test("the model assistant refuses messages while no document is open", async () => {
  const ai = fakeAi();
  let open = false;
  const listeners: Array<() => void> = [];
  const core = { offerSkills: () => () => {}, offerDocs: () => () => {}, offerState: () => () => {}, isOpen: () => open, locatorOf: () => ({}) };
  const docs = { model: {
    get: () => ({ activeDocId: "doc", documents: [{ id: "doc", typeId: "scflow" }] }),
    subscribe: (listener: () => void) => { listeners.push(listener); return () => {}; },
  } };
  const ctx = looseContext("ai-assistant", {
    useApi: (id: string) => (id === "ai" ? ai : id === "core-plugin" ? core : docs),
    ui: { load: async () => {} },
    i18n: { key: (key: string) => key, t: (key: string) => key },
    provideApi() {},
    registerHandler() {},
  });

  await assistantPlugin.setup?.(ctx);
  expect(ai.options?.available?.()).toEqual({ ok: false, reason: "panel.noDocument" });
  open = true;
  expect(ai.options?.available?.()).toEqual({ ok: true });
  const listener = () => {};
  ai.options?.subscribeAvailability?.(listener);
  expect(listeners).toEqual([listener]);
});

test("core-plugin offers scflow/image_to_model from the installed module and loads its body", async () => {
  let api: CorePluginApi | undefined;
  const ctx = looseContext("core-plugin", {
    provideApi: (supplied: CorePluginApi) => { api = supplied; },
  });
  await corePlugin.setup?.(ctx);
  if (!api) throw new Error("core-plugin provided no API");

  const ai = fakeAi();
  const remove = api.offerSkills(ai);
  // Nothing installed yet: an empty catalogue.
  expect(ai.catalogs.get("core-plugin")?.skills).toEqual([]);

  // Installing the modules refreshes the catalogue.
  await api.installModules("scflow", [SCFLOW_MODULE, GRAPH_MODULE] as never);
  const catalog = ai.catalogs.get("core-plugin");
  const skill = catalog?.skills.find((entry) => entry.id === "scflow/image_to_model");
  if (!catalog || !skill) throw new Error("scflow/image_to_model was not offered");
  expect(skill.title).toBe("Image to model");
  expect(skill.uses).toContain("scflow/create_actor");
  const body = await catalog.load(skill.id);
  expect(body).toContain("# Create or refine a SCFLOW model from an image");
  expect(body).toContain("`scflow/create_flow`");

  remove();
  expect(ai.catalogs.has("core-plugin")).toBe(false);

  // The deactivation of core-plugin removes the catalogue too.
  api.offerSkills(ai);
  expect(ai.catalogs.has("core-plugin")).toBe(true);
  (ctx as unknown as { deactivate(): void }).deactivate();
  expect(ai.catalogs.has("core-plugin")).toBe(false);
});
