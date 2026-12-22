/**
 * The content of a document as an AI trace keeps it, and back to the sections of
 * a file. The same content gives the same state: no version and no date, the
 * business records by their id, which the recorded actions name, and the graph
 * records, whose ids nothing names and a replay creates anew, by what they draw.
 */

type Row = Record<string, unknown>;

export interface DocumentContent {
  modules: string[];
  languages?: unknown;
  /** Schema, then the key of a record, then the record. */
  instances: Record<string, Record<string, Row>>;
}

/** What tells a graph record from the others of its schema; `graph` is kept by id, its `flow_graph` being a record by id. */
const GRAPH_KEYS: Record<string, readonly string[]> = {
  "graph.graph_lane": ["graph", "scope"],
  "graph.graph_node": ["graph", "kind", "actor", "item_at_actor", "transformation", "scope"],
  "graph.graph_edge": ["graph", "kind", "actor", "other_actor", "scope", "other_scope", "flow_type", "domain", "route", "route_stop", "flow", "conversion", "transformation_line"],
  "graph.graph_annotation": ["graph", "note"],
};

type Sections = Record<string, unknown>;

export function contentOfSections(sections: Sections): DocumentContent {
  const data = sections.data as { languages?: unknown; instances?: Record<string, Row[]> };
  const instances: DocumentContent["instances"] = {};
  for (const [schema, rows] of Object.entries(data.instances ?? {})) {
    const natural = GRAPH_KEYS[schema];
    const byKey: Record<string, Row> = {};
    const entries = rows.map((row): [string, Row] => {
      if (!natural) return [String(row.id), row];
      const { id: _id, ...rest } = row;
      return [JSON.stringify(natural.map((name) => rest[name] ?? null)), rest];
    });
    entries.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    for (const [key, row] of entries) {
      let unique = key;
      for (let n = 2; unique in byKey; n++) unique = `${key}#${n}`;
      byKey[unique] = row;
    }
    if (entries.length) instances[schema] = byKey;
  }
  return {
    modules: Object.keys(sections.model as Sections).sort(),
    ...(data.languages === undefined ? {} : { languages: data.languages }),
    instances,
  };
}

/** The sections of `content`, from those of an empty document with the same modules. */
export function sectionsOfContent(empty: Sections, content: DocumentContent): Sections {
  const instances = Object.fromEntries(
    Object.entries(content.instances).map(([schema, rows]) => [
      schema,
      Object.values(rows).map((row) => (GRAPH_KEYS[schema] ? { id: crypto.randomUUID(), ...row } : row)),
    ]),
  );
  return {
    ...empty,
    data: { ...(empty.data as object), ...(content.languages === undefined ? {} : { languages: content.languages }), instances },
  };
}
