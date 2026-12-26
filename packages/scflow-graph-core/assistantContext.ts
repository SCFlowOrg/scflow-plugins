/**
 * What the assistant knows about the active graph, and how it reads a model by scope. Everything is read from the
 * model and named by business names, never by the ids of graph records. Nothing here writes.
 */
import type { MclAccess } from "@scfloworg/core";
import { runRecords as run } from "./modelActions";
import { pick, refId } from "./index";
import { graphContext } from "./context";
import { routeStopActors } from "./routeGraph";

type Row = Record<string, unknown>;

/** What the user has selected on the graph, by kind and id; the ids are turned into names here. */
export interface PageSelection {
  actors?: string[];
  scopes?: string[];
  flows?: string[];
  items?: string[];
  heldItems?: string[];
  transformations?: string[];
  routes?: string[];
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

/** The held items of one list, the flows that travel on a route or are inside it, and the lines of its transformations. */
async function routeContents(mcl: MclAccess, locator: string, model: Model, routeId: string) {
  const [stops, lines] = await Promise.all([
    routeStopActors(mcl, locator, routeId),
    run(mcl, locator, { kind: "query", schema: "scflow.transformation_line" }).catch(() => [] as Row[]),
  ]);
  const holderOf = new Map(model.held.map((h) => [String(h.id), refId(h.holder)]));
  const own = model.held.filter((h) => refId(h.holder) === routeId).map((h) => String(h.id));
  const inside = new Set(own);
  const flows = model.flows.filter((f) => refId(f.route) === routeId || (inside.has(refId(f.from_held_item) ?? "") && inside.has(refId(f.to_held_item) ?? "")));
  const transformations = new Set(model.transformations.filter((t) => refId(t.holder) === routeId).map((t) => String(t.id)));
  const innerLines = lines.filter((line) => transformations.has(refId(line.transformation) ?? ""));
  /** The held items of the stop actors that the route touches, as its graph draws them. */
  const touched = [...flows.flatMap((f) => [refId(f.from_held_item), refId(f.to_held_item)]), ...innerLines.map((line) => refId(line.held_item))]
    .filter((id): id is string => !!id && stops.includes(holderOf.get(id) ?? ""));
  return { stops, own, flows, held: new Set([...own, ...touched]), transformations };
}

/** A flow as `from -> to`, undefined when one of its held items is gone. */
function flowLabel(model: Model, flow: Row | undefined, language: string): string | undefined {
  const from = model.held.find((h) => String(h.id) === refId(flow?.from_held_item));
  const to = model.held.find((h) => String(h.id) === refId(flow?.to_held_item));
  return from && to ? `${heldLabel(model, from, language)} -> ${heldLabel(model, to, language)}` : undefined;
}

/** Each scope with the number of its actors. */
function outline(model: Model, language: string) {
  return model.scopes.map((scope) => ({
    scope: pick(scope.name, language),
    actors: model.actors.filter((a) => refId(a.scope) === String(scope.id)).length,
  }));
}

/**
 * The context of the active graph: the actor or the route it shows the inside of, or the whole network with its actors,
 * and the selection. With no graph, the network and no selection. Also the scopes and the shared vocabulary, so that the graph
 * is a default and never a limit.
 */
export async function assistantContext(mcl: MclAccess, locator: string, graphId: string | null, language: string, selection: PageSelection = {}) {
  const model = await loadModel(mcl, locator);
  const { actorId, routeId } = graphId ? await graphContext(mcl, locator, graphId) : { actorId: undefined, routeId: undefined };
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
    ...(selection.flows?.length ? { flows: selection.flows.flatMap((id) => flowLabel(model, model.flows.find((x) => String(x.id) === id), language) ?? []) } : {}),
    ...(selection.routes?.length ? { routes: named(selection.routes, model.routes) } : {}),
    ...(selection.transformations?.length ? { transformations: selection.transformations.flatMap((id) => { const t = model.transformations.find((x) => String(x.id) === id); return t ? [`${pick(t.name, language)} of ${actorName(refId(t.holder))}`] : []; }) } : {}),
  };
  const heldLabels = (keep: (h: Row) => boolean) => model.held.filter(keep).map((h) => heldLabel(model, h, language));
  const transformationNames = (holder: string) => model.transformations.filter((t) => refId(t.holder) === holder).map((t) => pick(t.name, language));
  const inRoute = async (id: string) => {
    const content = await routeContents(mcl, locator, model, id);
    const route = model.routes.find((r) => String(r.id) === id);
    const routeTypes = await run(mcl, locator, { kind: "query", schema: "scflow.route_type" }).catch(() => [] as Row[]);
    const type = routeTypes.find((t) => String(t.id) === refId(route?.route_type));
    return {
      graph_of_route: actorName(id),
      route_type: type ? pick(type.name, language) : undefined,
      domains: type?.domains,
      stops: content.stops.map(actorName),
      held_items: heldLabels((h) => refId(h.holder) === id),
      held_items_of_stops: heldLabels((h) => content.held.has(String(h.id)) && refId(h.holder) !== id),
      transformations: transformationNames(id),
      flows: content.flows.flatMap((f) => flowLabel(model, f, language) ?? []),
    };
  };
  return {
    ...(routeId
      ? await inRoute(routeId)
      : actorId
      ? {
        graph_of_actor: actorName(actorId),
        held_items: heldLabels((h) => refId(h.holder) === actorId),
        transformations: transformationNames(actorId),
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
      route_types: await types("scflow.route_type"),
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
 * between those held items. A route: the route, its stops and their actors, what it holds and transforms, the held items
 * of its stops it touches, and its flows. Other schemas (types, items, routes, locations) are the shared vocabulary and stay whole.
 * `scope` is a name; without it, everything, or what the actor `actorId` or the route `routeId` of the context holds. Throws with the names of
 * the scopes when it does not exist.
 */
export async function readScope(mcl: MclAccess, locator: string, language: string, scope?: string, actorId?: string, routeId?: string): Promise<ScopeReading> {
  const model = await loadModel(mcl, locator);
  const wanted = scope?.trim();
  let id: string | undefined;
  if (wanted) {
    const found = findScope(new Map(model.scopes.map((s) => [String(s.id), pick(s.name, language)])), wanted);
    if (!found.id) throw new Error(`No scope named "${scope}". The scopes are: ${found.candidates.join("; ")}`);
    id = found.id;
  }
  if (!id && routeId) {
    const content = await routeContents(mcl, locator, model, routeId);
    const stops = new Set(content.stops);
    const flows = new Set(content.flows.map((f) => String(f.id)));
    const keepers: Record<string, (row: Row) => boolean> = {
      "scflow.route": (r) => String(r.id) === routeId,
      "scflow.route_stop": (r) => refId(r.route) === routeId,
      "scflow.actor": (r) => stops.has(String(r.id)),
      "scflow.held_item": (r) => content.held.has(String(r.id)),
      "scflow.transformation": (r) => content.transformations.has(String(r.id)),
      "scflow.transformation_line": (r) => content.transformations.has(refId(r.transformation) ?? ""),
      "scflow.flow": (r) => flows.has(String(r.id)),
      "scflow.conversion": (r) => content.own.includes(refId(r.from_held_item) ?? "") && content.own.includes(refId(r.to_held_item) ?? ""),
    };
    return { select: (schema, rows) => (keepers[schema] ? rows.filter(keepers[schema]) : rows) };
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
