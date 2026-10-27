/**
 * Adapts core's delta/revert contract to the framework's undo/redo stack.
 *
 * Core stamps every delta with the dataset versions right after its transaction
 * and `revert` refuses a delta whose versions differ from the current ones
 * (`stale_delta`). A revert is itself a change and bumps `data_minor_version`,
 * so after one undo every older delta in the framework stack is "stale" and a
 * second consecutive undo fails. The framework's LIFO stack already guarantees
 * the data is in the state each delta expects, so the adapter rebases the
 * delta's versions onto the dataset's current ones before reverting.
 */
import type { CoreRuntime } from "@scfloworg/core-plugin-core";

const VERSION_FIELDS = ["model_major_version", "model_minor_version", "data_major_version", "data_minor_version"] as const;

type History = CoreRuntime["history"];

export function stackSafeHistory(runtime: CoreRuntime): History {
  const base = runtime.history;
  return {
    ...base,
    async revert(docId: string, delta: unknown) {
      return base.revert(docId, await rebase(runtime, docId, delta) as never);
    },
  } as History;
}

async function rebase(runtime: CoreRuntime, docId: string, delta: unknown): Promise<unknown> {
  if (!delta || typeof delta !== "object" || !("versions" in delta)) return delta;
  const info = (await runtime.session.queryDataset(runtime.locatorOf(docId))) as Record<string, unknown> | null;
  if (!info) return delta;
  const versions = { ...((delta as { versions: Record<string, unknown> }).versions) };
  for (const field of VERSION_FIELDS) {
    if (typeof info[field] === "number") versions[field] = info[field];
  }
  return { ...(delta as object), versions };
}
