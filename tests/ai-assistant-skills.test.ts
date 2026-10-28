import { expect, test } from "bun:test";
import type { AssistantOptions, PluginContext } from "@app/kernel/plugin-api";
import plugin from "../plugins/ai-assistant/src/index";

test("the existing model assistant exposes the SCFLOW image skill without changing action approval or session persistence", async () => {
  let options: AssistantOptions | undefined;
  const ai = {
    registerTools: () => () => {},
    createAssistant: (_ctx: unknown, supplied: AssistantOptions) => {
      options = supplied;
      return { dispose() {} };
    },
  };
  const ctx = {
    useApi: (id: string) => id === "ai" ? ai : {},
    ui: { load: async () => {} },
    i18n: { key: (key: string) => key },
    provideApi() {},
    registerHandler() {},
    on() {},
  } as unknown as PluginContext;

  await plugin.setup?.(ctx);
  if (!options) throw new Error("The model assistant was not created");
  expect(options.assistantId).toBe("model");
  expect(options.skills?.map((skill) => skill.id)).toEqual(["scflow-image-to-model"]);
  expect(options.toolNames).toEqual(["describe_model", "describe_dataset"]);
  expect(options.useActions).toBe(true);
  expect(options.persist).toBe(false);
  const skill = options.skills?.[0];
  if (!skill) throw new Error("The image-to-model skill was not offered");
  expect(await Bun.file(`plugins/ai-assistant/${skill.file}`).exists()).toBe(true);
});