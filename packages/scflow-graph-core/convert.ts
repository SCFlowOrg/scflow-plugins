/**
 * Conversion of a dataset dump written before modules (one namespace, schemas in
 * the built-in) into the sections of a document that uses them. Pure, so the
 * `convertData` hook of a document type can call it while a file is read.
 */
import type { ModuleManifest } from "@scfloworg/core";

export interface ConvertibleModule {
  manifest: ModuleManifest;
  /** `moduleDigest` of the manifest, computed ahead because a conversion is synchronous. */
  digest: string;
}

/** Data the current model has no place for: a property, or a whole schema when `property` is absent. */
export interface DroppedData {
  schema: string;
  property?: string;
  count: number;
}

type Instance = Record<string, unknown>;

export interface ConvertedDocument {
  sections: {
    modules: Record<string, { version: string; digest: string }>;
    model: Record<string, ModuleManifest>;
    data: Record<string, unknown> & { instances: Record<string, Instance[]> };
  };
  dropped: DroppedData[];
}

interface LegacyDump {
  dataset?: Record<string, unknown>;
  data?: Record<string, Record<string, Instance>>;
}

interface SchemaInfo {
  qualified: string;
  properties: Set<string>;
  /** On a facet: the relation to its target, which the key of the instance replaces. */
  relation?: string;
  /** Type of its `name` when it has one: a plain `string` or a `localized_string`. */
  nameType?: string;
  /** `name_scope` of the schema: the relations whose first set one scopes the uniqueness of its names. */
  nameScope?: string[];
}

const shortName = (name: string) => name.slice(name.lastIndexOf(".") + 1);

function schemaIndex(modules: readonly ConvertibleModule[]): Map<string, SchemaInfo> {
  const definitions = new Map(modules.flatMap(({ manifest }) => manifest.schemas.map((schema) => [schema.name as string, schema] as const)));
  const propertiesOf = (name: string): string[] => {
    const schema = definitions.get(name);
    if (!schema) return [];
    const bases = [schema.extends ?? []].flat() as string[];
    return [...((schema.properties ?? []) as { name: string }[]).map((property) => property.name), ...bases.flatMap((base) => propertiesOf(shortName(base)))];
  };
  const nameTypeOf = (name: string): string | undefined => {
    const schema = definitions.get(name);
    if (!schema) return undefined;
    const own = ((schema.properties ?? []) as { name: string; type?: string }[]).find((property) => property.name === "name");
    return own?.type ? shortName(own.type) : [schema.extends ?? []].flat().map((base) => nameTypeOf(shortName(base as string))).find(Boolean);
  };
  const index = new Map<string, SchemaInfo>();
  for (const { manifest } of modules) {
    for (const schema of manifest.schemas) {
      index.set(schema.name as string, {
        qualified: `${manifest.namespace}.${schema.name}`,
        properties: new Set(["id", "name", ...propertiesOf(schema.name as string)]),
        ...(nameTypeOf(schema.name as string) ? { nameType: nameTypeOf(schema.name as string) } : {}),
        ...(Array.isArray(schema.name_scope) ? { nameScope: schema.name_scope as string[] } : {}),
        ...(schema.facet_of ? { relation: shortName(schema.facet_of as string) } : {}),
      });
    }
  }
  return index;
}

/** The two-way arrow moved from the graph edge to the flow: carry a saved value over. */
function moveBidirectional(data: NonNullable<LegacyDump["data"]>): Set<Instance> {
  const moved = new Set<Instance>();
  for (const edge of Object.values(data["graph_edge"] ?? {})) {
    const flow = data["flow"]?.[edge["flow"] as string];
    if (edge["bidirectional"] === true && flow) {
      flow["bidirectional"] = true;
      moved.add(edge);
    }
  }
  return moved;
}

/** `display_name` became `name`: a plain string takes the first language, a localized one keeps its map. */
function renameDisplayName(instance: Instance, info: SchemaInfo): Instance {
  const old = instance["display_name"];
  if (old === undefined || !info.nameType) return instance;
  const { display_name: _removed, ...rest } = instance;
  if (info.nameType === "localized_string" || typeof old === "string") return { ...rest, name: old };
  const texts = old && typeof old === "object" ? (old as Record<string, unknown>) : {};
  const text = texts["en"] ?? Object.values(texts).find((value) => typeof value === "string" && value);
  return typeof text === "string" ? { ...rest, name: text } : rest;
}

/**
 * Names are unique among siblings now (`name_scope`) and cannot contain `/`: a
 * name already taken in its scope gets " 2", " 3"... in the order of the file.
 */
