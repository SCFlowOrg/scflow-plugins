import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { registerGraphSections } from "../plugins/scflow/src/graphSections";
import { createFold } from "../plugins/scflow/src/panelFold";

test("the panel of an actor with content shows or hides it on the graph", async () => {
  const forms: any[] = [];
  const handlers = new Map<string, (event: any) => void>();
  const emitted: Array<[string, unknown]> = [];
  const context = { docId: "doc", graphNodeIds: ["n1"] };
  let listener = () => {};
  let nodes: any[] = [{ id: "n1", kind: "actor", actorId: "a1", hasContent: true }, { id: "c1", parentId: "n1" }];
  const ctx = {
    ui: { registerPropertyForm: (form: any) => { forms.push(form); return () => void forms.splice(forms.indexOf(form), 1); } },
    selection: { currentAll: { get: () => [{ kind: "core-plugin:actor", ids: ["a1"], context }], subscribe: () => () => {} } },
    i18n: { key: (key: string) => key },
    registerHandler: (name: string, handler: (event: any) => void) => handlers.set(name, handler),
    emit: (event: string, payload: unknown) => void emitted.push([event, payload]),
  } as unknown as PluginContext;
  const fold = createFold();
  registerGraphSections(ctx, {} as never, { subscribe: (l) => { listener = l; return () => {}; }, nodesOf: () => nodes }, fold);
  const rows = () => forms[0].values.get({ selection: { context } });
  // The text size is one of the details of the actor, folded until asked.
  expect(forms[0].fields.map((f: any) => f.key)).toEqual(["content_shown"]);
  fold.set("actor", true);
  expect(forms[0].fields.map((f: any) => f.key)).toEqual(["content_shown", "font_size"]);
  expect(rows()).toEqual([{ id: "n1", font_size: undefined, content_shown: true }]);
  handlers.get("scflow/graph.look.set")!({ payload: { key: "content_shown", value: false, context } });
  expect(emitted).toEqual([["scflow/graph.content.hide", { context }]]);
  nodes = [{ id: "n1", kind: "actor", actorId: "a1" }];
  listener();
  expect(forms[0].fields.map((f: any) => f.key)).toEqual(["font_size"]);
  // An actor with no content has no section until its details are asked.
  fold.set("actor", false);
  expect(forms).toEqual([]);
});
