import { expect, test } from "bun:test";
import { DOCS_TOOL, createDocsCatalogue, createDocsTool, type DocsCatalogue, type DocsSource } from "@scfloworg/environment";
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi, DocsCatalogHost } from "document-runtime-core";
import corePlugin from "../plugins/core-plugin/src/index";
import { DOC_FILES } from "../plugins/scflow/src/docs";
import { createPluginDocsSource } from "../packages/plugin-docs-core";
import { GRAPH_MODULE, SCFLOW_MODULE } from "../packages/scflow-graph-core";
import uiManifest from "../plugins/scflow/ui.json";

/** A context whose `docs` merges the registered sources like the framework does; every other member is a no-op. */
function contextWithDocs(sources: DocsSource[]): PluginContext {
  let catalogue: Promise<DocsCatalogue> | undefined;
  const loose: any = new Proxy(function () {}, {
    get: (_target, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : loose),
    apply: () => loose,
  });
  const base: Record<string, unknown> = {
    pluginId: "core-plugin",
    on: () => {},
    docs: {
      registerSource: (source: DocsSource) => { sources.push(source); return () => {}; },
      catalogue: () => (catalogue ??= createDocsCatalogue(sources)),
    },
  };
  return new Proxy(base, { get: (target, key) => (key in target ? target[key as string] : loose) }) as unknown as PluginContext;
}

async function coreWithHost() {
  const sources: DocsSource[] = [];
  let api: CorePluginApi | undefined;
  const ctx = contextWithDocs(sources);
  (ctx as unknown as { provideApi(api: CorePluginApi): void }).provideApi = (supplied) => { api = supplied; };
  await corePlugin.setup?.(ctx);
  if (!api) throw new Error("core-plugin provided no API");
  let catalogue: (() => Promise<DocsCatalogue>) | undefined;
  const host: DocsCatalogHost = { registerDocsCatalog: (_id, supplied) => { catalogue = supplied; return () => { catalogue = undefined; }; } };
  const remove = api.offerDocs(host);
  return { api, sources, remove, catalogue: () => catalogue };
}

/** What `ai` does for an assistant with `useDocs: true`: the read tool over the audience `user`. */
async function readTool(catalogue: () => Promise<DocsCatalogue>) {
  return createDocsTool(await catalogue(), { audience: "user" });
}

test("an assistant that opts in reads a user topic of an installed module, and nothing of an uninstalled one", async () => {
  const { api, catalogue } = await coreWithHost();
  const get = catalogue();
  if (!get) throw new Error("core-plugin handed no catalogue");

  // Nothing installed yet: the topic of the scflow module is not there.
  expect(await readTool(get)).toBeNull();

  await api.installModules("scflow", [SCFLOW_MODULE, GRAPH_MODULE] as never);
  const tool = await readTool(get);
  if (!tool) throw new Error("no read tool once the module is installed");
  expect(tool.spec.name).toBe(DOCS_TOOL);
  const read = (await tool.call({ topicId: "scflow/concepts" })) as unknown as { topic: { id: string }; content: string };
  expect(read.topic.id).toBe("scflow/concepts");
  expect(read.content.length).toBeGreaterThan(100);

  const found = (await tool.call({ query: "actor" })) as unknown as { results: { id: string; audience: string }[] };
  expect(found.results.length).toBeGreaterThan(0);
  // The audience is the one the assistant asked for: developer topics of the same module stay out of reach.
  expect(found.results.every((hit) => hit.audience === "user")).toBe(true);
  await expect(tool.call({ topicId: "scflow/actions" })).rejects.toThrow();
});

test("the removal and the deactivation take the catalogue back", async () => {
  const { remove, catalogue } = await coreWithHost();
  expect(catalogue()).toBeDefined();
  remove();
  expect(catalogue()).toBeUndefined();
});

test("the topics of this repository pass the catalogue check, help keys included", async () => {
  const { api, sources } = await coreWithHost();
  await api.installModules("scflow", [SCFLOW_MODULE, GRAPH_MODULE] as never);
  const files = new Map<string, string>();
  for (const path of DOC_FILES) files.set(path, await Bun.file(`plugins/scflow/resources/${path}`).text());
  const plugin = createPluginDocsSource("scflow-plugin", DOC_FILES, async (path) => files.get(path) ?? "");
  const catalogue = await createDocsCatalogue([...sources, plugin]);

  const helpKeys = [...JSON.stringify(uiManifest).matchAll(/"help":\s*"([^"]+)"/g)].map((match) => match[1] as string);
  expect(helpKeys).toContain("scflow.graph");
  expect(await catalogue.check({ helpKeys })).toEqual([]);
  expect(catalogue.resolveHelpKey("scflow.graph", { audience: "user", locale: "fr" })?.locale).toBe("fr");
  expect(await catalogue.read("scflow-plugin/graph", "en")).toContain("# The flow graph");
});
