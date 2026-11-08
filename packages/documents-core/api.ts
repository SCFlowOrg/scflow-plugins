/**
 * The public API of the `documents` plugin, as business plugins see it
 * through `ctx.useApi<DocumentsApi>("documents")`. Type-only: importing it
 * adds nothing to a bundle.
 */
import type { DocumentMeta, DocumentView, DocumentsModel } from "./index";

/** A plugin callback may answer now or later: `documents` always awaits it. */
export type MaybePromise<T> = T | Promise<T>;

export interface DocumentsReadable<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

/**
 * A plugin's transactional store, driven by `documents` around every user
 * transaction. `D` is opaque and JSON-serializable. Order per transaction:
 * `begin` → (handlers edit, or `revert(delta)` for undo/redo) → `prepare`
 * (may throw to veto) → `commit` | `rollback`. The delta `prepare` returns
 * for a transaction containing `revert(d)` must be the inverse of `d`.
 * Stacks only change at commit.
 */
export interface DocumentHistory<D = unknown> {
  begin(docId: string, label?: string): Promise<void>;
  /** Phase 1, may throw to veto. `delta` = what changed since begin (null if nothing). */
  prepare(docId: string): Promise<{ changed: boolean; delta: D | null }>;
  /** Phase 2, must not fail. */
  commit(docId: string): Promise<void>;
  /** Discard every change since begin. */
  rollback(docId: string): Promise<void>;
  /** Apply the inverse of `delta` in the current transaction. Throws `stale_delta` if the state doesn't match. */
  revert(docId: string, delta: D): Promise<void>;
}

/** True for the error `revert` throws when a delta no longer applies. */
export function isStaleDelta(error: unknown): boolean {
  if (!error || typeof error !== "object") return error === "stale_delta";
  const value = error as { code?: unknown; message?: unknown };
  return value.code === "stale_delta" || value.message === "stale_delta";
}

/** A kind of document one plugin owns (a note, a project…). */
export interface DocumentTypeDefinition {
  id: string;
  /** i18n key (already namespaced) or plain text, shown in "New". */
  title: string;
  /** Extensions offered by the file dialogs. */
  extensions?: string[] | undefined;
  /** Default file extension for "Save as" (no dot), e.g. "note.json". */
  defaultExtension?: (() => string) | undefined;
  /** Put a new, empty document in memory. */
  create(docId: string): MaybePromise<void>;
  /** The `type` of the file, as `publisher:type`. Default: `id`. */
  fileType?: string | undefined;
  /**
   * Top-level file sections this type owns. Default: `["data"]`, which holds a
   * dataset; a type with other content declares its own key. With one section
   * `load` and `save` use its value, with several an object by key.
   */
  sections?: string[] | undefined;
  /** Sections of the `data` of an `app-document` file, when not the only section. */
  convertData?: ((data: unknown) => Record<string, unknown>) | undefined;
  /** Data version of an open document, `<major>.<minor>`, saved in the section `ui`. */
  dataVersion?: ((docId: string) => string | undefined) | undefined;
  /** Whether the references of a view still hold; asked when the data version changed. */
  viewExists?: ((docId: string, view: DocumentView) => boolean) | undefined;
  /** Put a document read from a file in memory, from its sections. */
  load(docId: string, data: unknown): MaybePromise<void>;
  /** What goes into its sections when saving. */
  save(docId: string): MaybePromise<unknown>;
  /**
   * Read a file written before the envelope existed. Return `null` when the
   * text is not one of yours.
   */
  parseLegacy?: ((text: string) => MaybePromise<{ data: unknown; title?: string | undefined } | null>) | undefined;
  /**
   * Transactional store driving undo / redo with deltas. Preferred over
   * `snapshot` / `restore` when present.
   */
  history?: DocumentHistory | undefined;
  /** Fallback: everything undo restores (JSON). Omit both to opt out. */
  snapshot?: ((docId: string) => MaybePromise<unknown>) | undefined;
  restore?: ((docId: string, snapshot: unknown) => MaybePromise<void>) | undefined;
  /** Drop the in-memory data of a closed document. */
  dispose(docId: string): MaybePromise<void>;
  /** View types created for a brand new document (e.g. `["editor"]`). */
  defaultViews?: string[] | undefined;
}

/** A kind of view that can be created inside documents. */
export interface ViewTypeDefinition {
  /** Unique id, used in view keys: `tasks` gives `tasks:1`, `tasks:2`… */
  id: string;
  /** Registered work-area view (`<pluginId>:<viewId>`). */
  viewId: string;
  /** i18n key (already namespaced) or plain text, shown in "New view". */
  title: string;
  /** View engine (`table`, `graph`, `map`…): groups the type in the document tree. */
  engine?: string | undefined;
  /** Several instances per document. Default: false for tables, true otherwise. */
  multiple?: boolean | undefined;
}

/** Whether a view type allows several instances in one document. */
export function isMultiple(type: Pick<ViewTypeDefinition, "engine" | "multiple"> | undefined): boolean {
  if (!type) return true;
  return type.multiple ?? type.engine !== "table";
}

/** What one view type offers for one document. */
export interface ViewTypeOffer {
  typeId: string;
  /** Extra tab params (an entity name…), also used to label the entry. */
  params?: Record<string, unknown> | undefined;
  /** Menu label override (i18n key or text). */
  title?: string | undefined;
}

/** Decides, per document, which view types to offer. */
export interface ViewTypeProvider {
  viewTypesFor(document: DocumentMeta): ViewTypeOffer[];
  /** Notify when the offers may have changed (an entity appeared…). */
  subscribe?: ((listener: () => void) => () => void) | undefined;
}

/** Extra data another plugin stores in the same file. */
export interface DocumentExtension {
  /** The key of its section in the file. */
  id: string;
  save(document: DocumentMeta): MaybePromise<unknown>;
  load(document: DocumentMeta, value: unknown): MaybePromise<void>;
  dispose?: ((docId: string) => MaybePromise<void>) | undefined;
}

export interface DocumentsApi {
  /** Open documents, active one, views: reactive. */
  model: DocumentsReadable<DocumentsModel>;
  registerDocumentType(type: DocumentTypeDefinition): () => void;
  registerViewTypes(types: ViewTypeDefinition[], provider?: ViewTypeProvider): () => void;
  registerExtension(extension: DocumentExtension): () => void;
  /** Mark a document modified outside a user transaction. */
  markDirty(docId: string): void;
  /** The document of a view context (`params.docId`), else the active one. */
  docIdOf(context?: Record<string, unknown> | undefined): string | null;
}
