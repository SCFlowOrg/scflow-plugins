/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import { type FlowDirection, type ModelSnapshot, addCreatedToGraph, arrangeGroupedLanes, ensureGraph, executeModelAction, findGraph, regroupedSince, snapshotModel } from "scflow-graph-core";
import type { MclAccess } from "@scfloworg/core";
import type { HostActionContext, ImportFollowUp } from "document-runtime-core";

/** An action as its manifest declares it. */
export interface DeclaredAction {
  id: string;
  title: string;
  description?: unknown;
  parameters?: unknown;
  kind?: unknown;
  exposure?: unknown;
  run?: unknown;
  /** Its wrapper also runs for an edit of a table or of the property panel. */
  followsEdits?: boolean;
}

export type FollowedAction = DeclaredAction & {
  execute(mcl: MclAccess, locator: string, params: Record<string, unknown>, context?: HostActionContext): Promise<unknown>;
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

/**
 * What the graphs follow of the changes since `before`: the lanes of a scope
 * whose group or position changed are laid with their group in every graph, and
 * what was created is shown in the graph of the active view. Writes nothing when
 * neither happened.
 */
async function showCreated(mcl: MclAccess, locator: string, before: ModelSnapshot, target: GraphTarget): Promise<void> {
  const after = await snapshotModel(mcl, locator);
  const regrouped = regroupedSince(before, after);
  if (regrouped.changed.length && await findGraph(mcl, locator)) await arrangeGroupedLanes(mcl, locator, regrouped.joined);
  if (!createdSince(before, after)) return;
  const viewKey = target.viewKeyOf?.(locator);
  const graphId = (await findGraph(mcl, locator, viewKey)) ?? (await ensureGraph(mcl, locator, target.graphName ?? "Graph", target.orientation?.() ?? "left-to-right", viewKey));
  await addCreatedToGraph(mcl, locator, graphId, before);
}

/**
 * The generated actions the graphs follow too: the property panel, the tables and the assistants change the
 * lane group of a scope with this one (the group lives in the graph facet of the scope), which no manifest declares.
 */
const GENERATED_FOLLOWED: readonly DeclaredAction[] = [{ id: "graph/update_graph_lane_style", title: "Update lane style", followsEdits: true }];

/**
 * Wrap model actions so scopes, actors, flows, transformations and newly held items also land in the
 * document's graph, and the lanes of a regrouped scope follow, inside the same transaction (one undo step). A document
 * without a graph yet (a new document) gets one as soon as something is created.
 */
export function withGraphFollowUp(actions: readonly DeclaredAction[], graphName = "Graph", orientation: () => FlowDirection = () => "left-to-right", viewKeyOf: (locator: string) => string | undefined = () => undefined): FollowedAction[] {
  const target: GraphTarget = { graphName, orientation, viewKeyOf };
  /** The model before the first step of a transaction of the framework, by document, until its end. */
  const beforeBatch = new Map<string, ModelSnapshot>();
  const followed = [...actions, ...GENERATED_FOLLOWED.filter((generated) => !actions.some((action) => action.id === generated.id))];
  return followed.map(({ run: _run, ...action }) => ({
    ...action,
    async execute(mcl, locator, params, context) {
      // In a batch, the first step records the model and the transaction shows everything once, at its end.
      const first = context?.atEnd(`graph-follow-up:${locator}`, async () => {
        const recorded = beforeBatch.get(locator);
        beforeBatch.delete(locator);
        if (recorded) await showCreated(mcl, locator, recorded, target);
      });
      if (first) beforeBatch.set(locator, await snapshotModel(mcl, locator));
      if (context?.inFramework) return executeModelAction(mcl, locator, action.id, params);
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
