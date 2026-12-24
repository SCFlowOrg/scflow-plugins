/**
 * The content of a graph: what is shown in it. Showing adds the nodes and lanes
 * of business entities and places them; hiding removes them. Neither changes the
 * business model.
 */
import type { MclAccess } from "@scfloworg/core";
import { graphGridOf, snapPoint } from "./grid";
import { LANE_GAP, NODE_GAP, NODE_SIZE, LANE_HEADER } from "./placement";
import { pageOf } from "./context";
import { arrangeGraph } from "./arrange";
import { addScopeLanes, laneOrientationOf, placeInGraph, refId, removeLanes, removeNodes } from "./index";
import { runRecords as run } from "./modelActions";
import { isGlobalScope } from "./hierarchy";
import type { NodeTarget } from "./targets";

type Row = Record<string, unknown>;

export interface HeldTarget {
  actor: string;
  item: string;
  /** `graph/hide` only: one of the nodes of the held item, from 1; every one of them when absent. */
  occurrence?: number;
}

/** The business entities a content action names. */
export interface ContentEntities {
  scopes?: string[];
  actors?: string[];
  items?: HeldTarget[];
  transformations?: string[];
}

const rowsOf = (mcl: MclAccess, locator: string, schema: string) => run(mcl, locator, { kind: "query", schema });
const graphNodes = (mcl: MclAccess, locator: string, graphId: string) => run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });

async function heldIdOf(mcl: MclAccess, locator: string, held: readonly Row[], target: HeldTarget): Promise<string> {
  const found = held.find((row) => refId(row.actor) === target.actor && refId(row.item) === target.item);
  if (!found) throw new Error("this actor does not hold this item: hold it first (scflow/hold_item)");
  return String(found.id);
}

/**
 * Adds entities to a graph and places them; what is there already stays where it
 * is. A held item or a transformation brings its actor. Returns the new nodes.
 */
export async function showEntities(mcl: MclAccess, locator: string, graphId: string, entities: ContentEntities): Promise<string[]> {
  const [actors, held, transformations, scopes] = await Promise.all(["scflow.actor", "scflow.item_at_actor", "scflow.transformation", "scflow.scope"].map((schema) => rowsOf(mcl, locator, schema))) as [Row[], Row[], Row[], Row[]];
  const heldIds = await Promise.all((entities.items ?? []).map((target) => heldIdOf(mcl, locator, held, target)));
  const transformationIds = entities.transformations ?? [];
  const owners = [
    ...(entities.items ?? []).map((target) => target.actor),
    ...transformationIds.flatMap((id) => refId(transformations.find((row) => row.id === id)?.actor) ?? []),
  ];
  const before = await graphNodes(mcl, locator, graphId);
  const shown = new Set(before.flatMap((node) => refId(node.actor) ?? []));
  // Showing what a closed actor holds opens it.
  const reopened = before.filter((node) => node.closed === true && owners.includes(refId(node.actor) ?? ""));
  for (const node of reopened) await run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: node.id }, input: { closed: false } });
  const wanted = [...new Set([...(entities.actors ?? []), ...owners])].filter((id) => !shown.has(id));
  // A scope just below a lane of the page is closed: it is drawn by a scope node, the others by a lane.
  const page = await pageOf(mcl, locator, graphId);
  const closed = (entities.scopes ?? []).filter((id) => page.lanes.has(refId(scopes.find((s) => s.id === id)?.parent_scope) ?? ""));
  await addScopeLanes(mcl, locator, graphId, (entities.scopes ?? []).filter((id) => !closed.includes(id)), await freeCorner(mcl, locator, graphId));
  await addScopeNodes(mcl, locator, graphId, closed);
  await placeInGraph(mcl, locator, graphId, { actors: wanted });
  await placeInGraph(mcl, locator, graphId, {
    held: held.filter((row) => heldIds.includes(String(row.id))),
    transformations: transformations.filter((row) => transformationIds.includes(String(row.id))),
    open: reopened.map((node) => refId(node.actor)!),
  });
  const old = new Set(before.map((node) => String(node.id)));
  return (await graphNodes(mcl, locator, graphId)).map((node) => String(node.id)).filter((id) => !old.has(id));
}

