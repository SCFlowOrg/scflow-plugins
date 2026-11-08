import type { MclAccess } from "@scfloworg/core";
import { runRecords } from "./modelActions";
import { refId } from "./index";

type Row = Record<string, unknown>;
async function rows(mcl: MclAccess, locator: string, schema: string, filters?: Record<string, unknown>): Promise<Row[]> {
  return (await mcl.runCommand(locator, { kind: "query", schema, ...(filters ? { filters } : {}) } as never)).after as Row[];
}

/** Context is presentation only; deleting its actor restores an unrestricted view. */
export async function graphContext(mcl: MclAccess, locator: string, graphId: string) {
  const [graph] = await rows(mcl, locator, "graph.flow_graph", { id: graphId });
  return { actorId: refId(graph?.context_actor), showExternal: graph?.show_external === true };
}

export function actorDescendants(actors: Row[], root: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const actor of actors) {
    const parent = refId(actor.parent_actor);
    if (parent) children.set(parent, [...(children.get(parent) ?? []), String(actor.id)]);
  }
  const result = new Set<string>();
  const pending = [root];
  while (pending.length) {
    const id = pending.pop();
    if (!id || result.has(id)) continue;
    result.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return result;
}

/** Closest actor/ancestor scope with a lane in this graph; never changes business scope. */
export function nearestScopeLane(actorId: string, actors: Map<string, Row>, lanes: Map<string, string>): string | undefined {
  const seen = new Set<string>();
  let id: string | undefined = actorId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const actor = actors.get(id);
    const scope = refId(actor?.scope);
    const lane = scope ? lanes.get(scope) : undefined;
    if (lane) return lane;
    id = refId(actor?.parent_actor);
  }
  return undefined;
}

/** Entity and scope palettes use this per-graph mask; type palettes stay unrestricted. */
export async function graphPaletteContext(mcl: MclAccess, locator: string, graphId: string) {
  const context = await graphContext(mcl, locator, graphId);
  const actors = await rows(mcl, locator, "scflow.actor");
  if (!context.actorId || !actors.some((actor) => String(actor.id) === context.actorId)) return undefined;
  const internal = actorDescendants(actors, context.actorId);
  const allowed = new Set(internal);
  const flows = context.showExternal ? await rows(mcl, locator, "scflow.flow") : [];
  for (const flow of flows) {
    const source = refId(flow.source), target = refId(flow.destination);
    if (source && target && internal.has(source) !== internal.has(target)) {
      allowed.add(source); allowed.add(target);
    }
  }
  const held = await rows(mcl, locator, "scflow.item_at_actor");
  const items = new Set(held.filter((h) => allowed.has(refId(h.actor) ?? "")).flatMap((h) => {
    const item = refId(h.item); return item ? [item] : [];
  }));
  const scopes = new Set<string>();
  const byId = new Map(actors.map((a) => [String(a.id), a]));
  for (const actorId of allowed) {
    const seen = new Set<string>();
    let id: string | undefined = actorId;
    while (id && !seen.has(id)) {
      seen.add(id);
      const actor = byId.get(id);
      const scope = refId(actor?.scope);
      if (scope) scopes.add(scope);
      id = refId(actor?.parent_actor);
    }
  }
  allowed.delete(context.actorId);
  return { actors: allowed, items, scopes, internal };
}

export async function setGraphContext(mcl: MclAccess, locator: string, graphId: string, actorId: string | null, showExternal: boolean) {
  if (actorId && !(await rows(mcl, locator, "scflow.actor", { id: actorId })).length) throw new Error("Graph context actor does not exist");
  await runRecords(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { context_actor: actorId, show_external: showExternal } });
}