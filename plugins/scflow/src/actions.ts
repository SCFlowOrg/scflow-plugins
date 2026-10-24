/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import type { ScflowAction } from "@scfloworg/scflow-core";
import { addCreatedToGraph, findGraph, snapshotModel } from "scflow-graph-core";

/**
 * Wrap the model actions so actors and flows they create also land in the
 * document's graph, inside the same transaction (one undo step).
 */
export function withGraphFollowUp(actions: readonly ScflowAction[]): ScflowAction[] {
  return actions.map((action) => ({
    ...action,
    async execute(mcl, locator, params) {
      const before = await snapshotModel(mcl, locator);
      const result = await action.execute(mcl, locator, params);
      const graphId = await findGraph(mcl, locator);
      if (graphId) await addCreatedToGraph(mcl, locator, graphId, before);
      return result;
    },
  }));
}