/**
 * Shows the content of its scope on a page: the lanes, the actors, the scope nodes and the held items of the owner.
 * A page that draws nothing is arranged; with `complete`, a page that draws something gets what it lacks, where the
 * placement puts it, and what is there stays where it is. Otherwise such a page keeps what the user chose. The page of
 * the global scope starts empty.
 */
export async function fillPage(mcl: MclAccess, locator: string, graphId: string, complete = false): Promise<void> {
  const [drawn, lanes] = await Promise.all([
    graphNodes(mcl, locator, graphId),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
  ]);
  const empty = !drawn.length && !lanes.length;
  if (!empty && !complete) return;
  const page = await pageOf(mcl, locator, graphId);
  const scopes = await rowsOf(mcl, locator, "scflow.scope");
  const own = scopes.find((scope) => scope.id === page.scopeId);
  if (!own || isGlobalScope(own)) return;
  const closed = scopes.filter((scope) => page.lanes.has(refId(scope.parent_scope) ?? "")).map((scope) => String(scope.id));
  const held = page.ownerActorId ? await run(mcl, locator, { kind: "query", schema: "scflow.item_at_actor", filters: { actor: page.ownerActorId } }) : [];
  const shownHeld = new Set(drawn.flatMap((node) => refId(node.item_at_actor) ?? []));
  const items = held.filter((row) => !shownHeld.has(String(row.id))).map((row) => ({ actor: page.ownerActorId!, item: refId(row.item)! }));
  // The transformations of the page's actors and of its owner: an actor the user closed stays closed.
  const closedActors = new Set(drawn.filter((node) => node.closed === true).map((node) => refId(node.actor)));
  const transformations = (await rowsOf(mcl, locator, "scflow.transformation"))
    .filter((row) => {
      const actor = refId(row.actor) ?? "";
      return (page.actors.has(actor) && !closedActors.has(actor)) || actor === page.ownerActorId;
    })
    .map((row) => String(row.id));
  const added = await showEntities(mcl, locator, graphId, { scopes: [...page.lanes.keys(), ...closed], actors: [...page.actors], items, transformations });
  if (empty && added.length) await arrangeGraph(mcl, locator, graphId);
}

/**
 * Creates the node of each closed scope that has none in the graph, in the lane of its container, below the nodes
 * already there; `arrange` places them with the others. A scope that is not closed on this page has no node.
 */
async function addScopeNodes(mcl: MclAccess, locator: string, graphId: string, scopeIds: readonly string[]): Promise<void> {
  if (!scopeIds.length) return;
  const [scopes, lanes, nodes, page] = await Promise.all([
    rowsOf(mcl, locator, "scflow.scope"),
    run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } }),
    graphNodes(mcl, locator, graphId),
    pageOf(mcl, locator, graphId),
  ]);
  const drawn = new Set(nodes.filter((node) => node.kind === "scope").map((node) => refId(node.scope)));
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  const laneOfContainer = new Map(lanes.map((lane) => [refId(lane.scope) ?? "", lane]));
  const added = new Map<string, number>();
  const inputs = [...new Set(scopeIds)].flatMap((id) => {
    const container = refId(scopes.find((s) => s.id === id)?.parent_scope);
    if (!container || !page.lanes.has(container) || drawn.has(id)) return [];
    const lane = laneOfContainer.get(container);
    const k = added.get(container) ?? 0;
    added.set(container, k + 1);
    const at = lane
      ? { x: Number(lane.x) + Number(lane.width) / 2, y: Number(lane.y) + LANE_HEADER + NODE_SIZE.height / 2 + NODE_GAP + k * (NODE_SIZE.height + NODE_GAP) }
      : { x: k * (NODE_SIZE.width + NODE_GAP), y: 0 };
    return [{ graph: graphId, kind: "scope", scope: id, ...snapPoint(at, snapGrid) }];
  });
  if (inputs.length) await run(mcl, locator, { kind: "create", schema: "graph.graph_node", input: inputs });
}

