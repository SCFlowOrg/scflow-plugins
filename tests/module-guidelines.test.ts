/** The guidelines of the modules reach the assistant through `describe_model`, before those of the plugins. */
import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import assistantPlugin from "../plugins/ai-assistant/src/index";
import { createScflowTestRuntime } from "./helpers/runtime";

test("the runtime gives the guidelines of the modules of an open document", async () => {
  const runtime = createScflowTestRuntime();
  await runtime.createDocument("doc");

  const guidelines = await runtime.guidelines("doc");
  expect(guidelines.join("\n")).toContain("Take the level of detail from the request");
  expect(await runtime.guidelines("closed")).toEqual([]);
});

test("describe_model gives the guidelines of the modules, then those of the plugins", async () => {
  type Tool = { name: string; execute(args: Record<string, unknown>): Promise<unknown> };
  let tools: Tool[] = [];
  let addGuidelines: ((docTypeId: string, lines: string[]) => void) | undefined;
  const ai = {
    registerTools: (_id: string, supplied: Tool[]) => { tools = supplied; return () => {}; },
    registerLabeler: () => () => {},
    createAssistant: () => ({ dispose() {} }),
  };
  const core = {
    offerSkills: () => () => {}, offerDocs: () => () => {}, offerState: () => () => {},
    isOpen: () => true, locatorOf: () => ({}),
    installedManifests: async () => [],
    guidelines: async (docId: string) => [`model rules of ${docId}`],
  };
  const docs = { model: { get: () => ({ activeDocId: "doc", documents: [{ id: "doc", typeId: "scflow" }] }), subscribe: () => () => {} } };
  const noop: any = new Proxy(function () {}, { get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : noop), apply: () => noop });
  const base: Record<string, unknown> = {
    useApi: (id: string) => (id === "ai" ? ai : id === "core-plugin" ? core : docs),
    ui: { load: async () => {} },
    i18n: { key: (key: string) => key },
    provideApi: (api: { addGuidelines(docTypeId: string, lines: string[]): void }) => { addGuidelines = api.addGuidelines; },
  };
  const ctx = new Proxy(base, { get: (target, key) => (key in target ? target[key as string] : noop) }) as unknown as PluginContext;

  await assistantPlugin.setup?.(ctx);
  addGuidelines?.("scflow", ["application rule"]);
  const described = await tools.find((tool) => tool.name === "describe_model")?.execute({}) as { guidelines: string[] };
  expect(described.guidelines).toEqual(["model rules of doc", "application rule"]);
});
