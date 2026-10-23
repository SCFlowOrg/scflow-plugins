import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { checkScript, describeDataset, describeModel, summariseScript } from "ai-assistant-core";

async function setup() {
  const doc = await createTestDocument(SCHEMAS as never);
  const builtin = (doc.runtime as unknown as { builtin: string }).builtin;
  return { ...doc, builtin, model: await describeModel(doc.mcl, builtin) };
}

test("describeModel lists business schemas without meta-schemas or generated inverses", async () => {
  const { model } = await setup();
  const names = model.schemas.map((s) => s.name);
  expect(names).toContain("actor");
  expect(names).not.toContain("schema");
  const actor = model.schemas.find((s) => s.name === "actor")!;
  expect(actor.properties.map((p) => p.name)).not.toContain("outgoing_flows");
  expect(actor.properties.find((p) => p.name === "type")?.constraints?.mandatory).toBe(true);
});

test("checkScript accepts a valid script and rejects unknown schemas and properties", async () => {
  const { model } = await setup();
  const ok = [{ kind: "create", schema: "actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"] } }];
  expect(checkScript(ok, model)).toEqual([]);
  expect(checkScript([{ create: "nope", input: {} }], model)[0]).toContain("unknown schema");
  expect(checkScript([{ kind: "create", schema: "actor", input: { colour: "x" } }], model)[0]).toContain('no property "colour"');
  expect(checkScript([], model).length).toBe(1);
});

test("a proposed script chaining placeholders runs and is summarised per instance", async () => {
  const { mcl, locator, model } = await setup();
  const commands = [
    { kind: "create", schema: "actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"] }, as: "t" },
    { kind: "create", schema: "actor", input: ["C1", "C2"].map((n) => ({ display_name: { en: n }, type: "${t.after.0.id}" })) },
  ];
  expect(checkScript(commands, model)).toEqual([]);
  await mcl.runScript(locator, { commands } as never);
  const data = await describeDataset(mcl, locator, model.schemas.map((s) => s.name));
  expect(data.instances.actor?.length).toBe(2);
  expect(summariseScript(commands)).toEqual(['create actor_type "Customer"', 'create actor "C1"', 'create actor "C2"']);
});

test("the system prompt gives project specific instructions priority", async () => {
  const { buildSystemPrompt } = await import("ai-assistant-core");
  expect(buildSystemPrompt()).toContain("Project specific instructions");
});
