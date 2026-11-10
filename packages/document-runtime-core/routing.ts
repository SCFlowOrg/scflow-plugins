/**
 * The action each table edit runs, read from the `crud` a schema declares and
 * from `updated_by`, under the conventions of generated actions. Nothing is
 * guessed from the parameters of an action.
 */
type Json = Record<string, any>;

export interface RoutingManifest {
  namespace?: unknown;
  schemas?: Json[];
}

export interface EditRoute {
  action: string;
  param: string;
}

const shortName = (name: unknown) => {
  const text = String(name ?? "");
  return text.slice(text.lastIndexOf(".") + 1);
};

/** A schema is named short (`actor`, table views) or qualified (`scflow.actor`, graph selections); both reach the same definition. */
function find(manifests: readonly RoutingManifest[], schema: string): { namespace: string; definition: Json } | undefined {
  const dot = schema.indexOf(".");
  const qualifier = dot >= 0 ? schema.slice(0, dot) : undefined;
  const name = dot >= 0 ? schema.slice(dot + 1) : schema;
  for (const manifest of manifests) {
    if (qualifier !== undefined && String(manifest.namespace) !== qualifier) continue;
    const definition = (manifest.schemas ?? []).find((entry) => entry.name === name);
    if (definition) return { namespace: String(manifest.namespace), definition };
  }
  return undefined;
}

function operation(namespace: string, definition: Json, name: "create" | "update" | "delete"): string | null {
  const declared = definition.crud?.[name];
  if (declared === "none") return null;
  return typeof declared === "string" && declared !== "generated" ? declared : `${namespace}/${name}_${definition.name}`;
}

function propertyOf(manifests: readonly RoutingManifest[], definition: Json, key: string): Json | undefined {
  const own = ((definition.properties ?? []) as Json[]).find((property) => property.name === key);
  if (own || !definition.extends) return own;
  const parent = find(manifests, shortName(definition.extends));
  return parent && propertyOf(manifests, parent.definition, key);
}

function facetRoute(manifests: readonly RoutingManifest[], schema: string, namespace: string, property: string): EditRoute | null {
  const manifest = manifests.find((entry) => String(entry.namespace) === namespace);
  const facet = (manifest?.schemas ?? []).find((entry) => entry.facet_of && shortName(entry.facet_of) === shortName(schema) && (entry.properties ?? []).some((p: Json) => p.name === property));
  if (!facet) return null;
  const action = operation(namespace, facet, "update");
  return action ? { action, param: property } : null;
}

/** The action of an edit of `key`, or `null` when the schema offers none. `namespace.property` names a facet. */
export function routeEdit(manifests: readonly RoutingManifest[], schema: string, key: string): EditRoute | null {
  const dot = key.indexOf(".");
  if (dot >= 0) return facetRoute(manifests, schema, key.slice(0, dot), key.slice(dot + 1));
  const found = find(manifests, schema);
  if (!found) return null;
  const updatedBy = propertyOf(manifests, found.definition, key)?.updated_by;
  if (typeof updatedBy === "string") return { action: updatedBy, param: key };
  const action = operation(found.namespace, found.definition, "update");
  return action ? { action, param: key } : null;
}

export function routeCreate(manifests: readonly RoutingManifest[], schema: string): string | null {
  const found = find(manifests, schema);
  return found ? operation(found.namespace, found.definition, "create") : null;
}

export function routeDelete(manifests: readonly RoutingManifest[], schema: string): string | null {
  const found = find(manifests, schema);
  return found ? operation(found.namespace, found.definition, "delete") : null;
}
