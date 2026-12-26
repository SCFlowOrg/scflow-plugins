/**
 * What the assistant knows about the active graph, and how it reads a model by scope. Everything is read from the
 * model and named by business names, never by the ids of graph records. Nothing here writes.
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";
import { pick, refId } from "./index";
import { graphActorOf } from "./context";

type Row = Record<string, unknown>;

/** What the user has selected on the graph, by kind and id; the ids are turned into names here. */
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
  routes: Row[];
  held: Row[];
  items: Row[];
  transformations: Row[];
  flows: Row[];
}

async function loadModel(mcl: MclAccess, locator: string): Promise<Model> {
  const q = (schema: string) => run(mcl, locator, { kind: "query", schema }).catch(() => [] as Row[]);
  const [scopes, actors, routes, held, items, transformations, flows] = await Promise.all([
    q("scflow.scope"), q("scflow.actor"), q("scflow.route"), q("scflow.held_item"), q("scflow.item"), q("scflow.transformation"), q("scflow.flow"),
  ]);
  return { scopes, actors, routes, held, items, transformations, flows };
}

const nameIn = (rows: Row[], id: string | undefined, language: string): string | undefined => {
  const row = rows.find((r) => String(r.id) === id);
  return row ? pick(row.name, language) : undefined;
};

function heldLabel(model: Model, held: Row, language: string): string {
  const own = typeof held.name === "string" && held.name ? ` (${held.name})` : "";
  return `${nameIn(model.items, refId(held.item), language) ?? ""}${own} at ${nameIn([...model.actors, ...model.routes], refId(held.holder), language) ?? "?"}`;
}

/** Each scope with the number of its actors. */
function outline(model: Model, language: string) {
  return model.scopes.map((scope) => ({
    scope: pick(scope.name, language),
    actors: model.actors.filter((a) => refId(a.scope) === String(scope.id)).length,
  }));
}

/**
 * The context of the active graph: the actor it shows the inside of, or the whole network with its actors, and the
 * selection. With no graph, the network and no selection. Also the scopes and the shared vocabulary, so that the graph
 * is a default and never a limit.
 */
export async function assistantContext(mcl: MclAccess, locator: string, graphId: string | null, language: string, selection: PageSelection = {}) {
  const model = await loadModel(mcl, locator);
  const actorId = graphId ? await graphActorOf(mcl, locator, graphId) : undefined;
  const names = (rows: Row[]) => rows.map((r) => pick(r.name, language)).filter(Boolean).sort();
  const types = async (schema: string) => names(await run(mcl, locator, { kind: "query", schema }).catch(() => [] as Row[]));
  const actorName = (id: string | undefined) => nameIn([...model.actors, ...model.routes], id, language);
  const named = (ids: string[], rows: Row[]) => ids.flatMap((id) => nameIn(rows, id, language) ?? []);
  const heldById = (id: string | undefined) => model.held.find((h) => String(h.id) === id);
  const selected = {
    ...(selection.actors?.length ? { actors: named(selection.actors, model.actors) } : {}),
    ...(selection.scopes?.length ? { scopes: named(selection.scopes, model.scopes) } : {}),
    ...(selection.items?.length ? { items: named(selection.items, model.items) } : {}),
    ...(selection.heldItems?.length ? { held_items: selection.heldItems.flatMap((id) => { const h = heldById(id); return h ? [heldLabel(model, h, language)] : []; }) } : {}),
    ...(selection.flows?.length ? { flows: selection.flows.flatMap((id) => { const f = model.flows.find((x) => String(x.id) === id); const a = heldById(refId(f?.from_held_item)); const b = heldById(refId(f?.to_held_item)); return a && b ? [`${heldLabel(model, a, language)} -> ${heldLabel(model, b, language)}`] : []; }) } : {}),
    ...(selection.transformations?.length ? { transformations: selection.transformations.flatMap((id) => { const t = model.transformations.find((x) => String(x.id) === id); return t ? [`${pick(t.name, language)} of ${actorName(refId(t.holder))}`] : []; }) } : {}),
  };
  return {
    ...(actorId
      ? {
        graph_of_actor: actorName(actorId),
        held_items: model.held.filter((h) => refId(h.holder) === actorId).map((h) => heldLabel(model, h, language)),
        transformations: model.transformations.filter((t) => refId(t.holder) === actorId).map((t) => pick(t.name, language)),
      }
      : {
        actors: model.actors.map((a) => {
          const scope = nameIn(model.scopes, refId(a.scope), language);
          return { name: pick(a.name, language), ...(scope ? { scope } : {}) };
        }),
      }),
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

/** A scope designated by its name, whatever its case. Undefined: not found. */
export function findScope(names: ReadonlyMap<string, string>, wanted: string): { id?: string; candidates: string[] } {
  const clean = wanted.trim().toLowerCase();
  const found = [...names].find(([, name]) => name.toLowerCase() === clean);
  return found ? { id: found[0], candidates: [] } : { candidates: [...names.values()] };
}

export interface ScopeReading {
  /** The scope read; the whole network when none was named. */
  scope?: string;
  /** Keeps from the rows of a schema those of what is read. */
  select(schema: string, rows: Row[]): Row[];
}

/**
 * The whole model, or one scope of it: its actors, their held items and transformations, and the flows and conversions
 * between those held items. Other schemas (types, items, routes, locations) are the shared vocabulary and stay whole.
 * `scope` is a name; without it, everything, or what the actor `actorId` of the context holds. Throws with the names of
 * the scopes when it does not exist.
 */
export async function readScope(mcl: MclAccess, locator: string, language: string, scope?: string, actorId?: string): Promise<ScopeReading> {
  const model = await loadModel(mcl, locator);
  const wanted = scope?.trim();
  let id: string | undefined;
  if (wanted) {
    const found = findScope(new Map(model.scopes.map((s) => [String(s.id), pick(s.name, language)])), wanted);
    if (!found.id) throw new Error(`No scope named "${scope}". The scopes are: ${found.candidates.join("; ")}`);
    id = found.id;
  }
  if (!id && !actorId) return { select: (_schema, rows) => rows };
  const actors = new Set(model.actors.filter((a) => (id ? refId(a.scope) === id : String(a.id) === actorId)).map((a) => String(a.id)));
  const held = new Set(model.held.filter((h) => actors.has(refId(h.holder) ?? "")).map((h) => String(h.id)));
  const keepers: Record<string, (row: Row) => boolean> = {
    "scflow.scope": (r) => (id ? String(r.id) === id : true),
    "scflow.actor": (r) => actors.has(String(r.id)),
    "scflow.held_item": (r) => held.has(String(r.id)),
    "scflow.transformation": (r) => actors.has(refId(r.holder) ?? ""),
    "scflow.flow": (r) => held.has(refId(r.from_held_item) ?? "") && held.has(refId(r.to_held_item) ?? ""),
    "scflow.conversion": (r) => held.has(refId(r.from_held_item) ?? "") && held.has(refId(r.to_held_item) ?? ""),
  };
  return {
    ...(id ? { scope: nameIn(model.scopes, id, language)! } : {}),
    select: (schema, rows) => (keepers[schema] ? rows.filter(keepers[schema]) : rows),
  };
}
