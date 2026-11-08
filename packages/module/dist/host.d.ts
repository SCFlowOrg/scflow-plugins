import { type ModuleManifest } from "@scfloworg/core";
import { checkModuleCode } from "./code.js";
import type { ModuleBody } from "./index.js";
export { checkModuleCode };
/** The file of the manifest in the folder of a module package. */
export declare const MANIFEST_FILE = "module.yaml";
/** The file of the bundle in the folder of a module package. */
export declare const BUNDLE_FILE: string;
/** A module loaded from its folder. */
export interface ModulePackage {
    /** The folder of the module, as an absolute path. */
    readonly path: string;
    /** `module.yaml`, validated as an instance of `module`. */
    readonly manifest: ModuleManifest;
    /** The path of `dist/module.js`, or `null` for a module with no code. */
    readonly bundle: string | null;
    /** The body of each action of the code, by action id. */
    readonly actions: ReadonlyMap<string, ModuleBody>;
    /** The body of each migration of the code, by the version it reaches. */
    readonly migrations: ReadonlyMap<string, ModuleBody>;
}
/**
 * Loads the module of a folder: reads `module.yaml` and validates it as an
 * instance of `module` (`readModuleManifest` of `@scfloworg/core`); when
 * `dist/module.js` exists, checks it with `checkBundle` before it imports it;
 * then checks the code against the manifest (`checkModuleCode`). A bundle that
 * breaks the bundle check throws `constraint_violation` and never runs. An
 * error of the file system, such as a missing `module.yaml`, is thrown as is.
 */
declare function load(path: string): Promise<ModulePackage>;
/**
 * Checks the text of a bundle and imports it, returning its module namespace.
 * The import names the file with its modification of the text, so a bundle
 * built again in the same process is imported again.
 */
export declare function importBundle(key: string, file: string, text: string): Promise<{
    default: unknown;
}>;
/** The modules of a host that reads them from disk. */
export declare const modules: {
    readonly load: typeof load;
};
//# sourceMappingURL=host.d.ts.map