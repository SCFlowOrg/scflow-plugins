import { expect, test } from "bun:test";
import { refusalMessage } from "../plugins/core-plugin/src/refusal";
import { createScflowTestRuntime } from "./helpers/runtime";
import { executeModelAction } from "scflow-graph-core";

test("a name already taken among siblings is refused in words, without an id", async () => {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const act = (id: string, params: Record<string, unknown>) => executeModelAction<Record<string, any>>(core.mcl, locator, id, params);
  const type = await act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await act("scflow/create_actor", { name: "Lyon", type: type.id });
  const error = await act("scflow/create_actor", { name: "Lyon", type: type.id }).then(() => null, (e: unknown) => e);
  const text = refusalMessage(error);
  expect(text).toContain('"Lyon"');
  expect(text).toContain("another actor");
  expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
});

test("other refusals keep their text, minus the ids", () => {
  expect(refusalMessage(new Error('"5356e514-918a-4856-8ff8-84f4d40230f0" is in use'))).toBe('"…" is in use');
});

test("the table writer refuses a name taken among siblings before the engine does, in words", async () => {
  const { createTableWriter } = await import("../plugins/core-plugin/src/tableWriter");
  const core = createScflowTestRuntime();
  await core.createDocument("doc");
  const writer = createTableWriter(core as never);
  const type = (await writer.createRow("doc", "actor_type", { name: { en: "Site" }, domains: ["physical"] })) as { id: string };
  const lyon = (await writer.createRow("doc", "actor", { name: "Lyon", type: type.id })) as { id: string };
  const paris = (await writer.createRow("doc", "actor", { name: "Paris", type: type.id })) as { id: string };
  const lyonInterior = (await writer.createRow("doc", "scope", { name: { en: "Lyon" }, owner_actor: lyon.id })) as { id: string };
  const parisInterior = (await writer.createRow("doc", "scope", { name: { en: "Paris" }, owner_actor: paris.id })) as { id: string };
  await writer.createRow("doc", "actor", { name: "Line 1", type: type.id, scope: lyonInterior.id });
  // The same name in another interior is fine; in the same interior, or at the top level, it is not.
  await writer.createRow("doc", "actor", { name: "Line 1", type: type.id, scope: parisInterior.id });
  await expect(writer.createRow("doc", "actor", { name: "Line 1", type: type.id, scope: lyonInterior.id })).rejects.toThrow('The name "Line 1" is already used by another actor');
  await expect(writer.createRow("doc", "actor", { name: "Lyon", type: type.id })).rejects.toThrow(/already used/);
  await expect(writer.setProperty("doc", "actor", paris.id, "name", "Lyon")).rejects.toThrow(/already used/);
  await writer.setProperty("doc", "actor", paris.id, "name", "Marseille");
});
