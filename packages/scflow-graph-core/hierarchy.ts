/**
 * The containment of actors, read from the scopes of scflow:core: an actor is in one scope, and a scope
 * is a lane of another scope or the interior of an actor. The actor that owns the interior an actor sits in is
 * its container in a graph, drawn as a box around it; lanes never contain an actor in this sense.
 */
type Row = Record<string, unknown>;

const refId = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Row).id === "string" ? (value as Row).id as string : undefined;

/** The scope that is the global one: neither a lane nor an interior. */
export function isGlobalScope(scope: Row | undefined): boolean {
  return !!scope && !refId(scope.parent_scope) && !refId(scope.owner_actor);
}

/** The actor owning the interior that holds `scopeId`, going up through the lanes; none at the global level. */
export function ownerOfScope(scopeId: string | undefined, scopes: ReadonlyMap<string, Row>): string | undefined {
  const seen = new Set<string>();
  for (let id = scopeId; id && !seen.has(id); ) {
    seen.add(id);
    const scope = scopes.get(id);
    const owner = refId(scope?.owner_actor);
    if (owner) return owner;
    id = refId(scope?.parent_scope);
  }
  return undefined;
}

/** The actors with `container` set to the actor whose interior holds them, as the graph boxes them. */
export function withContainer(actors: Row[], scopes: Row[]): Row[] {
  const byId = new Map(scopes.map((scope) => [String(scope.id), scope]));
  return actors.map((actor) => ({ ...actor, container: ownerOfScope(refId(actor.scope), byId) ?? null }));
}

/** The container of each actor: the actor whose interior holds it. */
export function containerOf(actors: Row[], scopes: Row[]): Map<string, string | undefined> {
  const byId = new Map(scopes.map((scope) => [String(scope.id), scope]));
  return new Map(actors.map((actor) => [String(actor.id), ownerOfScope(refId(actor.scope), byId)]));
}

/**
 * The ends of a flow and of a conversion are derived from their held items and never stored: its source, its
 * destination and its item for a flow; its actor, its source item and its target item for a conversion. A row read
 * from the model carries the two held items only, so the ends are added to it here.
 */
export function withHeldEnds(rows: Row[], held: Row[], schema: "scflow.flow" | "scflow.conversion"): Row[] {
  const byId = new Map(held.map((h) => [String(h.id), h]));
  return rows.map((row) => {
    const from = byId.get(refId(row.from_held_item) ?? ""), to = byId.get(refId(row.to_held_item) ?? "");
    return schema === "scflow.flow"
      ? { ...row, source: refId(from?.actor), destination: refId(to?.actor), item: refId(from?.item) }
      : { ...row, actor: refId(from?.actor), from_item: refId(from?.item), to_item: refId(to?.item) };
  });
}

/** A scope drawn as a lane of a graph: a lane of another scope. The global scope and the interiors are not lanes. */
export function isLaneScope(scope: Row | undefined): boolean {
  return !!scope && !!refId(scope.parent_scope);
}

/** The scope at the root of the lanes that lead to `scopeId`: the global scope or an interior. */
export function levelScopeOf(scopeId: string | undefined, scopes: ReadonlyMap<string, Row>): string | undefined {
  const seen = new Set<string>();
  let root = scopeId;
  for (let id = scopeId; id && !seen.has(id); id = refId(scopes.get(id)?.parent_scope)) { seen.add(id); root = id; }
  return root;
}

/** The scope an actor takes when it leaves its lane: the root of the lanes it is in. */
export function baseScopeOf(scopeId: string | undefined, scopes: ReadonlyMap<string, Row>): string | undefined {
  return levelScopeOf(scopeId, scopes);
}

/**
 * The nearest lane scope of an actor: its own scope when that is a lane, else the lane of the actor that owns
 * the interior it sits in, and so on up. Undefined when the actor is in no lane.
 */
export function laneScopeOfActor(actorId: string | undefined, actors: ReadonlyMap<string, Row>, scopes: ReadonlyMap<string, Row>): string | undefined {
  const seen = new Set<string>();
  for (let id = actorId; id && !seen.has(id); ) {
    seen.add(id);
    const actor = actors.get(id);
    const scope = refId(actor?.scope);
    if (scope && isLaneScope(scopes.get(scope))) return scope;
    id = ownerOfScope(scope, scopes);
  }
  return undefined;
}

/** The interior of an actor, when it has one. */
export function interiorOf(actorId: string, scopes: Row[]): string | undefined {
  const found = scopes.find((scope) => refId(scope.owner_actor) === actorId);
  return found ? String(found.id) : undefined;
}

/** What a lane of a page shows: a scope that is a lane of the scope of the graph, or the interior of one of its actors. */
export type LaneKind = "scope" | "actor";

/**
 * The lanes of the page of `pageScope`: the scopes whose container is that scope, which are lanes of a scope, and the
 * interiors of the actors in it, which are lanes of an actor. What is deeper is closed.
 */
export function pageLaneScopes(pageScope: string | undefined, scopes: readonly Row[], actors: readonly Row[]): Map<string, { kind: LaneKind; actorId?: string }> {
  const lanes = new Map<string, { kind: LaneKind; actorId?: string }>();
  if (!pageScope) return lanes;
  const scopeOfActor = new Map(actors.map((actor) => [String(actor.id), refId(actor.scope)]));
  for (const scope of scopes) {
    const owner = refId(scope.owner_actor);
    if (refId(scope.parent_scope) === pageScope) lanes.set(String(scope.id), { kind: "scope" });
    else if (owner && scopeOfActor.get(owner) === pageScope) lanes.set(String(scope.id), { kind: "actor", actorId: owner });
  }
  return lanes;
}

/** The actors a page draws as nodes: those of its scope that own no interior, and those of its lanes. */
export function pageActors(pageScope: string | undefined, lanes: ReadonlyMap<string, { kind: LaneKind; actorId?: string }>, actors: readonly Row[]): Set<string> {
  const owners = new Set([...lanes.values()].flatMap((lane) => (lane.actorId ? [lane.actorId] : [])));
  return new Set(actors.filter((actor) => {
    const scope = refId(actor.scope);
    return !!scope && (scope === pageScope ? !owners.has(String(actor.id)) : lanes.has(scope));
  }).map((actor) => String(actor.id)));
}
