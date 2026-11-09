/** Resolve authored inheritance for UI generation. */
export interface AuthoredSchema {
  name: string;
  extends?: string;
  properties?: Record<string, any>[];
  [key: string]: any;
}

export function effectiveSchemas(schemas: AuthoredSchema[]): AuthoredSchema[] {
  const byName = new Map(schemas.map((schema) => [schema.name, schema]));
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
    for (const property of schema.properties ?? []) properties.set(property.name, property);
    const result = { ...schema, properties: [...properties.values()] };
    visiting.delete(schema.name);
    resolved.set(schema.name, result);
    return result;
  }
  return schemas.map(resolve);
}
