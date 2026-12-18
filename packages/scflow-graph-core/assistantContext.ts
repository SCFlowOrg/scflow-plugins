/**
 * What the assistant knows about the page of a graph, and how it reads a model by scope. Everything is read from the
 * model and named by business names, never by the ids of graph records. Nothing here writes.
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";
import { pick, refId } from "./index";
import { isGlobalScope, pageLaneScopes } from "./hierarchy";
import { graphScopeOf } from "./context";

type Row = Record<string, unknown>;

/** What the user has selected on the page, by kind and id; the ids are turned into names here. */
export interface PageSelection {
  actors?: string[];
  scopes?: string[];
  flows?: string[];
  items?: string[];
  heldItems?: string[];
  transformations?: string[];
}

interface Model {
  scopes: Row[];
  actors: Row[];
  held: Row[];
  items: Row[];
  transformations: Row[];
  flows: Row[];
  scopeNames: Map<string, string>;
  scopeKinds: Map<string, "global" | "lane" | "interior">;
}

const GLOBAL = "global scope";

async function loadModel(mcl: MclAccess, locator: string, language: string): Promise<Model> {
  const q = (schema: string) => run(mcl, locator, { kind: "query", schema }).catch(() => [] as Row[]);
  const [scopes, actors, held, items, transformations, flows] = await Promise.all([
    q("scflow.scope"), q("scflow.actor"), q("scflow.item_at_actor"), q("scflow.item"), q("scflow.transformation"), q("scflow.flow"),
  ]);
  const scopeById = new Map(scopes.map((s) => [String(s.id), s]));
  const actorById = new Map(actors.map((a) => [String(a.id), a]));
  const scopeNames = new Map<string, string>();
  const scopeKinds = new Map<string, "global" | "lane" | "interior">();
  const nameOf = (id: string, seen = new Set<string>()): string => {
    const cached = scopeNames.get(id);
    if (cached !== undefined) return cached;
    const scope = scopeById.get(id);
    if (!scope || seen.has(id) || isGlobalScope(scope)) return "";
    seen.add(id);
    const owner = refId(scope.owner_actor);
    const own = pick(owner ? actorById.get(owner)?.name : scope.name, language);
    const container = owner ? refId(actorById.get(owner)?.scope) : refId(scope.parent_scope);
    const above = container ? nameOf(container, seen) : "";
    return [above, own].filter(Boolean).join(" / ");
  };
  for (const scope of scopes) {
    const id = String(scope.id);
    scopeNames.set(id, nameOf(id));
    scopeKinds.set(id, isGlobalScope(scope) ? "global" : refId(scope.owner_actor) ? "interior" : "lane");
  }
  return { scopes, actors, held, items, transformations, flows, scopeNames, scopeKinds };
}

const scopeLabel = (model: Model, id: string | undefined) => (id ? model.scopeNames.get(id) || GLOBAL : GLOBAL);

/** The name of an actor, with its scope when two actors share it. */
function actorLabel(model: Model, id: string | undefined, language: string): string | undefined {
  const actor = model.actors.find((a) => String(a.id) === id);
  if (!actor) return undefined;
  const name = pick(actor.name, language);
  const twins = model.actors.filter((a) => pick(a.name, language) === name).length > 1;
  return twins ? `${scopeLabel(model, refId(actor.scope))} / ${name}` : name;
}

function heldLabel(model: Model, held: Row, language: string): string {
  const item = model.items.find((i) => String(i.id) === refId(held.item));
  const actor = actorLabel(model, refId(held.actor), language);
  const own = typeof held.name === "string" && held.name ? ` (${held.name})` : "";
  return `${pick(item?.name, language)}${own} at ${actor ?? "?"}`;
}

/** The scopes of the level of `scopeId`: itself and the lanes below it, never the interiors of its actors. */
function levelScopes(model: Model, scopeId: string): Set<string> {
  const result = new Set<string>([scopeId]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const scope of model.scopes) {
      const parent = refId(scope.parent_scope);
      if (parent && result.has(parent) && !result.has(String(scope.id))) { result.add(String(scope.id)); grew = true; }
    }
  }
  return result;
}

