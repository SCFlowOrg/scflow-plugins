/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import type { ScflowAction } from "@scfloworg/scflow-core";
import { type FlowDirection, addCreatedToGraph, ensureGraph, findGraph, snapshotModel } from "scflow-graph-core";

/**
 * Wrap model actions so scopes, actors, flows and newly held items also land in the
 * document's graph, inside the same transaction (one undo step). A document
 * without a graph yet (a new document) gets one as soon as something is created.
 */
export function withGraphFollowUp(actions: readonly ScflowAction[], graphName = "Graph", orientation: () => FlowDirection = () => "left-to-right", viewKeyOf: (locator: string) => string | undefined = () => undefined): ScflowAction[] {
  return actions.map((action) => ({
    ...action,
    async execute(mcl, locator, params) {
      const viewKey = viewKeyOf(locator);
      const before = await snapshotModel(mcl, locator);
      const result = await action.execute(mcl, locator, params);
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
