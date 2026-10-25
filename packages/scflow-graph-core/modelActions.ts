import type { MclAccess } from "@scfloworg/core";
import { ACTIONS } from "@scfloworg/scflow-core";

/** Execute domain logic inside the transaction owned by the UI gesture. */
export async function executeModelAction<T = Record<string, unknown>>(
  mcl: MclAccess,
  locator: string,
  id: string,
  params: Record<string, unknown>,
): Promise<T> {
  const action = ACTIONS.find((candidate) => candidate.id === id);
  if (!action) throw new Error(`SCFLOW model action "${id}" is unavailable`);
  return await action.execute(mcl, locator, params) as T;
}