/** The tree of scopes: each scope with its kind, its owner when it has one and the number of its actors. */
function outline(model: Model, language: string) {
  return model.scopes.map((scope) => {
    const id = String(scope.id);
    const owner = refId(scope.owner_actor);
    return {
      scope: scopeLabel(model, id),
      kind: model.scopeKinds.get(id),
      ...(owner ? { owner: actorLabel(model, owner, language) } : {}),
      actors: model.actors.filter((a) => refId(a.scope) === id).length,
    };
  });
}

/**
 * The context of the page of a graph: its scope and its owner, its lanes, a summary of its actors, the held items of the
 * owner and the selection. With no graph, the global scope and no selection. Also the outline of the tree of scopes
 * and the shared vocabulary, so that the page is a default and never a limit.
 */
export async function assistantContext(mcl: MclAccess, locator: string, graphId: string | null, language: string, selection: PageSelection = {}) {
  const model = await loadModel(mcl, locator, language);
  const { scopeId, ownerActorId } = graphId ? await graphScopeOf(mcl, locator, graphId) : { scopeId: undefined, ownerActorId: undefined };
  const page = scopeId ?? [...model.scopeKinds].find(([, kind]) => kind === "global")?.[0];
  const lanes = pageLaneScopes(page, model.scopes, model.actors);
  const pageScopes = page ? levelScopes(model, page) : new Set<string>();
  const onPage = model.actors.filter((a) => pageScopes.has(refId(a.scope) ?? ""));
  const names = (rows: Row[], schema?: string) => rows.map((r) => pick(r.name, language)).filter(Boolean).sort();
  const types = async (schema: string) => names(await run(mcl, locator, { kind: "query", schema }).catch(() => [] as Row[]));
  const selected = {
    ...(selection.actors?.length ? { actors: selection.actors.flatMap((id) => actorLabel(model, id, language) ?? []) } : {}),
    ...(selection.scopes?.length ? { scopes: selection.scopes.map((id) => scopeLabel(model, id)) } : {}),
    ...(selection.items?.length ? { items: selection.items.flatMap((id) => { const i = model.items.find((x) => String(x.id) === id); return i ? [pick(i.name, language)] : []; }) } : {}),
    ...(selection.heldItems?.length ? { held_items: selection.heldItems.flatMap((id) => { const h = model.held.find((x) => String(x.id) === id); return h ? [heldLabel(model, h, language)] : []; }) } : {}),
    ...(selection.flows?.length ? { flows: selection.flows.flatMap((id) => { const f = model.flows.find((x) => String(x.id) === id); const a = model.held.find((h) => String(h.id) === refId(f?.from_held_item)); const b = model.held.find((h) => String(h.id) === refId(f?.to_held_item)); return a && b ? [`${heldLabel(model, a, language)} -> ${heldLabel(model, b, language)}`] : []; }) } : {}),
    ...(selection.transformations?.length ? { transformations: selection.transformations.flatMap((id) => { const t = model.transformations.find((x) => String(x.id) === id); return t ? [`${pick(t.name, language)} of ${actorLabel(model, refId(t.actor), language)}`] : []; }) } : {}),
  };
  return {
    scope: scopeLabel(model, page),
    ...(ownerActorId ? { owner: actorLabel(model, ownerActorId, language) } : {}),
    lanes: [...lanes].map(([id, lane]) => ({ scope: scopeLabel(model, id), kind: lane.kind, ...(lane.actorId ? { actor: actorLabel(model, lane.actorId, language) } : {}) })),
    actors: onPage.map((a) => ({ name: pick(a.name, language), scope: scopeLabel(model, refId(a.scope)), ...(interiorExists(model, String(a.id)) ? { has_interior: true } : {}) })),
    ...(ownerActorId ? { held_items_of_owner: model.held.filter((h) => refId(h.actor) === ownerActorId).map((h) => heldLabel(model, h, language)) } : {}),
    selection: selected,
    scopes: outline(model, language),
    vocabulary: {
      actor_types: await types("scflow.actor_type"),
      item_types: await types("scflow.item_type"),
      items: names(model.items),
      flow_types: await types("scflow.flow_type"),
      routes: await types("scflow.route"),
      locations: await types("scflow.location"),
    },
  };
}

const interiorExists = (model: Model, actorId: string) => model.scopes.some((s) => refId(s.owner_actor) === actorId);

