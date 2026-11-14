import { writeRecords } from "./helpers/records";
import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { checkScript, describeDataset, describeModel, summariseScript } from "ai-assistant-core";

async function setup() {
  const doc = await createTestDocument(SCHEMAS as never);
    return { ...doc, model: describeModel(await doc.runtime.installedManifests() as never) };
}

test("describeModel lists business schemas without meta-schemas or generated inverses", async () => {
  const { model } = await setup();
  const names = model.schemas.map((s) => s.name);
  expect(names).toContain("scflow.actor");
  expect(names).not.toContain("schema");
  const actor = model.schemas.find((s) => s.name === "scflow.actor")!;
  expect(actor.properties.map((p) => p.name)).not.toContain("outgoing_flows");
  expect(actor.properties.find((p) => p.name === "type")?.constraints?.mandatory).toBe(true);
});

test("checkScript accepts a valid script and rejects unknown schemas and properties", async () => {
  const { model } = await setup();
  const ok = [{ kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"] } }];
  expect(checkScript(ok, model)).toEqual([]);
  expect(checkScript([{ create: "nope", input: {} }], model)[0]).toContain("unknown schema");
  expect(checkScript([{ kind: "create", schema: "scflow.actor", input: { colour: "x" } }], model)[0]).toContain('no property "colour"');
  expect(checkScript([], model).length).toBe(1);
});

test("a proposed script is checked, applied and summarised per instance", async () => {
  const { mcl, locator, model } = await setup();
  const commands = [
    { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: "Customer" }, domains: ["physical"] }, as: "t" },
    { kind: "create", schema: "scflow.actor", input: ["C1", "C2"].map((n) => ({ display_name: { en: n }, type: "${t.after.0.id}" })) },
  ];
  expect(checkScript(commands, model)).toEqual([]);
  const { after } = await writeRecords(mcl, locator, commands[0]);
  const type = String((after[0] as { id: string }).id);
  await writeRecords(mcl, locator, { ...commands[1], input: (commands[1]!.input as object[]).map((row) => ({ ...row, type })) });
  const data = await describeDataset(mcl, locator, model.schemas.map((s) => s.name));
  expect(data.instances["scflow.actor"]?.length).toBe(2);
  expect(summariseScript(commands)).toEqual(['create scflow.actor_type "Customer"', 'create scflow.actor "C1"', 'create scflow.actor "C2"']);
});

test("the system prompt gives project specific instructions priority", async () => {
  const { buildSystemPrompt } = await import("ai-assistant-core");
  expect(buildSystemPrompt()).toContain("Project specific instructions");
});
