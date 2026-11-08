/**
 * What the entries of the package share: a dataset held in memory with the
 * sections of its project. This module does no input or output; each entry says
 * where a project comes from. The format of a project is specified in
 * `packages/core/docs/spec/project-file.md`.
 */
import type { Key, PersistenceInterface } from "@scfloworg/core";
import { type Project, type SectionRegistry } from "@scfloworg/project-file";
/** What a format takes. */
export interface FileFormatOptions {
    /** The format prefix; `file` by default. */
    name?: string;
    /** The sections the owners of the host declare. */
    sections?: SectionRegistry;
}
/** A persistent format over project sections, wherever they are kept. */
export interface ProjectFormat extends PersistenceInterface {
    /** The project of a dataset already read, to reach its other sections. */
    project(rest: string): Project;
    /** Forgets a dataset held in memory; its next use reads its project again. */
    release(rest: string): void;
}
/** A dataset held in memory, with its project. */
export interface DatasetFile {
    project: Project;
    /** The content as last read or written, or `null` for a project not saved yet. */
    baseline: string | null;
    /** The keys stored, by schema: the persistence interface has no way to list schemas. */
    keys: Map<string, Set<Key>>;
}
/** The content of a project, as a single file renders it. */
export declare function contentOf(project: Project): string;
/** A format, with what an entry adds to it. */
export interface FormatParts {
    format: ProjectFormat;
    ensureLoaded(rest: string): Promise<void>;
    /** The dataset at `rest`, or fails with `dataset_not_found`. */
    requireFile(rest: string): DatasetFile;
    /** Makes a dataset of `project`, as if it had just been read. */
    adopt(rest: string, project: Project): Promise<void>;
    /** Puts the state of the dataset in the sections the format owns. */
    fillSections(rest: string, file: DatasetFile): Promise<void>;
}
/**
 * Builds a format with its own datasets.
 * @param read The project at `rest`, or `null` when there is none.
 */
export declare function createFormatParts(options: FileFormatOptions, read: (rest: string) => Promise<Project | null>): FormatParts;
//# sourceMappingURL=projectFormat.d.ts.map