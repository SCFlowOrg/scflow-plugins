/**
 * What a host that reads projects from disk starts with, the CLI and the MCP
 * server alike: an environment, the file format, a workspace, and the modules
 * of a folder.
 */
import { type Environment } from "@scfloworg/environment";
import { type FileFormat } from "@scfloworg/format-file";
import type { SectionRegistry } from "@scfloworg/project-file";
import { type Workspace } from "./index.js";
/** What `createProjectHost` takes. */
export interface ProjectHostOptions {
    /** A folder of modules: the folder of one, or a folder whose sub-folders each hold one. */
    modules?: string;
    /** The sections the owners of the host declare. */
    sections?: SectionRegistry;
}
/** A workspace with what it stands on. */
export interface ProjectHost {
    environment: Environment;
    file: FileFormat;
    workspace: Workspace;
}
/** Creates a host, with the modules of `options.modules` installed. Fails as `modules.load` does. */
export declare function createProjectHost(options?: ProjectHostOptions): Promise<ProjectHost>;
//# sourceMappingURL=host.d.ts.map