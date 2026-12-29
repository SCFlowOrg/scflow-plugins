/** SCFLOW model actions as registered on core-plugin (kernel-free, unit-testable). */
import { type FlowDirection, type ModelSnapshot, addCreatedToGraph, ensureGraph, executeModelAction, findGraph, isGraphEmpty, snapshotModel } from "scflow-graph-core";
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
  return (["scopes", "actors", "flows", "lines", "heldItems", "transformations"] as const).some((kind) =>
    [...after[kind]].some((id) => !before[kind].has(id)));
}

/** Where a follow-up shows what it created: the graph of the active view, created when it does not exist yet. */
export interface GraphTarget {
  graphName?: string;
  orientation?: () => FlowDirection;
  viewKeyOf?: (locator: string) => string | undefined;
  /** Told when the plan of an import failed before anything was written: the import stays, its elements unplaced. */
  onPlaceFailed?: (error: unknown) => void;
  /** Told the actor whose inside an assistant changed last, to show its graph once the change is saved. */
  onActorInside?: (locator: string, actorId: string) => void;
}

/**
 * What the graphs follow of the changes since `before`: what was created is shown in the graph of the active
 * view. Writes nothing when nothing was created.
 */
async function showCreated(mcl: MclAccess, locator: string, before: ModelSnapshot, target: GraphTarget, assistant = false): Promise<void> {
  const after = await snapshotModel(mcl, locator);
  if (!createdSince(before, after)) return;
  const viewKey = target.viewKeyOf?.(locator);
  const graphId = (await findGraph(mcl, locator, viewKey)) ?? (await ensureGraph(mcl, locator, target.graphName ?? "Graph", target.orientation?.() ?? "left-to-right", viewKey));
  // An assistant leaves the network at one level: what it adds inside an actor is read on the graph of that actor.
  await addCreatedToGraph(mcl, locator, graphId, before, { keepClosed: assistant });
  const actorId = assistant && target.onActorInside ? await lastActorInside(mcl, locator, before, after) : undefined;
  if (actorId) target.onActorInside!(locator, actorId);
}

/** The actor that got the last new transformation or transformation line since `before`; a route is not one. */
async function lastActorInside(mcl: MclAccess, locator: string, before: ModelSnapshot, after: ModelSnapshot): Promise<string | undefined> {
  const rows = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema: `scflow.${schema}` } as never)).after as Record<string, unknown>[];
  const idOf = (value: unknown) => String((value as { id?: unknown } | null)?.id ?? value);
  const transformations = await rows("transformation");
  const changed = new Set([
    ...transformations.filter((row) => !before.transformations.has(String(row.id))).map((row) => String(row.id)),
    // The key of a line ends with its transformation (`ModelSnapshot.lines`).
    ...[...after.lines].filter((line) => !before.lines.has(line)).map((line) => line.slice(line.indexOf(":") + 1)),
  ]);
  const actors = new Set((await rows("actor")).map((row) => String(row.id)));
  return transformations.filter((row) => changed.has(String(row.id))).map((row) => idOf(row.holder)).filter((id) => actors.has(id)).at(-1);
}

/**
 * The actions the graphs follow: those of the business model, and the looks an assistant gives the types in the same
 * batch. A look writes nothing to place, but run as a plain action of a module it would have the graph follow the
 * batch before its actors and flows are there.
 */
export const followsGraph = (action: DeclaredAction): boolean => action.id.startsWith("scflow/") || action.id.startsWith("graph/style_");

/**
 * Wrap model actions so scopes, actors, flows, transformations and newly held items also land in the
 * document's graph, inside the same transaction (one undo step). A document
 * without a graph yet (a new document) gets one as soon as something is created.
 */
export function withGraphFollowUp(actions: readonly DeclaredAction[], graphName = "Graph", orientation: () => FlowDirection = () => "left-to-right", viewKeyOf: (locator: string) => string | undefined = () => undefined, onActorInside?: GraphTarget["onActorInside"]): FollowedAction[] {
  const target: GraphTarget = { graphName, orientation, viewKeyOf, onActorInside };
  /** The model before the first step of a transaction of the framework, by document, until its end. */
  const beforeBatch = new Map<string, ModelSnapshot>();
  return actions.map(({ run: _run, ...action }) => ({
    ...action,
    async execute(mcl, locator, params, context) {
      // In a batch, the first step records the model and the transaction shows everything once, at its end.
      const first = context?.atEnd(`graph-follow-up:${locator}`, async () => {
        const recorded = beforeBatch.get(locator);
        beforeBatch.delete(locator);
        if (recorded) await showCreated(mcl, locator, recorded, target, context.assistant);
      });
      if (first) beforeBatch.set(locator, await snapshotModel(mcl, locator));
      if (context?.inFramework) return executeModelAction(mcl, locator, action.id, params);
      const before = await snapshotModel(mcl, locator);
      const result = await executeModelAction(mcl, locator, action.id, params);
      await showCreated(mcl, locator, before, target, context?.assistant);
      return result;
    },
  }));
}

/**
 * The follow-up of a spreadsheet import: what the import created is shown in the graph of the active
 * view, in the transaction of the import. A refused import writes nothing, so nothing is shown.
 */
export function graphImportFollowUp(target: GraphTarget): ImportFollowUp {
  const followUp: ImportFollowUp = async ({ mcl, locator }, importing) => {
    const access = mcl as unknown as MclAccess;
    const before = await snapshotModel(access, locator);
    const report = await importing();
    if (!report.ok) return report;
    // A failure of the plan, before the first write, leaves the import in place with its elements unplaced and a
    // warning; once a write was sent, the error goes up and cancels the whole transaction.
    let wrote = false;
    const watched: MclAccess = {
      ...access,
      runCommand: ((...args: Parameters<MclAccess["runCommand"]>) => {
        if ((args[1] as { kind?: string } | undefined)?.kind !== "query") wrote = true;
        return access.runCommand(...args);
      }) as MclAccess["runCommand"],
      runScript: ((...args: Parameters<MclAccess["runScript"]>) => {
        wrote = true;
        return access.runScript(...args);
      }) as MclAccess["runScript"],
    };
    try {
      await showCreated(watched, locator, before, target);
    } catch (error) {
      if (wrote || !target.onPlaceFailed) throw error;
      target.onPlaceFailed(error);
    }
    return report;
  };
  // Placing is proposed for a graph with nothing on it yet, and for a document that has no graph.
  followUp.suggested = async ({ mcl, locator }) => {
    const access = mcl as unknown as MclAccess;
    const graph = await findGraph(access, locator, target.viewKeyOf?.(locator));
    return !graph || isGraphEmpty(access, locator, graph);
  };
  return followUp;
}
