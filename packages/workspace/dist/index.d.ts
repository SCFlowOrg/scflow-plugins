/**
 * The workspace: documents, their sections, transactions and undo, over an
 * environment and the `file` format, with no UI (see `docs/workspace.md`).
 * This entry works on disk paths; `@scfloworg/workspace/browser` on sections in
 * memory.
 */
import type { Environment } from "@scfloworg/environment";
import type { FileFormat } from "@scfloworg/format-file";
import type { WriteProjectResult } from "@scfloworg/project-file/node";
import { type BaseDocument, type NewDocumentOptions } from "./document.js";
export { WorkspaceError } from "./document.js";
export type { BaseDocument, DocumentTransaction, WorkspaceErrorCode } from "./document.js";
/** An open document. */
export interface Document extends BaseDocument {
    /** The absolute path of the project. */
    readonly path: string;
    save(): Promise<WriteProjectResult>;
}
/** What `workspace.create` takes. */
export interface CreateDocumentOptions extends NewDocumentOptions {
    path: string;
    /** The name of the dataset, an identifier; derived from the path by default. */
    name?: string;
}
/** The documents of a host. */
export interface Workspace {
    create(options: CreateDocumentOptions): Promise<Document>;
    open(path: string, options?: {
        readOnly?: boolean;
    }): Promise<Document>;
    get(path: string): Document | undefined;
    list(): Document[];
}
/** What `createWorkspace` takes. */
export interface WorkspaceOptions {
    environment: Environment;
    /** The format that holds the projects, one of the formats of `environment`. */
    file: FileFormat;
}
/** Creates a workspace. Fails with `unknown_format` when `file` is not a format of `environment`. */
export declare function createWorkspace(options: WorkspaceOptions): Workspace;
//# sourceMappingURL=index.d.ts.map