/** A scope designated by name: the full name, or the end of it when that stays unambiguous. Undefined: not found. */
export function findScope(names: ReadonlyMap<string, string>, wanted: string): { id?: string; candidates: string[] } {
  const clean = wanted.trim().toLowerCase();
  const label = (id: string) => (names.get(id) || GLOBAL).toLowerCase();
  const all = [...names.keys()];
  if (clean === GLOBAL || clean === "global" || clean === "") return { id: all.find((id) => !names.get(id)), candidates: [] };
  const exact = all.filter((id) => label(id) === clean);
  if (exact.length === 1) return { id: exact[0], candidates: [] };
  const ends = all.filter((id) => label(id).endsWith(` / ${clean}`) || label(id) === clean);
  if (ends.length === 1) return { id: ends[0], candidates: [] };
  return { candidates: (ends.length ? ends : all).map((id) => names.get(id) || GLOBAL) };
}

export interface ScopeReading {
  scope: string;
  owner?: string;
  /** The scopes just below, read with a new call. */
  scopes_below: { scope: string; kind: string }[];
  /** Keeps from the rows of a schema those of one level. */
  select(schema: string, rows: Row[]): Row[];
}

/**
 * One level of the model: the scope, its lanes and their actors, the held items of those actors and of the owner of the
 * interior, their transformations and the flows and conversions between those held items. Other schemas (types, items,
 * routes, locations) are the shared vocabulary and stay whole.
 * `scope` is a name; without it, `fallback` (the scope of the context), else the global scope. Throws with the names of the
 * scopes when it does not exist.
 */
export async function readScope(mcl: MclAccess, locator: string, language: string, scope?: string, fallback?: string): Promise<ScopeReading> {
  const model = await loadModel(mcl, locator, language);
  let id: string | undefined;
  if (scope !== undefined && scope.trim() !== "") {
    const found = findScope(model.scopeNames, scope);
    const asksGlobal = ["global", GLOBAL].includes(scope.trim().toLowerCase());
    if (!found.id && !asksGlobal) throw new Error(`No scope named "${scope}". The scopes are: ${found.candidates.join("; ")}`);
    id = found.id;
  } else id = fallback ?? [...model.scopeKinds].find(([, kind]) => kind === "global")?.[0];
  const level = id ? levelScopes(model, id) : new Set<string>();
  const ownerId = id ? refId(model.scopes.find((s) => String(s.id) === id)?.owner_actor) : undefined;
  const actors = new Set(model.actors.filter((a) => level.has(refId(a.scope) ?? "")).map((a) => String(a.id)));
  const holders = new Set([...actors, ...(ownerId ? [ownerId] : [])]);
  const held = new Set(model.held.filter((h) => holders.has(refId(h.actor) ?? "")).map((h) => String(h.id)));
  const lanes = id ? pageLaneScopes(id, model.scopes, model.actors) : new Map();
  const below = [...new Set([...lanes.keys(), ...model.scopes.filter((s) => level.has(refId(s.parent_scope) ?? "") && !level.has(String(s.id))).map((s) => String(s.id))])];
  const interiors = model.scopes.filter((s) => actors.has(refId(s.owner_actor) ?? "")).map((s) => String(s.id));
  const keepers: Record<string, (row: Row) => boolean> = {
    "scflow.scope": (r) => String(r.id) === id,
    "scflow.actor": (r) => actors.has(String(r.id)),
    "scflow.item_at_actor": (r) => held.has(String(r.id)),
    "scflow.transformation": (r) => actors.has(refId(r.actor) ?? ""),
    "scflow.flow": (r) => held.has(refId(r.from_held_item) ?? "") && held.has(refId(r.to_held_item) ?? ""),
    "scflow.conversion": (r) => held.has(refId(r.from_held_item) ?? "") && held.has(refId(r.to_held_item) ?? ""),
  };
  return {
    scope: scopeLabel(model, id),
    ...(ownerId ? { owner: actorLabel(model, ownerId, language) } : {}),
    scopes_below: [...new Set([...below, ...interiors])].map((s) => ({ scope: scopeLabel(model, s), kind: model.scopeKinds.get(s) ?? "lane" })),
    select: (schema, rows) => (keepers[schema] ? rows.filter(keepers[schema]) : rows),
  };
}
