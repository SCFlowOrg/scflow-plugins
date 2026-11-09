/**
 * The `file` persistent format: a dataset stored in a project file.
 *
 * A dataset is read on its first use and held in memory. The disk is written
 * only by `save`, so a transaction or an undo never touches it. The format of
 * the file is specified in `packages/core/docs/spec/project-file.md`.
 */
import { type WriteProjectResult } from "@scfloworg/project-file/node";
import { type FileFormatOptions, type ProjectFormat } from "./projectFormat.js";
export type { FileFormatOptions, ProjectFormat } from "./projectFormat.js";
/** The refusal of `save` when another tool changed the project since it was read. */
export declare class FileFormatError extends Error {
    readonly code = "project_changed_on_disk";
    constructor(message: string);
}
/** The `file` format: a persistent format, with what a host needs to save. */
export interface FileFormat extends ProjectFormat {
    /**
     * Writes the dataset to its project, with every other section kept. Nothing is
     * written when nothing changed.
     * @throws `project_changed_on_disk` when the content on disk is not what was read.
     */
    save(rest: string, options?: {
        shape?: "single" | "folder";
    }): Promise<WriteProjectResult>;
}
/** Creates a `file` format with its own datasets. */
export declare function createFileFormat(options?: FileFormatOptions): FileFormat;
/** The default format, under the export name `--format-module` loaders read. */
export declare const format: FileFormat;
//# sourceMappingURL=index.d.ts.map