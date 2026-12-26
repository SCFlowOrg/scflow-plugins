import { writeRecords } from "./helpers/records";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { checkScript, describeDataset, describeModel, nameScopesOf, summariseScript } from "ai-assistant-core";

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
  const ok = [{ kind: "create", schema: "scflow.actor_type", input: { name: { en: "Customer" }, domains: ["physical"] } }];
  expect(checkScript(ok, model)).toEqual([]);
  expect(checkScript([{ create: "nope", input: {} }], model)[0]).toContain("unknown schema");
  expect(checkScript([{ kind: "create", schema: "scflow.actor", input: { colour: "x" } }], model)[0]).toContain('no property "colour"');
  expect(checkScript([], model).length).toBe(1);
});

test("a proposed script is checked, applied and summarised per instance", async () => {
  const { mcl, locator, model } = await setup();
  const commands = [
    { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Customer" }, domains: ["physical"] }, as: "t" },
    { kind: "create", schema: "scflow.actor", input: ["C1", "C2"].map((n) => ({ name: n, type: "${t.after.0.id}" })) },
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

test("describeDataset names entities by their shortest unambiguous reference, never by id", async () => {
  const { mcl, locator, model, runtime } = await setup();
  const [type] = (await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Site" }, domains: ["physical"] } })).after as { id: string }[];
  const make = async (name: string) =>
    ((await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name, type: type!.id } })).after as { id: string }[])[0]!.id;
  const lyon = await make("Lyon");
  const paris = await make("Paris");
  const [work] = (await writeRecords(mcl, locator, { kind: "create", schema: "scflow.transformation_type", input: { name: { en: "Work" } } })).after as { id: string }[];
  for (const [name, actor] of [["Assembly", lyon], ["Assembly", paris], ["Packing", paris]]) {
    await writeRecords(mcl, locator, { kind: "create", schema: "scflow.transformation", input: { name, holder: actor, type: work!.id } });
  }
  const data = await describeDataset(mcl, locator, ["scflow.transformation"], 50, nameScopesOf(await runtime.installedManifests() as never));
  const rows = data.instances["scflow.transformation"]!;
  expect(rows.map((r) => r.reference).sort()).toEqual(["Lyon / Assembly", "Packing", "Paris / Assembly"]);
  expect(rows.every((r) => r.id === undefined)).toBe(true);
  expect(rows.find((r) => r.reference === "Lyon / Assembly")).toMatchObject({ name: "Assembly", holder: "Lyon" });
  expect(model.schemas.find((s) => s.name === "scflow.transformation")?.name_scope).toEqual(["holder"]);
});

test("describeDataset gives the document notes in full and in order, apart from the instances", async () => {
  const { mcl, locator, model } = await setup();
  const long = "Assumption. ".repeat(30);
  await executeModelAction(mcl, locator, "scflow/add_document_note", { title: { en: "Assumptions" }, content: { en: long } });
  await executeModelAction(mcl, locator, "scflow/add_document_note", { title: { en: "Context" }, content: { en: "Model of the Lyon plant." }, position: 1 });
  const data = await describeDataset(mcl, locator, model.schemas.map((s) => s.name));
  expect(data.instances["scflow.document_note"]).toBeUndefined();
  expect(data.document_notes?.map((n) => (n.title as Record<string, string>).en)).toEqual(["Context", "Assumptions"]);
  expect((data.document_notes?.[1]?.content as Record<string, string>).en).toBe(long);
});

test("describeDataset has no document notes when the document has none", async () => {
  const { mcl, locator, model } = await setup();
  const data = await describeDataset(mcl, locator, model.schemas.map((s) => s.name));
  expect(data.document_notes).toBeUndefined();
});
