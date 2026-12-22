/**
 * The commands that go with the pages of a graph: which scope a command opens and how its tab is titled, the
 * interior of an actor, where a drop of an actor moves it, and the creations that need a page. Nothing here opens a
 * tab or creates a graph by itself: a page opens only on the command "Open".
 */
import { NODE_SIZE } from "./placement";
import type { MclAccess } from "@scfloworg/core";
import { executeModelAction, runRecords as run } from "./modelActions";
import { pick, refId, type GraphNodeView } from "./index";
import { isGlobalScope } from "./hierarchy";
import { graphScopeOf } from "./context";
import { showEntities } from "./content";

type Row = Record<string, unknown>;

/** The message of a gesture on a scope node, which has no held item to end a flow. */
export const SCOPE_NODE_FLOW_REFUSAL = "Open the scope to link its actors";

/** The message of an item dropped on a page that has no owner to hold it. */
export const NO_OWNER_REFUSAL = "Only the page of an interior can hold an item at its owner: open the interior of an actor";

/**
 * The name of a scope with the places that hold it, such as `France / Lyon`: the interior of an actor is named by
 * its actor, a lane by its own name, and the global scope is left out.
 */
export async function qualifiedScopeName(mcl: MclAccess, locator: string, scopeId: string, language: string): Promise<string> {
  const [scopes, actors] = await Promise.all([run(mcl, locator, { kind: "query", schema: "scflow.scope" }), run(mcl, locator, { kind: "query", schema: "scflow.actor" })]);
  const scopeById = new Map(scopes.map((s) => [String(s.id), s]));
  const actorById = new Map(actors.map((a) => [String(a.id), a]));
  const names: string[] = [];
  const seen = new Set<string>();
  for (let id: string | undefined = scopeId; id && !seen.has(id); ) {
    seen.add(id);
    const scope = scopeById.get(id);
    if (!scope || isGlobalScope(scope)) break;
    const owner = refId(scope.owner_actor);
    names.unshift(pick(owner ? actorById.get(owner)?.name : scope.name, language));
    id = owner ? refId(actorById.get(owner)?.scope) : refId(scope.parent_scope);
  }
  return names.filter(Boolean).join(" / ");
}

/** The view key of the first graph of a scope, when it has one: opening a page that exists gives it the focus. */
export async function viewKeyOfScope(mcl: MclAccess, locator: string, scopeId: string): Promise<string | undefined> {
  const graphs = await run(mcl, locator, { kind: "query", schema: "graph.flow_graph" });
  const found = graphs.find((graph) => refId(graph.scope) === scopeId && typeof graph.view_key === "string" && graph.view_key);
  return found ? String(found.view_key) : undefined;
}

/**
 * The scope a command "Open" shows for an actor, a lane header or a scope node: the scope itself, or the interior
 * of the actor. Undefined for an actor that has no interior: the command is not offered there.
 */
export async function scopeToOpen(mcl: MclAccess, locator: string, target: { actor?: string; scope?: string }): Promise<string | undefined> {
  if (target.scope) return target.scope;
  if (!target.actor) return undefined;
  const [interior] = await run(mcl, locator, { kind: "query", schema: "scflow.scope", filters: { owner_actor: target.actor } });
  return interior ? String(interior.id) : undefined;
}

/**
 * Creates the interior of an actor, named after it, and opens nothing. An actor that has one keeps it. No graph
 * changes: the actor stays the node it was.
 */
export async function createInterior(mcl: MclAccess, locator: string, actorId: string): Promise<string> {
  const [actor] = await run(mcl, locator, { kind: "query", schema: "scflow.actor", filters: { id: actorId } });
  if (!actor) throw new Error("this actor does not exist");
  const existing = await scopeToOpen(mcl, locator, { actor: actorId });
  if (existing) return existing;
  const created = await executeModelAction<Row>(mcl, locator, "scflow/create_scope", { name: actor.name, owner_actor: actorId });
  return String(created.id);
}

/**
 * The scope an actor dropped on a node goes into: the scope of a scope node, the interior of an actor that has one.
 * Undefined for any other node, where the drop places the actor beside it.
 */
export async function scopeOfDropTarget(mcl: MclAccess, locator: string, nodes: readonly GraphNodeView[], targetNodeId: string | undefined): Promise<string | undefined> {
  const node = nodes.find((n) => n.id === targetNodeId);
  if (!node) return undefined;
  if (node.kind === "scope") return node.scopeId;
  return node.kind === "actor" && node.actorId ? scopeToOpen(mcl, locator, { actor: node.actorId }) : undefined;
}

/**
 * The actor or scope node under a point where a node was released: the move event of the graph names no drop
 * target, so it is found from the positions, which are node middles.
 */
export function nodeUnder(nodes: readonly GraphNodeView[], draggedId: string, at: { x: number; y: number }): GraphNodeView | undefined {
  return nodes.find((n) => n.id !== draggedId && (n.kind === "actor" || n.kind === "scope")
    && Math.abs(n.x - at.x) <= (n.width ?? NODE_SIZE.width) / 2 && Math.abs(n.y - at.y) <= (n.height ?? NODE_SIZE.height) / 2);
}

/**
 * Moves actors into a scope. The model refuses a move that makes a flow, or a leg of a route, leave its level
 * (`flow_stays_in_level`, the legs checked by `scflow/update_actor`): the graph does not repeat that rule, so the
 * refusal reaches the person as the model words it. The actors move one by one and stop at the first refusal.
 */
export async function moveActorsIntoScope(mcl: MclAccess, locator: string, actorIds: readonly string[], scopeId: string): Promise<void> {
  for (const id of actorIds) await executeModelAction(mcl, locator, "scflow/update_actor", { id, scope: scopeId });
}

/**
 * An item dropped on the page of an interior, outside every actor, is held at the owner of the interior and shown
 * on the page. The page of the global scope or of a lane has no owner: the drop is refused.
 */
export async function holdItemsAtOwner(mcl: MclAccess, locator: string, graphId: string, itemIds: readonly string[]): Promise<string[]> {
  const { ownerActorId } = await graphScopeOf(mcl, locator, graphId);
  if (!ownerActorId) throw new Error(NO_OWNER_REFUSAL);
  const held = await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor", filters: { actor: ownerActorId } });
  for (const itemId of itemIds) {
    if (!held.some((row) => refId(row.item) === itemId)) await executeModelAction(mcl, locator, "scflow/hold_item", { actor: ownerActorId, item: itemId });
  }
  return showEntities(mcl, locator, graphId, { items: itemIds.map((item) => ({ actor: ownerActorId, item })) });
}
