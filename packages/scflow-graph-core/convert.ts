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
  for (const [schema, list] of Object.entries(instances)) uniqueNames(list, [...index.values()].find((entry) => entry.qualified === schema));
  return {
    sections: {
      modules: Object.fromEntries(modules.map(({ manifest, digest }) => [manifest.name, { version: manifest.version, digest }])),
      model: Object.fromEntries(modules.map(({ manifest }) => [manifest.name, manifest])),
      data: { ...dataset, instances },
    },
    dropped: [...dropped.values()],
  };
}
