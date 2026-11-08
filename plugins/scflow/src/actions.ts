/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import { type FlowDirection, addCreatedToGraph, ensureGraph, executeModelAction, findGraph, snapshotModel } from "scflow-graph-core";
import type { MclAccess } from "@scfloworg/core";

/** An action as its manifest declares it. */
export interface DeclaredAction {
  id: string;
  title: string;
  description?: unknown;
  parameters?: unknown;
  kind?: unknown;
  exposure?: unknown;
  run?: unknown;
}

export type FollowedAction = DeclaredAction & {
  execute(mcl: MclAccess, locator: string, params: Record<string, unknown>): Promise<unknown>;
};

/**
 * Wrap model actions so scopes, actors, flows and newly held items also land in the
 * document's graph, inside the same transaction (one undo step). A document
 * without a graph yet (a new document) gets one as soon as something is created.
 */
export function withGraphFollowUp(actions: readonly DeclaredAction[], graphName = "Graph", orientation: () => FlowDirection = () => "left-to-right", viewKeyOf: (locator: string) => string | undefined = () => undefined): FollowedAction[] {
  return actions.map(({ run: _run, ...action }) => ({
    ...action,
    async execute(mcl, locator, params) {
      const viewKey = viewKeyOf(locator);
      const before = await snapshotModel(mcl, locator);
      const result = await executeModelAction(mcl, locator, action.id, params);
      const after = await snapshotModel(mcl, locator);
      const created =
        [...after.scopes].some((id) => !before.scopes.has(id)) ||
        [...after.actors].some((id) => !before.actors.has(id)) || [...after.flows].some((id) => !before.flows.has(id)) ||
        [...after.heldItems].some((id) => !before.heldItems.has(id)) ||
        [...after.conversions].some((id) => !before.conversions.has(id));
      if (created) {
        const graphId = (await findGraph(mcl, locator, viewKey)) ?? (await ensureGraph(mcl, locator, graphName, orientation(), viewKey));
        await addCreatedToGraph(mcl, locator, graphId, before);
      }
      return result;
    },
  }));
}
