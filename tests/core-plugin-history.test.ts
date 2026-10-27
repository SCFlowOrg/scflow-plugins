import { expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "@scfloworg/scflow-core";
import { stackSafeHistory } from "../plugins/core-plugin/src/history";

test("two edits can be undone twice then redone twice", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument(SCHEMAS as never);
  const history = stackSafeHistory(runtime);
  const names = async () => ((await mcl.runCommand(locator, { kind: "query", schema: "actor_type" } as never)).after as any[]).map((t) => t.display_name.en).sort();
  const step = async (work: () => Promise<unknown>) => {
    await history.begin(docId, "step");
    await work();
    const { delta } = await history.prepare(docId);
    await history.commit(docId);
    return delta;
  };
  const create = (n: string) => () => mcl.runCommand(locator, { kind: "create", schema: "actor_type", input: { display_name: { en: n }, domains: ["physical"] } } as never);

  const undo: unknown[] = [await step(create("A")), await step(create("B"))];
  const redo: unknown[] = [];
  redo.push(await step(() => history.revert(docId, undo.pop() as never)));
  expect(await names()).toEqual(["A"]);
  redo.push(await step(() => history.revert(docId, undo.pop() as never)));
  expect(await names()).toEqual([]);
  undo.push(await step(() => history.revert(docId, redo.pop() as never)));
  undo.push(await step(() => history.revert(docId, redo.pop() as never)));
  expect(await names()).toEqual(["A", "B"]);
});
