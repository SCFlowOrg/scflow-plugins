import { expect, test } from "bun:test";
import fs from "node:fs";
import { addFacetColumns, columnsByDocument, facetPatch, flattenFacets, type FacetManifest } from "document-runtime-core/facets";
import { createModulesRuntime, createTestDocument } from "./helpers/runtime";
import { writeRecords } from "./helpers/records";

const ui = JSON.parse(fs.readFileSync("plugins/scflow/ui.json", "utf8"));
const view = (manifest: typeof ui, id: string) => manifest.views.find((entry: { id: string }) => entry.id === id);
const form = (manifest: typeof ui, id: string) => manifest.propertyForms.find((entry: { id: string }) => entry.id === id);
const keys = (columns: { key: string }[]) => columns.map((column) => column.key);

const manifest: FacetManifest = {
  namespace: "graph",
  scalar_types: [{ name: "shape_kind", extends: "string", enum: ["ellipse", "hexagon"] }],
  schemas: [
    {
      name: "graph_node_style",
      facet_of: "scflow.actor_type",
      properties: [
        { name: "color", type: "string" },
        { name: "icon", type: "string" },
        { name: "shape", type: "shape_kind" },
        { name: "group", type: "string" },
        { name: "outline_color", type: "string" },
      ],
    },
    { name: "flow_graph", properties: [{ name: "orientation", type: "string" }] },
  ],
};

test("the generated tables hold no property of a facet", () => {
  for (const id of ["actor_type", "item_type", "transformation_type", "scope"]) {
    for (const key of ["color", "icon", "shape"]) {
      expect(keys(view(ui, id).config.columns)).not.toContain(key);
      expect(keys(form(ui, id).fields)).not.toContain(key);
    }
  }
});

test("a facet adds its columns and fields to the table and the form of its target only", () => {
  const before = JSON.stringify(ui);
  const out = addFacetColumns(ui, [manifest]);
  expect(JSON.stringify(ui)).toBe(before);
  expect(keys(view(out, "actor_type").config.columns)).toEqual(expect.arrayContaining(["graph.color", "graph.icon", "graph.shape", "graph.group"]));
  expect(keys(view(out, "item_type").config.columns)).not.toContain("graph.color");
  const columns = view(out, "actor_type").config.columns as Record<string, any>[];
  expect(columns.find((column) => column.key === "graph.color")).toMatchObject({ type: "color", title: "actor_type.color", editable: true });
  expect(columns.find((column) => column.key === "graph.icon")).toMatchObject({ type: "icon" });
  expect(columns.find((column) => column.key === "graph.shape")).toMatchObject({ type: "enum", config: { options: [{ value: "ellipse", label: "shape_kind.ellipse" }, { value: "hexagon", label: "shape_kind.hexagon" }] } });
  expect(columns.find((column) => column.key === "graph.group")).toMatchObject({ type: "text" });
  // Every `<something>_color` takes the color picker too.
  expect(columns.find((column) => column.key === "graph.outline_color")).toMatchObject({ type: "color" });
  expect(keys(form(out, "actor_type").fields)).toContain("graph.shape");
  expect((form(out, "actor_type").fields as Record<string, any>[]).find((field) => field.key === "graph.color")).toMatchObject({ type: "color", label: "actor_type.color" });
});

test("adding the columns twice adds them once", () => {
  const out = addFacetColumns(addFacetColumns(ui, [manifest]), [manifest]);
  expect(keys(view(out, "actor_type").config.columns).filter((key) => key === "graph.color")).toHaveLength(1);
});

test("the values of a facet read and write under one column key", () => {
  expect(flattenFacets({ id: "a", graph: { color: "#fff" } }, ["graph"])).toEqual({ id: "a", graph: { color: "#fff" }, "graph.color": "#fff" });
  expect(flattenFacets({ id: "a", graph: "g1" }, ["graph"])).toEqual({ id: "a", graph: "g1" });
  expect(facetPatch("graph.color", "#000")).toEqual({ graph: { color: "#000" } });
  expect(facetPatch("name", "x")).toEqual({ name: "x" });
});

test("the runtime knows the namespaces of the facets and a column edit reaches the facet", async () => {
  const doc = await createTestDocument();
  const [type] = (await writeRecords(doc.mcl, doc.locator, { kind: "create", schema: "scflow.actor_type", input: { name: { en: "P" }, domains: ["physical"] } } as never)).after as { id: string }[];
  await writeRecords(doc.mcl, doc.locator, { kind: "update", schema: "scflow.actor_type", filters: { id: type!.id }, input: facetPatch("graph.color", "#123456") } as never);
  const [row] = (await doc.mcl.runCommand(doc.locator, { kind: "query", schema: "scflow.actor_type" } as never)).after as Record<string, unknown>[];
  expect(doc.runtime.flattenFacets(row!)["graph.color"]).toBe("#123456");
});

async function twoDocuments() {
  const runtime = createModulesRuntime();
  const envelope = { type: "scflow-model", title: "T" };
  await runtime.createDocument("core", ["scflow:core"], envelope);
  await runtime.createDocument("graph", ["scflow:graph"], envelope);
  const manifests = (await runtime.installedManifests()).map((entry) => entry.manifest as unknown as FacetManifest);
  const out = columnsByDocument(addFacetColumns(ui, manifests), manifests, {
    modulesOf: runtime.modulesOf,
    subscribe: (listener) => runtime.onChange(null, () => listener()),
  });
  const columns = out.values[view(out.ui, "actor_type").config.columns.ref]!;
  const fields = out.values[form(out.ui, "actor_type").fields.ref]!;
  return { runtime, columns, fields };
}
const inTable = (docId: string) => ({ params: { docId } });
const selected = (docId: string) => ({ selection: { context: { docId } } });

test("a table shows the columns of a facet only for a document using its module", async () => {
  const { columns } = await twoDocuments();
  expect(keys(columns.get(inTable("graph")) as never)).toContain("graph.color");
  expect(keys(columns.get(inTable("core")) as never)).not.toContain("graph.color");
  expect(keys(columns.get(inTable("core")) as never)).toContain("name");
});

test("a property form shows the fields of a facet only for a document using its module", async () => {
  const { fields } = await twoDocuments();
  expect(keys(fields.get(selected("graph")) as never)).toContain("graph.color");
  expect(keys(fields.get(selected("core")) as never)).not.toContain("graph.color");
});

test("the columns of a document keep their identity between two reads", async () => {
  const { columns } = await twoDocuments();
  expect(columns.get(inTable("core"))).toBe(columns.get(inTable("core")));
  expect(columns.get(inTable("graph"))).toBe(columns.get(inTable("graph")));
});

test("the columns of a module appear when it is added to the document", async () => {
  const { runtime, columns } = await twoDocuments();
  let notified = 0;
  columns.subscribe(() => { notified += 1; });
  await runtime.ensureModule("core", "scflow:graph");
  expect(notified).toBeGreaterThan(0);
  expect(keys(columns.get(inTable("core")) as never)).toContain("graph.color");
});

test("a view with no open document keeps every column", async () => {
  const { columns } = await twoDocuments();
  expect(keys(columns.get(inTable("closed")) as never)).toContain("graph.color");
});
