import { expect, test } from "bun:test";
import type { FormField, PluginContext } from "@app/kernel/plugin-api";
import { createFold, foldPanels } from "../plugins/scflow/src/panelFold";
import ui from "../plugins/scflow/ui.json";

const graph = { selection: { ids: ["a1"], context: { docId: "doc", schema: "scflow.actor", graphNodeIds: ["n1"] } } };
const table = { selection: { ids: ["a1"], context: { docId: "doc", schema: "scflow.actor" } } };

function setup() {
  const handlers = new Map<string, (event: any) => void>();
  const emitted: Array<[string, unknown]> = [];
  const ctx = {
    registerHandler: (name: string, handler: (event: any) => void) => handlers.set(name, handler),
    emit: (event: string, payload: unknown) => void emitted.push([event, payload]),
  } as unknown as PluginContext;
  const fold = createFold();
  const rows = [{ id: "a1", name: "A" }];
  const panels = foldPanels(ctx, ui, fold, { subscribe: () => () => {}, get: () => rows });
  const fields = (form: "actor" | "edge_geometry", context: unknown) => panels.values[`foldedFields_${form}`]!.get(context) as FormField[];
  const keys = (form: "actor" | "edge_geometry", context: unknown) => [...fields(form, context)].sort((a, b) => a.order! - b.order!).map((field) => field.key);
  return { handlers, emitted, fold, rows, panels, fields, keys };
}

test("the panel of an actor on a graph shows four fields until its details are asked", () => {
  const s = setup();
  expect(s.keys("actor", graph)).toEqual(["name", "type", "scope", "tags", "details"]);
  s.handlers.get("scflow/actorPanel.set")!({ payload: { key: "details", value: true } });
  expect(s.keys("actor", graph)).toEqual(["name", "type", "scope", "tags", "details", "description", "location"]);
  expect(s.panels.values["actorPanelValues"]!.get(graph)).toEqual([{ id: "a1", name: "A", details: true }]);
  // Nothing was written, and a folded field is still committed as any property.
  expect(s.emitted).toEqual([]);
  const edit = { key: "description", value: "Main plant", ids: ["a1"] };
  s.handlers.get("scflow/actorPanel.set")!({ payload: edit });
  expect(s.emitted).toEqual([["core-plugin/property.set", edit]]);
});

test("an actor selected elsewhere than on a graph keeps all its fields", () => {
  const s = setup();
  expect(s.keys("actor", table)).toContain("description");
  expect(s.keys("actor", table)).not.toContain("details");
  s.fold.set("actor", true);
  expect(s.panels.values["actorPanelValues"]!.get(table)).toBe(s.rows);
});

test("the panel of a route on a graph has no table of what its graph draws", () => {
  const s = setup();
  const keys = (context: Record<string, unknown>) =>
    (s.panels.values["foldedFields_route"]!.get({ selection: { ids: ["r1"], context } }) as FormField[]).map((field) => field.key);
  expect(keys({ fromGraph: true })).toContain("schedule");
  expect(keys({})).not.toContain("stops");
  expect(keys({ fromGraph: true })).not.toContain("held_items");
  expect(keys({ fromGraph: true })).not.toContain("transformations");
  expect(keys({})).toContain("held_items");
});

test("the panel of an edge shows three geometry fields until the advanced ones are asked", () => {
  const s = setup();
  const context = { selection: { ids: ["e1"], context: {} } };
  expect(s.keys("edge_geometry", context)).toEqual(["routing", "label_placement", "font_size", "advanced"]);
  // The shell reads on every render: the list keeps its identity.
  expect(s.fields("edge_geometry", context)).toBe(s.fields("edge_geometry", context));
  s.fold.set("edge", true);
  expect(s.keys("edge_geometry", context)).toEqual(["routing", "label_placement", "font_size", "advanced", "layout_correction", "layout_levels", "taxi_direction", "parallel_index", "gap"]);
});
