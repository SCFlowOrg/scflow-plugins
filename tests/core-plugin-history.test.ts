import { expect, test } from "bun:test";
import { createTestDocument } from "./helpers/runtime";
import { SCHEMAS } from "@scfloworg/module-scflow-core";
import { writeRecords } from "./helpers/records";

test("two edits can be undone twice then redone twice", async () => {
  const { runtime, mcl, locator, docId } = await createTestDocument(SCHEMAS as never);
  const history = runtime.history;
  const names = async () => ((await mcl.runCommand(locator, { kind: "query", schema: "scflow.actor_type" } as never)).after as any[]).map((t) => t.display_name.en).sort();
  const step = async (work: () => Promise<unknown>) => {
    await history.begin(docId, "step");
    await work();
    const { delta } = await history.prepare(docId);
    await history.commit(docId);
    return delta;
  };
  const create = (n: string) => () => writeRecords(mcl, locator, { kind: "create", schema: "scflow.actor_type", input: { display_name: { en: n }, domains: ["physical"] } } as never);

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