/** Where a new lane goes: right of the lanes of a graph, or below them when they are horizontal. */
async function freeCorner(mcl: MclAccess, locator: string, graphId: string): Promise<{ x: number; y: number }> {
  const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
  if (!lanes.length) return { x: 0, y: 0 };
  if (await laneOrientationOf(mcl, locator, graphId) === "horizontal") {
    return { x: Math.min(...lanes.map((lane) => Number(lane.x))), y: Math.max(...lanes.map((lane) => Number(lane.y) + Number(lane.height))) + LANE_GAP };
  }
  return { x: Math.max(...lanes.map((lane) => Number(lane.x) + Number(lane.width))) + LANE_GAP, y: Math.min(...lanes.map((lane) => Number(lane.y))) };
}

/**
 * Removes entities from a graph: the nodes of the actors with their content, of
 * the held items and transformations, and the lanes of the scopes with the nodes
 * drawn in them. The edges follow their nodes. Returns how many nodes went.
 */
export async function hideEntities(mcl: MclAccess, locator: string, graphId: string, entities: ContentEntities): Promise<number> {
  const before = await graphNodes(mcl, locator, graphId);
  const held = await rowsOf(mcl, locator, "scflow.item_at_actor");
  const items = await Promise.all((entities.items ?? []).map(async (target) => ({ target, id: await heldIdOf(mcl, locator, held, target) })));
  const heldIds = new Set(items.flatMap(({ target, id }) => (target.occurrence === undefined ? [id] : [])));
  // An occurrence counts among the nodes as they are before anything is removed.
  const occurrences = new Set(items.flatMap(({ target, id }) => {
    const node = target.occurrence === undefined ? undefined : before.filter((entry) => refId(entry.item_at_actor) === id)[target.occurrence - 1];
    return node ? [String(node.id)] : [];
  }));
  const actorIds = new Set(entities.actors ?? []);
  const transformationIds = new Set(entities.transformations ?? []);
  const transformations = await rowsOf(mcl, locator, "scflow.transformation");
  const contentOf = (node: Row) => refId(held.find((row) => row.id === refId(node.item_at_actor))?.actor)
    ?? refId(transformations.find((row) => row.id === refId(node.transformation))?.actor);
  const scopeIds = new Set(entities.scopes ?? []);
  const doomed = before.filter((node) => (node.kind === "scope" && scopeIds.has(refId(node.scope) ?? ""))
    || actorIds.has(refId(node.actor) ?? "")
    || heldIds.has(refId(node.item_at_actor) ?? "")
    || occurrences.has(String(node.id))
    || transformationIds.has(refId(node.transformation) ?? "")
    || actorIds.has(contentOf(node) ?? ""));
  await removeNodes(mcl, locator, graphId, doomed.map((node) => String(node.id)));
  if (entities.scopes?.length) {
    const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
    await removeLanes(mcl, locator, lanes.filter((lane) => entities.scopes!.includes(refId(lane.scope) ?? "")).map((lane) => String(lane.id)));
  }
  return before.length - (await graphNodes(mcl, locator, graphId)).length;
}

const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

/**
 * Closes actors on a graph, or shows their content again; an actor the graph lacks is shown first. A closed actor
 * loses the nodes of what it holds and takes no new one. Showing its content draws its transformations and every item
 * it holds: the ones its flows, conversions and transformation lines use, and the ones it was given. The box and the
 * plain node share their centre. The model is unchanged. Returns how many nodes went or came.
 */
