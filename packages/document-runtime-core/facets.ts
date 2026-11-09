/**
 * The properties of facets in tables and forms. A view is generated from the
 * schemas of its plugin; the columns of a facet are added when the plugin
 * starts, from the installed modules. A cell names a value `namespace.property`.
 */
type Row = Record<string, unknown>;
type Json = Record<string, any>;

export interface FacetManifest {
  namespace?: unknown;
  schemas?: Json[];
  scalar_types?: Json[];
}

const shortName = (name: unknown) => {
  const text = String(name ?? "");
  return text.slice(text.lastIndexOf(".") + 1);
};

/** Adds `namespace.property` beside each value of a facet, as the cells of a table read them. */
export function flattenFacets(row: Row, namespaces: readonly string[]): Row {
  const out: Row = { ...row };
  for (const namespace of namespaces) {
    const values = row[namespace];
    if (!values || typeof values !== "object" || Array.isArray(values)) continue;
    for (const [key, value] of Object.entries(values)) out[`${namespace}.${key}`] = value;
  }
  return out;
}

/** The input of an edit of a column, nested under its namespace for a facet. */
export function facetPatch(key: string, value: unknown): Row {
  const dot = key.indexOf(".");
  return dot < 0 ? { [key]: value } : { [key.slice(0, dot)]: { [key.slice(dot + 1)]: value } };
}

function cellType(property: Json, manifest: FacetManifest): Json {
  if (property.name === "color") return { type: "color" };
  if (property.name === "icon") return { type: "icon", config: { allowEmpty: true } };
  const scalar = (manifest.scalar_types ?? []).find((entry) => entry.name === shortName(property.type));
  if (Array.isArray(scalar?.enum)) {
    return { type: "enum", config: { options: scalar.enum.map((value: unknown) => ({ value: String(value), label: `${scalar.name}.${String(value)}` })) } };
  }
  if (property.type === "boolean") return { type: "boolean" };
  if (property.type === "number" || property.type === "integer") return { type: "number" };
  return { type: "text" };
}

function addMissing(list: Json[], entries: Json[]): void {
  for (const entry of entries) if (!list.some((existing) => existing.key === entry.key)) list.push(entry);
}

/** A copy of a UI manifest whose tables and forms also show the facets of their schema. */
export function addFacetColumns<T extends Json>(ui: T, manifests: readonly FacetManifest[]): T {
  const out = structuredClone(ui) as Json;
  for (const manifest of manifests) {
    for (const facet of (manifest.schemas ?? []).filter((schema) => schema.facet_of)) {
      const target = shortName(facet.facet_of);
      const cells = ((facet.properties ?? []) as Json[]).map((property, index) => ({
        key: `${String(manifest.namespace)}.${String(property.name)}`,
        ...cellType(property, manifest),
        title: `${target}.${String(property.name)}`,
        order: 500 + index * 10,
      }));
      const editable = facet.crud?.update !== "none";
      const view = (out.views ?? []).find((entry: Json) => entry.id === target && entry.config?.columns);
      if (view) addMissing(view.config.columns, cells.map((cell) => ({ ...cell, editable })));
      const form = (out.propertyForms ?? []).find((entry: Json) => entry.id === target);
      if (form) addMissing(form.fields, cells.map(({ title, ...cell }) => ({ ...cell, label: title, ...(editable ? {} : { readonly: true }) })));
    }
  }
  return out as T;
}
