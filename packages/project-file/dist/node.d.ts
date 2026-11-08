/**
 * Reads and writes a project on disk, in either shape. The main entry of the
 * package holds the format and does no input or output.
 */
import { type Project, type ProjectFileOptions } from "./index.js";
/** Reads the project at `path`: a folder, or a single file. */
export declare function readProject(path: string, options?: ProjectFileOptions): Promise<Project>;
/** What `writeProject` takes. */
export interface WriteProjectOptions extends ProjectFileOptions {
    /** The shape to write. By default, a folder if `path` is one, or else the shape the project was read from. */
    shape?: "single" | "folder";
}
/** The paths `writeProject` changed, relative to a folder, or `path` itself for a single file. */
export interface WriteProjectResult {
    written: string[];
    removed: string[];
}
/** Writes a project at `path`. A file that already holds the right bytes is not touched. */
export declare function writeProject(path: string, project: Project, options?: WriteProjectOptions): Promise<WriteProjectResult>;
//# sourceMappingURL=node.d.ts.map