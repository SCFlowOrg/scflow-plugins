/**
 * documents-core — the pure half of the `documents` plugin: what an open
 * document is, the views created inside it, the file envelope and the
 * undo / redo stacks. No kernel, no React: unit-testable, and the types of the
 * `documents` public API that business plugins program against.
 */
export * from "./history";
export * from "./file";
export * from "./api";

/** A view created inside a document: `tasks:2` is the second tasks view. */
export interface DocumentView {
  /** `<typeId>:<n>`, unique inside the document. */
  key: string;
  typeId: string;
  /** Extra tab parameters given by the view-type provider (e.g. an entity). */
  params?: Record<string, unknown> | undefined;
  /** Free title chosen by the user; default is `<document>:<key>`. */
  title?: string | undefined;
}

/** What is persisted about an open document: never its data. */
export interface DocumentMeta {
  id: string;
  /** Document type id, owned by one plugin (`note`…). */
  typeId: string;
  title: string;
  path?: string | undefined;
  dirty?: boolean | undefined;
  undoDepth?: number | undefined;
  redoDepth?: number | undefined;
  views: DocumentView[];
}

export interface DocumentsModel {
  documents: DocumentMeta[];
  activeDocId: string | null;
  /** View last activated per document, for the tree highlight. */
  activeViewKey?: Record<string, string> | undefined;
}

export const initialDocumentsModel: DocumentsModel = {
  documents: [],
  activeDocId: null,
};

export function findDocument(
  model: DocumentsModel,
  docId: string | null | undefined,
): DocumentMeta | undefined {
  return model.documents.find((document) => document.id === docId);
}

function mapDocument(
  model: DocumentsModel,
  docId: string,
  change: (document: DocumentMeta) => DocumentMeta,
): DocumentsModel {
  return {
    ...model,
    documents: model.documents.map((document) =>
      document.id === docId ? change(document) : document,
    ),
  };
}

export function addDocument(
  model: DocumentsModel,
  input: { id: string; typeId: string; title: string; path?: string | undefined; views?: DocumentView[] },
): DocumentsModel {
  const document: DocumentMeta = {
    id: input.id,
    typeId: input.typeId,
    title: input.title,
    ...(input.path !== undefined ? { path: input.path } : {}),
    views: input.views ?? [],
  };
  return {
    ...model,
    documents: [...model.documents.filter((entry) => entry.id !== input.id), document],
    activeDocId: input.id,
  };
}

export function removeDocument(model: DocumentsModel, docId: string): DocumentsModel {
  const { [docId]: _gone, ...activeViewKey } = model.activeViewKey ?? {};
  return {
    documents: model.documents.filter((document) => document.id !== docId),
    activeDocId: model.activeDocId === docId ? null : model.activeDocId,
    activeViewKey,
  };
}

export function keepDocuments(model: DocumentsModel, ids: string[]): DocumentsModel {
  const keep = new Set(ids);
  return {
    ...model,
    documents: model.documents.filter((document) => keep.has(document.id)),
    activeDocId: model.activeDocId && keep.has(model.activeDocId) ? model.activeDocId : null,
  };
}

export function setDirty(model: DocumentsModel, docId: string, dirty: boolean): DocumentsModel {
  return mapDocument(model, docId, (document) => ({ ...document, dirty }));
}

export function renameDocument(model: DocumentsModel, docId: string, title: string): DocumentsModel {
  const trimmed = title.trim();
  if (!trimmed) return model;
  return mapDocument(model, docId, (document) => ({ ...document, title: trimmed }));
}

export function markSaved(
  model: DocumentsModel,
  docId: string,
  title: string,
  path: string | undefined,
): DocumentsModel {
  return mapDocument(model, docId, (document) => ({ ...document, title, path, dirty: false }));
}

export function selectDocument(
  model: DocumentsModel,
  docId: string | null,
  viewKey?: string,
): DocumentsModel {
  return {
    ...model,
    activeDocId: docId,
    ...(docId && viewKey
      ? { activeViewKey: { ...(model.activeViewKey ?? {}), [docId]: viewKey } }
      : {}),
  };
}

export function setHistoryDepths(
  model: DocumentsModel,
  depths: Record<string, { undo: number; redo: number }>,
): DocumentsModel {
  return {
    ...model,
    documents: model.documents.map((document) => {
      const depth = depths[document.id] ?? { undo: 0, redo: 0 };
      return { ...document, undoDepth: depth.undo, redoDepth: depth.redo };
    }),
  };
}

/** First free `<typeId>:<n>` key (n starts at 1). */
export function nextViewKey(views: DocumentView[], typeId: string): string {
  const used = new Set(views.map((view) => view.key));
  let n = 1;
  while (used.has(`${typeId}:${n}`)) n += 1;
  return `${typeId}:${n}`;
}

export function addView(
  model: DocumentsModel,
  docId: string,
  input: { typeId: string; params?: Record<string, unknown> | undefined; key?: string },
): { model: DocumentsModel; view: DocumentView | undefined } {
  const document = findDocument(model, docId);
  if (!document) return { model, view: undefined };
  const view: DocumentView = {
    key: input.key ?? nextViewKey(document.views, input.typeId),
    typeId: input.typeId,
    ...(input.params && Object.keys(input.params).length ? { params: input.params } : {}),
  };
  return {
    model: mapDocument(model, docId, (entry) => ({ ...entry, views: [...entry.views, view] })),
    view,
  };
}

export function removeView(model: DocumentsModel, docId: string, key: string): DocumentsModel {
  return mapDocument(model, docId, (document) => ({
    ...document,
    views: document.views.filter((view) => view.key !== key),
  }));
}

export function renameView(
  model: DocumentsModel,
  docId: string,
  key: string,
  title: string,
): DocumentsModel {
  const trimmed = title.trim();
  return mapDocument(model, docId, (document) => ({
    ...document,
    views: document.views.map((view) => {
      if (view.key !== key) return view;
      const { title: _old, ...rest } = view;
      return trimmed ? { ...rest, title: trimmed } : rest;
    }),
  }));
}

/** Title shown for a view: its own title, or `<document>:<type>:<n>`. */
export function viewTitle(document: Pick<DocumentMeta, "title">, view: DocumentView): string {
  return view.title ?? `${document.title}:${view.key}`;
}

/** Work-area tab id of a view instance. */
export const viewTabId = (docId: string, key: string) => `documents:${docId}:${key}`;

/** Read `{ docId, key }` back out of a tab id built by `viewTabId`. */
export function parseViewTabId(
  tabId: string | undefined,
  model: DocumentsModel,
): { docId: string; key: string } | undefined {
  if (!tabId?.startsWith("documents:")) return undefined;
  const rest = tabId.slice("documents:".length);
  const document = model.documents.find((entry) => rest.startsWith(`${entry.id}:`));
  if (!document) return undefined;
  return { docId: document.id, key: rest.slice(document.id.length + 1) };
}
