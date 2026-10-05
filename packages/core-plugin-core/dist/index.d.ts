/**
 * Pure runtime of `core-plugin`: one MCL dataset per document, a shared
 * built-in holding every plugin's schemas, undo / redo through core
 * transactions, and a filtered `MclAccess`. No kernel, no React: testable
 * with `bun test`.
 */
import { type ApiSession, type AuthoredCommand, type MclAccess } from "@scfloworg/core";
import type { SchemaPackage } from "./types.js";
export type * from "./types.js";
/** Same shape as `DocumentHistory` of `documents` (structural, no kernel import). */
export interface CoreHistory {
    begin(docId: string, label?: string): Promise<void>;
    prepare(docId: string): Promise<{
        changed: boolean;
        delta: unknown | null;
    }>;
    commit(docId: string): Promise<void>;
    rollback(docId: string): Promise<void>;
    revert(docId: string, delta: unknown): Promise<void>;
}
export interface CoreRuntime {
    readonly builtin: string;
    readonly session: ApiSession;
    readonly mcl: MclAccess;
    readonly history: CoreHistory;
    init(): Promise<void>;
    locatorOf(docId: string): string;
    isOpen(docId: string): boolean;
    onChange(docId: string | null, listener: (docId: string) => void): () => void;
    registerSchemas(pluginId: string, schemas: SchemaPackage | Record<string, unknown>[]): Promise<void>;
    createDocument(docId: string): Promise<string>;
    loadDocument(docId: string, data: unknown): Promise<string>;
    saveDocument(docId: string): Promise<unknown>;
    disposeDocument(docId: string): Promise<void>;
}
export declare class CoreAccessError extends Error {
    code: string;
    constructor(code: string, message: string);
}
export declare function commandKind(command: AuthoredCommand): string | undefined;
export interface CoreRuntimeOptions {
    /** Area of the `js` format; one built-in per area. Default "app". */
    area?: string;
}
export declare function createCoreRuntime(options?: CoreRuntimeOptions): CoreRuntime;