function uniqueNames(list: Instance[], info: SchemaInfo | undefined): void {
  if (!info?.nameScope) return;
  const taken = new Set<string>();
  for (const instance of list) {
    const name = instance["name"];
    if (typeof name !== "string") continue;
    const scope = info.nameScope.map((relation) => instance[relation]).find((value) => value !== undefined && value !== null && value !== "");
    const base = name.replaceAll("/", "-").trim();
    let candidate = base;
    for (let n = 2; taken.has(`${String(scope ?? "")}0000${candidate}`); n++) candidate = `${base} ${n}`;
    taken.add(`${String(scope ?? "")}0000${candidate}`);
    instance["name"] = candidate;
  }
}

type Legacy = NonNullable<LegacyDump["data"]>;

/**
 * The names `scflow:core` 5 gave to what a legacy dump holds, in place: a held item (`item_at_actor`) and a
 * transformation have a `holder`, and a route type has several `domains`.
 */
function toHolders(data: Legacy): void {
  if (data["item_at_actor"]) { data["held_item"] = { ...data["item_at_actor"], ...data["held_item"] }; delete data["item_at_actor"]; }
  for (const instance of [...Object.values(data["held_item"] ?? {}), ...Object.values(data["transformation"] ?? {})]) {
    if (instance["actor"] === undefined) continue;
    instance["holder"] = instance["actor"];
    delete instance["actor"];
  }
  for (const type of Object.values(data["route_type"] ?? {})) {
    if (type["domain"] === undefined) continue;
    type["domains"] = [type["domain"]];
    delete type["domain"];
  }
  for (const node of Object.values(data["graph_node"] ?? {})) {
    if (node["kind"] === "item_at_actor") node["kind"] = "held_item";
    if (node["item_at_actor"] === undefined) continue;
    node["held_item"] = node["item_at_actor"];
    delete node["item_at_actor"];
  }
}

/**
 * Moves a dump from the old shape of the model to the one of `scflow:core` 5, in place: scopes classify actors (a
 * legacy scope takes one scope type), an actor holds no actor, and a flow or a conversion links held items. What the
 * new model cannot hold is reported: the parent of an actor, a flow with no item, or that would link a held item to
 * itself, or that another flow already makes, and what depends on a dropped flow.
 */
function toHeldItems(data: Legacy, drop: (schema: string, property?: string, count?: number) => void): Set<Instance> {
  const dropped = new Set<Instance>();
  const scopes = Object.values(data["scope"] ?? {});
  const actors = Object.values(data["actor"] ?? {});
  const flows = Object.entries(data["flow"] ?? {});
  const conversions = Object.entries(data["conversion"] ?? {});
  const types = Object.values(data["actor_type"] ?? {});
  if (!scopes.length && !actors.length && !flows.length && !conversions.length && !types.length) return dropped;
  const create = (schema: string, instance: Instance): string => {
    const id = crypto.randomUUID();
    (data[schema] ??= {})[id] = { id, ...instance };
    return id;
  };
  // A scope has a type now: the scopes of a legacy file all get one, named "Scope", to be renamed or replaced.
  if (scopes.length) {
    const scopeType = create("scope_type", { name: { en: "Scope" } });
    for (const scope of scopes) scope["type"] = scopeType;
  }
  for (const type of types) {
    if (type["default_scope"]) drop("actor_type", "default_scope");
    delete type["default_scope"];
  }
  for (const actor of actors) {
    if (actor["parent_actor"] !== undefined) drop("actor", "parent_actor");
    delete actor["parent_actor"];
  }
  // The held item of an actor for an item, under no name, created when the actor does not hold it yet.
  const heldBy = new Map<string, string>();
  for (const held of Object.values(data["held_item"] ?? {})) {
    if (!held["name"]) heldBy.set(`${String(held["holder"])}|${String(held["item"])}`, String(held["id"]));
  }
  const heldAt = (actor: unknown, item: unknown): string => {
    const key = `${String(actor)}|${String(item)}`;
    let id = heldBy.get(key);
    if (!id) { id = create("held_item", { holder: actor, item }); heldBy.set(key, id); }
    return id;
  };
  const links = new Set<string>();
  const gone = new Set<string>();
  for (const [key, flow] of flows) {
    const reason = !flow["item"] ? "item" : flow["source"] === flow["destination"] ? "source" : undefined;
    const from = reason ? "" : heldAt(flow["source"], flow["item"]);
    const to = reason ? "" : heldAt(flow["destination"], flow["item"]);
    const link = `${from}|${to}|${String(flow["route"] ?? "")}`;
    const refused = reason ?? (links.has(link) ? "duplicate" : undefined);
    if (refused) {
      drop("flow", refused);
      delete data["flow"]![key];
      gone.add(String(flow["id"] ?? key));
      continue;
    }
    links.add(link);
    flow["from_held_item"] = from;
    flow["to_held_item"] = to;
    delete flow["source"]; delete flow["destination"]; delete flow["item"];
  }
  const taken = new Set<string>();
  for (const [key, conversion] of conversions) {
    if (conversion["from_item"] === conversion["to_item"] || !conversion["actor"]) {
      drop("conversion", "to_item");
      delete data["conversion"]![key];
      continue;
    }
    const link = `${String(conversion["actor"])}|${String(conversion["from_item"])}|${String(conversion["to_item"])}`;
    if (taken.has(link)) { drop("conversion", "duplicate"); delete data["conversion"]![key]; continue; }
    taken.add(link);
    conversion["from_held_item"] = heldAt(conversion["actor"], conversion["from_item"]);
    conversion["to_held_item"] = heldAt(conversion["actor"], conversion["to_item"]);
    delete conversion["actor"]; delete conversion["from_item"]; delete conversion["to_item"];
  }
  // A graph shows the network, or the inside of its context actor. Showing other actors, and folding one, are gone.
  for (const graph of Object.values(data["flow_graph"] ?? {})) {
    const context = graph["context_actor"];
    if (typeof context === "string" && actors.some((actor) => String(actor["id"]) === context)) graph["actor"] = context;
    delete graph["context_actor"];
    if (graph["show_external"]) drop("flow_graph", "show_external");
    delete graph["show_external"];
  }
  for (const node of Object.values(data["graph_node"] ?? {})) {
    if (node["collapsed"]) drop("graph_node", "collapsed");
    delete node["collapsed"];
    // The lane a node once named was a record of the graph; the lane of a node is now derived from its scope.
    delete node["lane"];
  }
  // The group of a lane and its order were held by the style of its scope: they are now on each lane.
  for (const style of Object.values(data["graph_lane_style"] ?? {})) {
    const { group, group_index } = style;
    delete style["group"]; delete style["group_index"];
    if (typeof group !== "string" || !group) continue;
    for (const lane of Object.values(data["graph_lane"] ?? {})) {
      if (lane["scope"] === style["scope"]) { lane["group"] = group; if (group_index !== undefined) lane["group_index"] = group_index; }
    }
  }
  // What was drawn on, or said about, a dropped flow goes with it.
  for (const [schema, property] of [["graph_edge", "flow"], ["note", "annotated"]] as const) {
    for (const [key, instance] of Object.entries(data[schema] ?? {})) {
      if (typeof instance[property] !== "string" || !gone.has(instance[property] as string)) continue;
      drop(schema, property);
      delete data[schema]![key];
      dropped.add(instance);
    }
  }
  return dropped;
}

