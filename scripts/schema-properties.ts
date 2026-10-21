/** Resolve authored inheritance and native extension fields for UI generation. */
export interface AuthoredSchema {
  name: string;
  extends?: string;
  properties?: Record<string, any>[];
  [key: string]: any;
}

/** Repair only absent extension fields with authored defaults, never existing values. */
export function missingExtensionDefaults(schema: AuthoredSchema | undefined, row: Record<string, unknown>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const property of schema?.properties ?? []) {
    if (property.__extension && row[property.name] === undefined && property.default_value !== undefined) {
      input[property.name] = structuredClone(property.default_value);
    }
  }
  return input;
}

export function effectiveSchemas(schemas: AuthoredSchema[]): AuthoredSchema[] {
  const byName = new Map(schemas.map((schema) => [schema.name, schema]));
  const extensions = new Map<string, AuthoredSchema[]>();
  for (const schema of schemas) {
    const link = schema.properties?.find((property) => property.extension === true);
    if (!link) continue;
    if (!byName.has(link.type)) throw new Error(`Unknown extension target: ${link.type}`);
    const list = extensions.get(link.type) ?? [];
    list.push(schema);
    extensions.set(link.type, list);
  }
  const resolved = new Map<string, AuthoredSchema>();
  const visiting = new Set<string>();
  function resolve(schema: AuthoredSchema): AuthoredSchema {
    const cached = resolved.get(schema.name);
    if (cached) return cached;
    if (visiting.has(schema.name)) throw new Error(`Cyclic schema inheritance: ${schema.name}`);
    visiting.add(schema.name);
    const parent = schema.extends ? byName.get(schema.extends) : undefined;
    if (schema.extends && !parent) throw new Error(`Unknown parent schema: ${schema.extends}`);
    const properties = new Map<string, Record<string, any>>();
    for (const property of parent ? resolve(parent).properties ?? [] : []) properties.set(property.name, property);
    for (const property of schema.properties ?? []) {
      if (properties.get(property.name)?.__extension) throw new Error(`Extension property collision: ${schema.name}.${property.name}`);
      properties.set(property.name, property);
    }
    for (const extension of extensions.get(schema.name) ?? []) {
      for (const property of extension.properties ?? []) {
        if (property.extension === true) continue;
        if (properties.has(property.name)) throw new Error(`Extension property collision: ${schema.name}.${property.name}`);
        properties.set(property.name, { ...property, __extension: extension.name });
      }
    }
    const result = { ...schema, properties: [...properties.values()] };
    visiting.delete(schema.name);
    resolved.set(schema.name, result);
    return result;
  }
  return schemas.map(resolve);
}