/**
 * What the entries of the workspace share: a document, its transactions and its
 * undo, wherever its sections are kept. Nothing from Node is reached from here.
 */
import type { ActionOutcome, Environment, OpenDataset } from "@scfloworg/environment";
import type { ProjectFormat } from "@scfloworg/format-file/browser";
/** The refusals of the workspace. */
export type WorkspaceErrorCode = "unknown_format" | "transaction_open" | "no_transaction" | "reserved_section" | "read_only_document" | "document_open";
/** Every refusal of the workspace itself. */
export declare class WorkspaceError extends Error {
    readonly code: WorkspaceErrorCode;
    constructor(code: WorkspaceErrorCode, message: string);
}
/** What a transaction function receives. */
export interface DocumentTransaction {
    run(id: string, params?: unknown): Promise<ActionOutcome>;
}
/** An open document, wherever its sections are kept. */
export interface BaseDocument {
    readonly locator: string;
    /** The dataset of the document, for reads. A write goes through the document, for its undo. */
    readonly dataset: OpenDataset;
    readonly readOnly: boolean;
    /** The modules whose embedded manifest does not match its digest. */
    readonly handEdited: readonly string[];
    type: string;
    title: string;
    /** The section `key`, or `undefined`. */
    section(key: string): unknown;
    /** Writes a section that does not belong to the dataset. */
    setSection(key: string, value: unknown): void;
    /** Runs an action, as one undo step, or as part of the open transaction. */
    run(id: string, params?: unknown): Promise<ActionOutcome>;
    /**
     * Replaces the ordered languages of the document (`languages` of its
     * dataset), as one undo step, or as part of the open transaction. Fails with
     * `constraint_violation` for a bad code or a duplicate, and with
     * `read_only_dataset` on a read-only document.
     */
    setLanguages(languages: readonly string[]): Promise<{
        changed: boolean;
    }>;
    /** Runs `body` in one transaction, rolled back if it throws. */
    transaction<T>(label: string, body: (tx: DocumentTransaction) => Promise<T>): Promise<T>;
    begin(label: string): Promise<void>;
    prepare(): Promise<{
        changed: boolean;
    }>;
    commit(): Promise<void>;
    rollback(): Promise<void>;
    /**
     * Adds an installed module and its missing dependencies, and gives the keys
     * added. It stays out of the undo history, and the steps of the history still
     * revert. Fails with `read_only_document` and `transaction_open`, and as
     * `addModule` of the dataset does.
     */
    addModule(key: string): Promise<string[]>;
    /** Undoes the last step, and gives `false` when there is none. */
    undo(): Promise<boolean>;
    /** Redoes the last undone step, and gives `false` when there is none. */
    redo(): Promise<boolean>;
    /** The labels of both stacks, the next step last. */
    history(): {
        undo: string[];
        redo: string[];
    };
    /** Forgets the document. What was not saved is lost. */
    close(): Promise<void>;
}
/** What creating any document takes. */
export interface NewDocumentOptions {
    /** The keys of the installed modules; their dependencies are added. */
    modules: readonly string[];
    /** The type of document, as `publisher:type`. */
    type: string;
    title: string;
    /** The ordered languages of the texts, the first being the source language; a host passes the language of its user interface. */
    languages?: readonly string[];
}
/** The checks a document gives an entry for what the entry adds to it. */
export interface DocumentGuards {
    refuseIfReadOnly(what: string): void;
    refuseIfOpen(what: string): void;
}
/** The name of a dataset derived from `text`: an identifier. */
export declare function datasetNameOf(text: string): string;
/** What the entries of a workspace stand on. */
export interface DocumentHost<D extends BaseDocument> {
    environment: Environment;
    file: ProjectFormat;
    /** The open documents, by the key of the project in `file`. */
    documents: Map<string, D>;
}
/** Fails with `unknown_format` when `file` is not a format of `environment`. */
export declare function requireFormat(environment: Environment, file: ProjectFormat): void;
/** The locator of the project at `key` in `file`. */
export declare function locatorOf(file: ProjectFormat, key: string): string;
/**
 * Makes the document of the project at `path` and registers it. `extras` gives
 * what its entry adds to it.
 */
export declare function makeDocument<D extends BaseDocument>(host: DocumentHost<D>, path: string, dataset: OpenDataset, handEdited: string[], extras: (guards: DocumentGuards) => Omit<D, keyof BaseDocument>): D;
/** Creates the document of a new project at `key`. */
export declare function createDocument<D extends BaseDocument>(host: DocumentHost<D>, key: string, options: NewDocumentOptions & {
    name: string;
}, extras: (guards: DocumentGuards) => Omit<D, keyof BaseDocument>): Promise<D>;
/** Opens the project at `key`, which `file` can read. */
export declare function openDocument<D extends BaseDocument>(host: DocumentHost<D>, key: string, readOnly: boolean, extras: (guards: DocumentGuards) => Omit<D, keyof BaseDocument>): Promise<D>;
//# sourceMappingURL=document.d.ts.map