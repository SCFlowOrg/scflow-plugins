/**
 * The SCFlow project file: a sectioned envelope in two shapes, with no
 * dependency, no MCL and no UI. This entry does no input or output, so it runs
 * in a browser; `@scfloworg/project-file/node` reads and writes the disk.
 *
 * The format is specified in `packages/core/docs/spec/project-file.md`.
 */
/** The value of the `format` key of every project. */
export declare const PROJECT_FORMAT = "scflow-project";
/** The version of the format this package reads and writes. */
export declare const PROJECT_FORMAT_VERSION = 1;
/** The sections of a document, which come first in that order. */
export declare const DOCUMENT_SECTIONS: readonly string[];
/** The exceptions of the format, as the specification names them. */
export type ProjectFileErrorCode = "not_a_project" | "unsupported_version" | "invalid_project" | "section_clash" | "unsupported_section_version" | "invalid_section_key" | "invalid_file_path";
/** Every refusal of this package. */
export declare class ProjectFileError extends Error {
    readonly code: ProjectFileErrorCode;
    constructor(code: ProjectFileErrorCode, message: string);
}
/** The files of a folder project, by path relative to the folder, with `/` as separator. */
export type ProjectFiles = Map<string, Uint8Array>;
/** How an owner organizes its section as a sub-folder. Paths are relative to the sub-folder. */
export interface SectionFolder {
    read(files: ProjectFiles): unknown;
    write(value: unknown): ProjectFiles;
}
/** A section as its owner declares it. */
export interface SectionDeclaration {
    key: string;
    owner: string;
    /** The version of the section the owner writes, in the `version` key of the section. */
    version?: number;
    /** Carries a section from an older version to `version`. */
    migrate?(value: unknown, fromVersion: number): unknown;
    /** Set when the section is a sub-folder in the folder shape, rather than `<key>.json`. */
    folder?: SectionFolder;
}
/** The sections declared by the owners of one host. */
export interface SectionRegistry {
    get(key: string): SectionDeclaration | undefined;
    list(): SectionDeclaration[];
}
/** Builds a registry, and refuses two owners of one key with `section_clash`. */
export declare function createSectionRegistry(declarations: SectionDeclaration[]): SectionRegistry;
/** What was read from disk, so that what did not change keeps its bytes. */
interface ProjectOrigin {
    /** The text of a single file, with the rendering of the content it held. */
    single?: {
        text: string;
        rendered: string;
    };
    /** The text of each JSON file of a folder, by path, with the rendering of its content. */
    folder: Map<string, {
        text: string;
        rendered: string;
    }>;
    /** Every path the folder held that this package accounts for. */
    paths: Set<string>;
}
/** A project in memory, whichever shape it came from. */
export interface Project {
    type: string;
    title: string;
    /** Every section, by key. A `Map`, so that any key from a file is only data. */
    sections: Map<string, unknown>;
    /** The files and sub-folders of the folder shape that no reader knows. */
    files: ProjectFiles;
    /** @internal Set by the readers. */
    readonly origin?: ProjectOrigin;
    /** The shape the project was read from, if it was read. */
    readonly shape?: "single" | "folder";
}
/** A new project with no section. */
export declare function createProject(options: {
    type: string;
    title: string;
}): Project;
/** What the readers and the writers take. */
export interface ProjectFileOptions {
    sections?: SectionRegistry;
}
/** What `writeFolder` gives. */
export interface FolderOutput {
    /** Every file of the folder, by relative path. */
    files: ProjectFiles;
    /** The paths read earlier that the project no longer holds. */
    removed: string[];
}
/** Reads the single-file shape. */
export declare function readSingleFile(text: string, options?: ProjectFileOptions): Project;
/** Writes the single-file shape. A file that did not change keeps its bytes. */
export declare function writeSingleFile(project: Project): string;
/** Reads the folder shape from its files. */
export declare function readFolder(files: ProjectFiles, options?: ProjectFileOptions): Project;
/**
 * Gives the files of the folder shape. Each JSON file that did not change keeps
 * its bytes, and `removed` lists what was read and is gone.
 */
export declare function writeFolder(project: Project, options?: ProjectFileOptions): FolderOutput;
export {};
//# sourceMappingURL=index.d.ts.map