export async function setActorContent(mcl: MclAccess, locator: string, graphId: string, actorIds: readonly string[], shown: boolean): Promise<number> {
  const added = new Set(await showEntities(mcl, locator, graphId, { actors: [...actorIds] }));
  const [held, transformations] = await Promise.all([rowsOf(mcl, locator, "scflow.item_at_actor"), rowsOf(mcl, locator, "scflow.transformation")]);
  const snapGrid = await graphGridOf(mcl, locator, graphId);
  let changed = 0;
  for (const actorId of new Set(actorIds)) {
    const nodes = await graphNodes(mcl, locator, graphId);
    const root = nodes.find((node) => refId(node.actor) === actorId);
    if (!root) throw new Error("this graph cannot draw this actor");
    const ownHeld = held.filter((row) => refId(row.actor) === actorId);
    const ownTransformations = transformations.filter((row) => refId(row.actor) === actorId);
    const heldIds = new Set(ownHeld.map((row) => String(row.id))), transformationIds = new Set(ownTransformations.map((row) => String(row.id)));
    const content = nodes.filter((node) => heldIds.has(refId(node.item_at_actor) ?? "") || transformationIds.has(refId(node.transformation) ?? ""));
    const move = (at: { x: number; y: number }) => run(mcl, locator, { kind: "update", schema: "graph.graph_node", filters: { id: root.id }, input: { closed: !shown, ...snapPoint(at, snapGrid) } });
    const at = { x: Number(root.x), y: Number(root.y) };
    if (!shown) {
      // The plain node stays where its box was.
      await move(content.length ? { x: middle(content.map((node) => Number(node.x))), y: middle(content.map((node) => Number(node.y))) } : at);
      await removeNodes(mcl, locator, graphId, content.map((node) => String(node.id)));
      changed += content.length;
      continue;
    }
    await move(at);
    // An actor this call added drew only what its flows use: its box is laid out again with all it holds.
    const partial = added.has(String(root.id)) ? content.map((node) => String(node.id)) : [];
    if (partial.length) await removeNodes(mcl, locator, graphId, partial);
    // The box grows around the place of the plain node.
    await placeInGraph(mcl, locator, graphId, { held: ownHeld, transformations: ownTransformations, open: [actorId], centred: content.length ? [] : [actorId] });
    changed += (await graphNodes(mcl, locator, graphId)).length - nodes.length + partial.length;
  }
  return changed;
}

/** The node record a target names in a graph, shown first when it is not there. */
export async function ensureNodeRecord(mcl: MclAccess, locator: string, graphId: string, target: NodeTarget): Promise<Row> {
  const forms = [target.actor && !target.item, target.actor && target.item, target.transformation && !target.actor && !target.item, target.scope && !target.actor && !target.item && !target.transformation].filter(Boolean);
  if (forms.length !== 1 || (target.item && !target.actor) || (target.transformation && target.actor)) {
    throw new Error("name the node by one of: actor; actor and item (a held item); transformation; scope (a scope node)");
  }
  const find = async (): Promise<Row[]> => {
    const nodes = await graphNodes(mcl, locator, graphId);
    if (target.scope) return nodes.filter((node) => node.kind === "scope" && refId(node.scope) === target.scope);
    if (target.transformation) return nodes.filter((node) => refId(node.transformation) === target.transformation);
    if (!target.item) return nodes.filter((node) => refId(node.actor) === target.actor);
    const heldId = await heldIdOf(mcl, locator, await rowsOf(mcl, locator, "scflow.item_at_actor"), { actor: target.actor!, item: target.item });
    return nodes.filter((node) => refId(node.item_at_actor) === heldId);
  };
  let found = await find();
  if (!found.length) {
    await showEntities(mcl, locator, graphId, target.scope ? { scopes: [target.scope] } : target.transformation ? { transformations: [target.transformation] }
      : target.item ? { items: [{ actor: target.actor!, item: target.item }] } : { actors: [target.actor!] });
    found = await find();
  }
  const node = found[(target.occurrence ?? 1) - 1];
  if (!node) throw new Error("this graph cannot draw this node (content of a nested actor is hidden), or it has fewer occurrences");
  return node;
}
