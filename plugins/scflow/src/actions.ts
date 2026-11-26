/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import { type FlowDirection, type ModelSnapshot, addCreatedToGraph, ensureGraph, executeModelAction, findGraph, snapshotModel } from "scflow-graph-core";
import type { MclAccess } from "@scfloworg/core";
import type { ImportFollowUp } from "document-runtime-core";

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

/** Whether the model holds something the graph may show that `before` did not. */
function createdSince(before: ModelSnapshot, after: ModelSnapshot): boolean {
  return (["scopes", "actors", "flows", "heldItems", "conversions", "transformations"] as const).some((kind) =>
    [...after[kind]].some((id) => !before[kind].has(id)));
}

/** Where a follow-up shows what it created: the graph of the active view, created when it does not exist yet. */
export interface GraphTarget {
  graphName?: string;
  orientation?: () => FlowDirection;
  viewKeyOf?: (locator: string) => string | undefined;
}

/** Shows in the graph what was created since `before`; does nothing when nothing was. */
async function showCreated(mcl: MclAccess, locator: string, before: ModelSnapshot, target: GraphTarget): Promise<void> {
  if (!createdSince(before, await snapshotModel(mcl, locator))) return;
  const viewKey = target.viewKeyOf?.(locator);
  const graphId = (await findGraph(mcl, locator, viewKey)) ?? (await ensureGraph(mcl, locator, target.graphName ?? "Graph", target.orientation?.() ?? "left-to-right", viewKey));
  await addCreatedToGraph(mcl, locator, graphId, before);
}

/**
 * Wrap model actions so scopes, actors, flows, transformations and newly held items also land in the
 * document's graph, inside the same transaction (one undo step). A document
 * without a graph yet (a new document) gets one as soon as something is created.
 */
export function withGraphFollowUp(actions: readonly DeclaredAction[], graphName = "Graph", orientation: () => FlowDirection = () => "left-to-right", viewKeyOf: (locator: string) => string | undefined = () => undefined): FollowedAction[] {
  const target: GraphTarget = { graphName, orientation, viewKeyOf };
  return actions.map(({ run: _run, ...action }) => ({
    ...action,
    async execute(mcl, locator, params) {
      const before = await snapshotModel(mcl, locator);
      const result = await executeModelAction(mcl, locator, action.id, params);
      await showCreated(mcl, locator, before, target);
      return result;
    },
  }));
}

/**
 * The follow-up of a spreadsheet import: what the import created is shown in the graph of the active
 * view, in the transaction of the import. A refused import writes nothing, so nothing is shown.
 */
export function graphImportFollowUp(target: GraphTarget): ImportFollowUp {
  return async ({ mcl, locator }, importing) => {
    const before = await snapshotModel(mcl as unknown as MclAccess, locator);
    const report = await importing();
    if (report.ok) await showCreated(mcl as unknown as MclAccess, locator, before, target);
    return report;
  };
}
