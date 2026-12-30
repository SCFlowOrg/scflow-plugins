import { expect, test } from "bun:test";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { drawnAs, listNotes } from "scflow-graph-core";
import { executeModelAction } from "../packages/scflow-graph-core/modelActions";
import { writeRecords } from "./helpers/records";
import { createTestDocument } from "./helpers/runtime";

async function setup() {
  const { mcl, locator } = await createTestDocument(SCHEMAS as never);
  const create = async (schema: string, input: Record<string, unknown>) =>
    ((await writeRecords(mcl, locator, { kind: "create", schema: `scflow.${schema}`, input })).after as { id: string }[])[0]!.id;
  const type = await create("actor_type", { name: { en: "Site" }, domains: ["physical"] });
  const paris = await create("actor", { name: "Paris", type });
  const lyon = await create("actor", { name: "Lyon", type });
  await executeModelAction(mcl, locator, "scflow/add_note", { annotated: paris, content: "Capacity: 400 pallets" });
  await executeModelAction(mcl, locator, "scflow/add_note", { annotated: lyon, content: { fr: "Délai : 3 jours" } });
  await executeModelAction(mcl, locator, "scflow/add_document_note", { title: { en: "Context" }, content: { en: "Pallet study" } });
  return { mcl, locator, paris, lyon };
}

const names = (rows: { kind: string; name: string }[]) => rows.map((r) => `${r.kind} ${r.name}`);

test("lists the document notes first, then the notes of the elements by name", async () => {
  const { mcl, locator } = await setup();
  expect(names(await listNotes(mcl, locator, "en"))).toEqual(["document Context", "actor Lyon", "actor Paris"]);
});

test("restricts to elements, and searches plain text ignoring case and accents", async () => {
  const { mcl, locator, paris, lyon } = await setup();
  expect(names(await listNotes(mcl, locator, "en", { entities: [paris] }))).toEqual(["actor Paris"]);
  expect(names(await listNotes(mcl, locator, "en", { search: "delai" }))).toEqual(["actor Lyon"]);
  expect(names(await listNotes(mcl, locator, "en", { search: "PALLET" }))).toEqual(["document Context", "actor Paris"]);
  expect(await listNotes(mcl, locator, "en", { search: "pallet", entities: [lyon] })).toEqual([]);
  expect(await listNotes(mcl, locator, "en", { search: "(" })).toEqual([]);
});

test("finds every node and edge that draws an element", () => {
  const nodes = [{ id: "n1", actorId: "a" }, { id: "n2", heldItemId: "h", itemId: "i" }, { id: "n3", itemId: "i" }];
  const edges = [{ id: "e1", kind: "flow_group", flowIds: ["f"] }, { id: "e2", kind: "route_leg", routeId: "r" }, { id: "e3", transformationLineIds: ["l"] }];
  expect(drawnAs("i", nodes, edges)).toEqual(["n2", "n3"]);
  expect(drawnAs("f", nodes, edges)).toEqual(["e1"]);
  expect(drawnAs("r", nodes, edges)).toEqual(["e2"]);
  expect(drawnAs("l", nodes, edges)).toEqual(["e3"]);
  expect(drawnAs("none", nodes, edges)).toEqual([]);
});
