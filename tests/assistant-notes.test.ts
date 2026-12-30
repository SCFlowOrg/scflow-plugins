import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { describeDataset, describeModel, nameScopesOf, readNotes, searchModel } from "ai-assistant-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

const LONG = `${"Transport by road, two departures a week. ".repeat(8)}Délai : 3 jours.`;

async function setup() {
  const doc = await createTestDocument(SCHEMAS as never);
  const { mcl, locator, runtime } = doc;
  const manifests = await runtime.installedManifests() as never;
  const [type] = (await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "Site" }, domains: ["physical"] } })).after as { id: string }[];
  const make = async (name: string) =>
    ((await writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor", input: { name, type: type!.id } })).after as { id: string }[])[0]!.id;
  const lyon = await make("Lyon");
  const paris = await make("Paris");
  await executeModelAction(mcl, locator, "scflow/add_note", { annotated: lyon, content: { fr: LONG } });
  await executeModelAction(mcl, locator, "scflow/add_note", { annotated: paris, content: { fr: "Capacité : 400 palettes par jour." } });
  return { mcl: mcl as never as Parameters<typeof readNotes>[0], locator, lyon, scopes: nameScopesOf(manifests), names: describeModel(manifests).schemas.map((s) => s.name) };
}

test("describe_dataset says which elements have notes, without their text", async () => {
  const { mcl, locator, scopes, names } = await setup();
  const data = await describeDataset(mcl, locator, names, 50, scopes);
  expect(data.instances["scflow.note"]).toBeUndefined();
  expect(data.element_notes?.sort((a, b) => a.element.localeCompare(b.element))).toEqual([
    { element: "Lyon", kind: "scflow.actor", count: 1, characters: LONG.length },
    { element: "Paris", kind: "scflow.actor", count: 1, characters: 33 },
  ]);
});

test("read_notes gives a long note whole, for the elements named", async () => {
  const { mcl, locator, lyon, scopes } = await setup();
  for (const of of [["Lyon"], [lyon]]) {
    expect(await readNotes(mcl, locator, { of }, scopes)).toEqual({ notes: [{ element: "Lyon", kind: "scflow.actor", content: { fr: LONG } }], total: 1, remaining: 0 });
  }
  expect(await readNotes(mcl, locator, {}, scopes)).toMatchObject({ total: 2, remaining: 0 });
});

test("read_notes gives the notes in batches", async () => {
  const { mcl, locator, lyon, scopes } = await setup();
  await executeModelAction(mcl, locator, "scflow/add_note", { annotated: lyon, content: { en: "x".repeat(9000) } });
  const first = await readNotes(mcl, locator, {}, scopes) as { notes: unknown[]; total: number; remaining: number; next_offset?: number };
  expect(first.total).toBe(3);
  expect(first.remaining).toBeGreaterThan(0);
  let read = first.notes.length;
  for (let offset = first.next_offset; offset !== undefined; ) {
    const next = await readNotes(mcl, locator, { offset }, scopes) as typeof first;
    read += next.notes.length;
    offset = next.next_offset;
  }
  expect(read).toBe(3);
});

test("search_model names the annotated element and finds names too", async () => {
  const { mcl, locator, scopes } = await setup();
  expect(await searchModel(mcl, locator, { pattern: "delai|palettes" }, scopes)).toMatchObject({ total: 2, remaining: 0 });
  expect((await searchModel(mcl, locator, { pattern: "delai" }, scopes) as { hits: unknown[] }).hits).toMatchObject([{ element: "Lyon", kind: "scflow.actor", in: "scflow.note" }]);
  expect((await searchModel(mcl, locator, { pattern: "lyon" }, scopes) as { hits: unknown[] }).hits).toMatchObject([{ element: "Lyon", in: "scflow.actor", property: "name" }]);
  expect(await searchModel(mcl, locator, { pattern: "palettes", of: ["Lyon"] }, scopes)).toMatchObject({ total: 0 });
  expect(await searchModel(mcl, locator, { pattern: "(" }, scopes)).toHaveProperty("error");
});
