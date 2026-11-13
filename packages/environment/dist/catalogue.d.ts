/**
 * The catalogue of an environment: one active version of each module, with
 * its code (see `docs/environment.md`, The catalogue).
 */
import { type ModuleManifest } from "@scfloworg/core";
import type { DocLoader, ModuleBody, ModuleDefinition, SkillLoader } from "@scfloworg/module";
/** A module of the catalogue: its validated manifest and its code. */
export interface InstalledModule {
    /** The key of the module, `publisher:module`. */
    readonly key: string;
    readonly version: string;
    /** The manifest, validated as an instance of `module`. */
    readonly manifest: ModuleManifest;
    /** The body of each action of the code, by action id. */
    readonly actions: ReadonlyMap<string, ModuleBody>;
    /** The body of each migration of the code, by the version it reaches. */
    readonly migrations: ReadonlyMap<string, ModuleBody>;
    /** The loader of the Markdown body of each skill, by skill id (see `docs/environment.md`, Skills). */
    readonly skills: ReadonlyMap<string, SkillLoader>;
    /** The loader of the Markdown body of each documentation topic, by the `file` of its entry in `docs` (see `docs/environment.md`, Documentation). */
    readonly docs: ReadonlyMap<string, DocLoader>;
}
/** `env.modules`: the catalogue of an environment. */
export interface ModuleCatalogue {
    /**
     * Installs a module given by `defineModule` of `@scfloworg/module`: validates
     * its manifest and checks its code against it. Returns the module already
     * installed for the same module; fails with `duplicate_name` for another
     * version or digest of an installed module and for `mcl:core`, with
     * `namespace_conflict` for a namespace another module declares, with
     * `constraint_violation` for a local module, an invalid manifest or code that
     * does not match it.
     */
    install(module: ModuleDefinition): InstalledModule;
    /**
     * Loads the module of a folder with `modules.load` of
     * `@scfloworg/module/host`, bundle check included, then installs it. Fails
     * as `modules.load` and `install` do. The entry
     * `@scfloworg/environment/browser` has no file system, and refuses with
     * `constraint_violation`.
     */
    load(path: string): Promise<InstalledModule>;
    /** The installed module of `key`, or `undefined`. */
    get(key: string): InstalledModule | undefined;
    /** The installed modules, in the order of their installation. */
    list(): readonly InstalledModule[];
}
/** The code of a module, checked: its manifest and its bodies. */
export interface CheckedModule {
    readonly manifest: ModuleManifest;
    readonly actions: ReadonlyMap<string, ModuleBody>;
    readonly migrations: ReadonlyMap<string, ModuleBody>;
    readonly skills: ReadonlyMap<string, SkillLoader>;
    readonly docs: ReadonlyMap<string, DocLoader>;
}
/** What `modules.load` gets from a folder: the code of a module, checked. */
export type ModuleLoader = (path: string) => Promise<CheckedModule>;
export declare function createCatalogue(load: ModuleLoader): ModuleCatalogue;
//# sourceMappingURL=catalogue.d.ts.map