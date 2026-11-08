import type { MclAccess } from "@scfloworg/core";

/** The access of a document runtime, which also runs the actions of its modules. */
interface ActionRunner extends MclAccess {
  runAction(locator: string, id: string, params: unknown): Promise<unknown>;
}

/** Runs a business action by id, inside the transaction owned by the UI gesture. */
export async function executeModelAction<T = Record<string, unknown>>(
  mcl: MclAccess,
  locator: string,
  id: string,
  params: Record<string, unknown>,
): Promise<T> {
  return await (mcl as ActionRunner).runAction(locator, id, params) as T;
}
