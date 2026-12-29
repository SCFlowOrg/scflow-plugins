import { expect, test } from "bun:test";
import ui from "../plugins/scflow/ui.json";
import { createTableWriter } from "../plugins/core-plugin/src/tableWriter";
import { createTestDocument } from "./helpers/runtime";

test("a selected transformation has a property form with its name, type, description, tags, inputs and outputs", () => {
  const form = ui.propertyForms.find((f) => f.selection === "core-plugin:transformation")!;
  const fields = form.fields as Array<{ key: string; readonly?: boolean }>;
  expect(fields.map((f) => f.key)).toEqual(["name", "description", "type", "holder", "tags", "lines"]);
  // The model declares the type constant, and an owner change would break the lines.
  expect(fields.filter((f) => f.readonly).map((f) => f.key)).toEqual(["type", "holder"]);
});

test("a transformation is renamed and tagged from its properties", async () => {
  const doc = await createTestDocument();
  const writer = createTableWriter(doc.runtime);
  const run = (id: string, params: Record<string, unknown>) => doc.runtime.runModelAction(doc.docId, id, params) as Promise<any>;
  await run("scflow/create_actor_type", { name: { en: "Plant" }, domains: ["physical"] });
  await run("scflow/create_actor", { name: "Site", type: "Plant" });
  await run("scflow/create_transformation_type", { name: { en: "Assembly" } });
  await run("scflow/create_transformation", { name: "Assembly", type: "Assembly", holder: "Site" });
  const read = async () => ((await doc.mcl.runCommand(doc.locator, { kind: "query", schema: "scflow.transformation" } as never)).after as any[])[0];
  const { id } = await read();
  await writer.setProperty(doc.docId, "scflow.transformation", id, "name", "Packing");
  await writer.setProperty(doc.docId, "scflow.transformation", id, "tags", ["urgent"]);
  expect(await read()).toMatchObject({ name: "Packing", tags: ["urgent"] });
});
