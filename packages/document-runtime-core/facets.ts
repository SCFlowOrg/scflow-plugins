/**
 * The properties of facets in tables and forms. A view is generated from the
 * schemas of its plugin; the columns of a facet are added when the plugin
 * starts, from the installed modules, and each document shows those of the
 * modules it uses. A cell names a value `namespace.property`.
 */
type Row = Record<string, unknown>;
type Json = Record<string, any>;

export interface FacetManifest {
  name?: unknown;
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
  // `color` and every `<something>_color`, such as the outline color of an edge.
  if (property.name === "color" || String(property.name).endsWith("_color")) return { type: "color" };
  if (property.name === "icon") return { type: "icon", config: { allowEmpty: true } };
  const scalar = (manifest.scalar_types ?? []).find((entry) => entry.name === shortName(property.type));
  if (Array.isArray(scalar?.enum)) {
    return { type: "enum", config: { options: scalar.enum.map((value: unknown) => ({ value: String(value), label: `${scalar.name}.${String(value) || "auto"}` })) } };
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
      const cells = ((facet.properties ?? []) as Json[]).filter((property) => property.ui_access !== "hidden").map((property, index) => ({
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

/** What `columnsByDocument` needs to know of the open documents. */
export interface DocumentModules {
  /** The modules of an open document; `undefined` when it is not open. */
  modulesOf(docId: string): readonly string[] | undefined;
  subscribe(listener: () => void): () => void;
}

interface ListSource {
  subscribe(listener: () => void): () => void;
  get(context: Json): unknown;
}

function documentOfContext(context: Json): string | undefined {
  const selection = context.selection?.context;
  const id = context.params?.docId ?? context.docId ?? selection?.docId ?? selection?.params?.docId;
  return typeof id === "string" ? id : undefined;
}

/**
 * Makes the columns and the fields holding a facet depend on the document:
 * each list becomes a `ref`, and a cell of a facet shows only for a document
 * using its module. Lists are cached so that a read keeps its identity.
 */
export function columnsByDocument<T extends Json>(
  ui: T,
  manifests: readonly FacetManifest[],
  documents: DocumentModules,
): { ui: T; values: Record<string, ListSource> } {
  const out = structuredClone(ui) as Json;
  const values: Record<string, ListSource> = {};
  const moduleOf = new Map(manifests.map((manifest) => [String(manifest.namespace), String(manifest.name)]));
  const moduleOfCell = (cell: Json) => {
    const key = String(cell.key);
    const dot = key.indexOf(".");
    return dot < 0 ? undefined : moduleOf.get(key.slice(0, dot));
  };
  const toSource = (list: Json[]): ListSource => {
    const cache = new Map<string, Json[]>();
    return {
      subscribe: (listener) => documents.subscribe(listener),
      get: (context) => {
        const docId = documentOfContext(context);
        const modules = docId === undefined ? undefined : documents.modulesOf(docId);
        if (!modules) return list;
        const key = [...modules].sort().join(" ");
        let shown = cache.get(key);
        if (!shown) {
          shown = list.filter((cell) => {
            const module = moduleOfCell(cell);
            return module === undefined || modules.includes(module);
          });
          cache.set(key, shown);
        }
        return shown;
      },
    };
  };
  const bind = (owner: Json, property: string, ref: string) => {
    const list = owner[property];
    if (!Array.isArray(list) || !list.some((cell) => moduleOfCell(cell) !== undefined)) return;
    values[ref] = toSource(list);
    owner[property] = { ref };
  };
  for (const view of out.views ?? []) if (view.config) bind(view.config, "columns", `facetColumns_${view.id}`);
  for (const form of out.propertyForms ?? []) bind(form, "fields", `facetFields_${form.id}`);
  return { ui: out as T, values };
}
