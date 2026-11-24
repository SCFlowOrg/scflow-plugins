import { expect, test } from "bun:test";
import type { CorePluginApi } from "document-runtime-core";
import type { PluginContext } from "@app/kernel/plugin-api";
import { registerGraphTextEdit, withText, type GraphTextSources } from "../plugins/scflow/src/textEdit";

type Handler = (event: { payload: Record<string, unknown> }) => unknown;

/** The handlers registered by the module, over a fake model holding `rows` by schema. */
function setup(rows: Record<string, Record<string, unknown>[]>, sources: Partial<GraphTextSources>) {
  const handlers = new Map<string, Handler>();
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const ctx = {
    i18n: { locale: "fr" },
    registerHandler: (id: string, handler: Handler) => void handlers.set(id, handler),
    emit: (event: string, payload: unknown) => void emitted.push({ event, payload }),
  } as unknown as PluginContext;
  const core = {
    locatorOf: (docId: string) => docId,
    mcl: {
      runCommand: async (_locator: string, command: { schema: string; filters: { id: string } }) => ({
        after: (rows[command.schema] ?? []).filter((row) => row["id"] === command.filters.id),
      }),
    },
  } as unknown as CorePluginApi;
  registerGraphTextEdit(ctx, core, {
    docOf: () => "doc",
    nodes: () => [],
    edges: () => [],
    lanes: () => [],
    annotations: () => [],
    ...sources,
  });
  return { emitted, run: async (id: string, payload: Record<string, unknown>) => void (await handlers.get(id)!({ payload })) };
}

test("a text is merged into a name for the current language and keeps the others", () => {
  expect(withText({ en: "Plant", de: "Werk" }, "fr", "Usine")).toEqual({ en: "Plant", de: "Werk", fr: "Usine" });
  expect(withText({ fr: "Ancien" }, "fr", "Nouveau")).toEqual({ fr: "Nouveau" });
  expect(withText("Plain", "fr", "Usine")).toEqual({ fr: "Usine" });
  expect(withText(undefined, "fr", "Usine")).toEqual({ fr: "Usine" });
});

test("renaming an actor node writes its name for the current language", async () => {
  const { run, emitted } = setup(
    { "scflow.actor": [{ id: "a1", name: { en: "Plant" } }] },
    { nodes: () => [{ id: "n1", kind: "actor", actorId: "a1" } as never] },
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "  Usine  " });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "actor", rowId: "a1", key: "name", value: { en: "Plant", fr: "Usine" } } }]);
});

test("an empty text, an item node and a transformation node are not renamed", async () => {
  const { run, emitted } = setup(
    { "scflow.actor": [{ id: "a1", name: { en: "Plant" } }] },
    { nodes: () => [{ id: "n1", kind: "actor", actorId: "a1" }, { id: "n2", kind: "item_at_actor", itemAtActorId: "h1" }, { id: "n3", kind: "transformation", transformationId: "t1" }] as never },
  );
  await run("scflow/graph.node.text", { nodeId: "n1", text: "   " });
  await run("scflow/graph.node.text", { nodeId: "n2", text: "Palette" });
  await run("scflow/graph.node.text", { nodeId: "n3", text: "Assemblage" });
  expect(emitted).toEqual([]);
});

test("only a transformation edge is renamed; flows, groups and legs are not", async () => {
  const { run, emitted } = setup(
    { "scflow.transformation": [{ id: "t1", name: { en: "Assembly" } }] },
    { edges: () => [{ id: "e1", kind: "transformation", transformationId: "t1" }, { id: "e2", kind: "flow", flowId: "f1" }, { id: "e3", kind: "flow_group" }, { id: "e4", kind: "route_leg" }] as never },
  );
  for (const edgeId of ["e1", "e2", "e3", "e4"]) await run("scflow/graph.edge.text", { edgeId, text: "Montage" });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "transformation", rowId: "t1", key: "name", value: { en: "Assembly", fr: "Montage" } } }]);
});

test("a lane renames its scope, unless the lane has a label of its own", async () => {
  const lanes = () => [{ id: "l1", scopeId: "s1" }, { id: "l2", scopeId: "s2" }] as never;
  const { run, emitted } = setup(
    {
      "scflow.scope": [{ id: "s1", name: { en: "Europe" } }, { id: "s2", name: { en: "Asia" } }],
      "graph.graph_lane": [{ id: "l1" }, { id: "l2", label: { en: "Custom" } }],
    },
    { lanes },
  );
  await run("scflow/graph.lane.text", { laneId: "l1", text: "Europe du Nord" });
  await run("scflow/graph.lane.text", { laneId: "l2", text: "Asie" });
  expect(emitted).toEqual([{ event: "core-plugin/row.update", payload: { docId: "doc", schema: "scope", rowId: "s1", key: "name", value: { en: "Europe", fr: "Europe du Nord" } } }]);
});

test("a note is updated for the current language only, and never emptied", async () => {
  const { run, emitted } = setup({}, { annotations: () => [{ id: "an1", noteId: "note1" }] as never });
  await run("scflow/graph.annotation.text", { annotationId: "an1", text: "À vérifier" });
  await run("scflow/graph.annotation.text", { annotationId: "an1", text: "  " });
  expect(emitted).toEqual([{ event: "scflow/notes.update", payload: { docId: "doc", note: "note1", content: { fr: "À vérifier" } } }]);
});
