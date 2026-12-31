/**
 * The notes of a document as a panel lists them: the notes about the document
 * first, then the notes of the elements, each with the element it annotates.
 * Also what a graph draws of an element, to highlight it. Read only.
 */
import type { MclAccess, TextSearch, TextSearchResult } from "@scfloworg/core";

type Row = Record<string, unknown>;
type SearchAccess = MclAccess & { searchText(locator: string, search: TextSearch): Promise<TextSearchResult> };

/** Schemas extending `annotable`. */
export const ANNOTABLE = [
  "flow", "actor", "held_item", "transformation", "transformation_line", "item", "scope", "route", "route_stop",
  "source", "demand", "location", "actor_type", "item_type", "flow_type", "route_type", "scope_type", "transformation_type",
];

export interface ListedNote {
  id: string;
  content: Record<string, string>;
  /** Absent for a note about the document. */
  entity?: string;
  /** The schema of the element, without its namespace; `document` for a note about the document. */
  kind: string;
  /** The element's name, or what tells it apart when it has none; the title of a document note. */
  name: string;
}

const refOf = (value: unknown): string => (typeof value === "string" ? value : String((value as Row | null | undefined)?.id ?? ""));
const textOf = (value: unknown, language: string): string => {
  if (typeof value === "string") return value;
  const map = (value ?? {}) as Record<string, string>;
  return map[language] || map.en || Object.values(map).find(Boolean) || "";
};

export interface NoteFilter {
  /** Keeps the notes of these elements only; the notes about the document are then left out. */
  entities?: readonly string[];
  /** Plain text looked up in the notes, ignoring case and accents. */
  search?: string;
}

export async function listNotes(mcl: MclAccess, locator: string, language: string, filter: NoteFilter = {}): Promise<ListedNote[]> {
  const rows = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema: `scflow.${schema}` } as never)).after as Row[];
  let found: Set<string> | undefined;
  const pattern = filter.search?.trim().slice(0, 200);
  if (pattern) {
    const { hits } = await (mcl as SearchAccess).searchText(locator, { pattern, literal: true, schemas: ["scflow.note", "scflow.document_note"], limit: Number.MAX_SAFE_INTEGER });
    found = new Set(hits.map((hit) => String(hit.id)));
  }
  const kept = (note: Row) => !found || found.has(String(note.id));
  const elements = new Map<string, { kind: string; row: Row }>();
  for (const kind of ANNOTABLE) for (const row of await rows(kind)) elements.set(String(row.id), { kind, row });

  const nameOf = (id: string): string => {
    const element = elements.get(id);
    if (!element) return "";
    const { kind, row } = element;
    const own = textOf(row.name, language);
    const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
    switch (kind) {
      case "held_item": return join(nameOf(refOf(row.holder)), nameOf(refOf(row.item)), own);
      case "source":
      case "demand": return nameOf(refOf(row.held_item));
      case "transformation_line": return join(nameOf(refOf(row.transformation)), nameOf(refOf(row.held_item)));
      case "route_stop": return join(nameOf(refOf(row.route)), nameOf(refOf(row.actor)));
      case "flow": {
        const from = elements.get(refOf(row.from_held_item))?.row;
        const to = elements.get(refOf(row.to_held_item))?.row;
        const item = nameOf(refOf(from?.item));
        return `${nameOf(refOf(from?.holder))} → ${nameOf(refOf(to?.holder))}${item ? ` (${item})` : ""}`;
      }
      default: return own;
    }
  };

  const general: ListedNote[] = filter.entities ? [] : (await rows("document_note"))
    .filter(kept)
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((note) => ({ id: String(note.id), content: note.content as Record<string, string>, kind: "document", name: textOf(note.title, language) }));
  const wanted = filter.entities && new Set(filter.entities);
  const own = (await rows("note"))
    .filter((note) => kept(note) && (!wanted || wanted.has(refOf(note.annotated))))
    .map((note) => {
      const entity = refOf(note.annotated);
      return { id: String(note.id), content: note.content as Record<string, string>, entity, kind: elements.get(entity)?.kind ?? "", name: nameOf(entity) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, language));
  return [...general, ...own];
}

interface DrawnNode { id: string; actorId?: string; heldItemId?: string; itemId?: string; transformationId?: string; declarationId?: string }
interface DrawnEdge { id: string; kind?: string; flowId?: string; flowIds?: string[]; routeId?: string; routeIds?: string[]; transformationId?: string; transformationLineIds?: string[] }

/**
 * What is inside actors and routes: their held items with the sources and demands of those, their transformations with
 * their lines, and the flows that travel on a route. No flow is inside an actor, both ends of a flow never having the
 * same holder.
 */
export async function interiorOf(mcl: MclAccess, locator: string, holders: readonly string[]): Promise<string[]> {
  const rows = async (schema: string) => (await mcl.runCommand(locator, { kind: "query", schema: `scflow.${schema}` } as never)).after as Row[];
  const of = async (schema: string, field: string, owners: readonly string[]) => {
    const wanted = new Set(owners);
    return (await rows(schema)).filter((row) => wanted.has(refOf(row[field]))).map((row) => String(row.id));
  };
  const held = await of("held_item", "holder", holders);
  const transformations = await of("transformation", "holder", holders);
  return [
    ...held, ...await of("source", "held_item", held), ...await of("demand", "held_item", held),
    ...transformations, ...await of("transformation_line", "transformation", transformations),
    ...await of("flow", "route", holders),
  ];
}

/** The ids of every node and edge of a graph that draw an element. */
export function drawnAs(entity: string, nodes: readonly DrawnNode[], edges: readonly DrawnEdge[]): string[] {
  return [
    ...nodes.filter((n) => [n.actorId, n.heldItemId, n.itemId, n.transformationId, n.declarationId].includes(entity)),
    ...edges.filter((e) => e.flowId === entity || e.flowIds?.includes(entity) || (e.kind === "route_leg" && (e.routeIds ? e.routeIds.includes(entity) : e.routeId === entity))
      || e.transformationId === entity || e.transformationLineIds?.includes(entity)),
  ].map((view) => view.id);
}
