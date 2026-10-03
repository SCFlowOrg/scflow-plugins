/**
 * Business logic of the sample task list. Works only through an injected
 * `MclAccess` + locator: no document, no kernel, no copy of core.
 */
import type { MclAccess } from "@scfloworg/core";

export const SAMPLE_SCHEMAS = {
  schemas: [
    {
      name: "sample_task",
      is_root: true,
      properties: [
        { name: "title", type: "string", default_value: "" },
        { name: "done", type: "boolean", default_value: false },
      ],
    },
  ],
};

export interface SampleTask {
  id: string;
  title: string;
  done: boolean;
}

function toTask(value: unknown): SampleTask {
  const v = value as Record<string, unknown>;
  return { id: String(v.id), title: String(v.title ?? ""), done: Boolean(v.done) };
}

export async function listTasks(mcl: MclAccess, locator: string): Promise<SampleTask[]> {
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "sample_task" } as never);
  return (after as unknown[]).map(toTask);
}

export async function addTask(mcl: MclAccess, locator: string, values: Partial<SampleTask> = {}): Promise<SampleTask> {
  const input: Record<string, unknown> = {};
  if (values.title !== undefined) input.title = values.title;
  if (values.done !== undefined) input.done = Boolean(values.done);
  const { after } = await mcl.runCommand(locator, { kind: "create", schema: "sample_task", input } as never);
  return toTask((after as unknown[])[0]);
}

export async function updateTask(
  mcl: MclAccess,
  locator: string,
  id: string,
  changes: Partial<Omit<SampleTask, "id">>,
): Promise<void> {
  await mcl.runCommand(locator, { kind: "update", schema: "sample_task", filters: { id }, input: changes } as never);
}

export async function removeTasks(mcl: MclAccess, locator: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await mcl.runCommand(locator, {
    kind: "delete",
    schema: "sample_task",
    filters: { or: ids.map((id) => ({ id })) },
  } as never);
}
