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
  const index = new Map<string, SchemaInfo>();
  for (const { manifest } of modules) {
    for (const schema of manifest.schemas) {
      index.set(schema.name as string, {
        qualified: `${manifest.namespace}.${schema.name}`,
        properties: new Set(["id", "name", ...propertiesOf(schema.name as string)]),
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
        Object.entries(instance).filter(([property]) => {
          if (property === info.relation) return false;
          if (info.properties.has(property)) return true;
          if (!(property === "bidirectional" && moved.has(instance))) drop(schema, property);
          return false;
        }),
      ),
    );
  }
  return {
    sections: {
      modules: Object.fromEntries(modules.map(({ manifest, digest }) => [manifest.name, { version: manifest.version, digest }])),
      model: Object.fromEntries(modules.map(({ manifest }) => [manifest.name, manifest])),
      data: { ...dataset, instances },
    },
    dropped: [...dropped.values()],
  };
}
