import { describe, expect, test } from "bun:test";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SAMPLE_SCHEMAS, addTask, listTasks, removeTasks, updateTask } from "core-sample-core";

describe("core-sample-core", () => {
  test("create, edit and delete tasks through injected MclAccess", async () => {
    const { mcl, locator } = await createTestDocument(SAMPLE_SCHEMAS);
    const t = await addTask(mcl, locator, { title: "Ship" });
    await updateTask(mcl, locator, t.id, { done: true });
    expect(await listTasks(mcl, locator)).toEqual([{ id: t.id, title: "Ship", done: true }]);
    await removeTasks(mcl, locator, [t.id]);
    expect(await listTasks(mcl, locator)).toEqual([]);
  });
});