/** Converts `dump`, which it leaves untouched; `modules` come dependencies first. */
export function convertLegacyDump(dump: unknown, modules: readonly ConvertibleModule[]): ConvertedDocument {
  const { dataset = {}, data = {} } = structuredClone(dump) as LegacyDump;
  const index = schemaIndex(modules);
  const moved = moveBidirectional(data);
  const instances: Record<string, Instance[]> = {};
  const dropped = new Map<string, DroppedData>();
  const drop = (schema: string, property?: string, count = 1) => {
    const key = `${schema}/${property ?? ""}`;
    const entry = dropped.get(key) ?? { schema, ...(property ? { property } : {}), count: 0 };
    entry.count += count;
    dropped.set(key, entry);
  };
  if (index.has("held_item")) {
    toHolders(data);
    toHeldItems(data, drop);
  }
  for (const [schema, byKey] of Object.entries(data)) {
    const list = Object.values(byKey);
    if (list.length === 0) continue;
    const info = index.get(schema);
    if (!info) {
      drop(schema, undefined, list.length);
      continue;
    }
    instances[info.qualified] = list.map((instance) =>
      Object.fromEntries(
        Object.entries(renameDisplayName(instance, info)).filter(([property]) => {
          if (property === info.relation) return false;
          if (info.properties.has(property)) return true;
          if (!(property === "bidirectional" && moved.has(instance))) drop(schema, property);
          return false;
        }),
      ),
    );
  }
  // Actors and routes share their names: the second of the two that have one is renamed.
  const shared = ["scflow.actor", "scflow.route"];
  const infoOf = (schema: string) => [...index.values()].find((entry) => entry.qualified === schema);
  uniqueNames(shared.flatMap((schema) => instances[schema] ?? []), infoOf("scflow.actor"));
  for (const [schema, list] of Object.entries(instances)) if (!shared.includes(schema)) uniqueNames(list, infoOf(schema));
  return {
    sections: {
      modules: Object.fromEntries(modules.map(({ manifest, digest }) => [manifest.name, { version: manifest.version, digest }])),
      model: Object.fromEntries(modules.map(({ manifest }) => [manifest.name, manifest])),
      data: { ...dataset, instances },
    },
    dropped: [...dropped.values()],
  };
}
