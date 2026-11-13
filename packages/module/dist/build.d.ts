export { ALLOWED_GLOBALS, checkBundle, formatFindings } from "./check.js";
export type { BundleFinding, BundleRule } from "./check.js";
/** The entry of the bundle in the folder of a module package. */
export declare const ENTRY_FILE: string;
/** What `buildModule` built. */
export interface BuildResult {
    /** The path of `dist/module.js`, or `null` for a module with no code. */
    readonly bundle: string | null;
}
/**
 * Builds the bundle of the module package in `folder`: `src/module.ts` to one
 * ES module, `dist/module.js`, with the manifest inlined, `defineModule` and the
 * other libraries of the package bundled in, and a default export.
 *
 * It validates `module.yaml` first, and checks that the file of each skill
 * and each documentation topic exists in the package. A module with no `src/module.ts` has no
 * bundle: it writes nothing, removes a `dist/module.js` left by an earlier
 * build and returns `bundle: null`. The bundle is checked with `checkBundle`
 * before it is written, then imported and checked against the manifest with
 * `checkModuleCode`, and the body of each skill it holds must be the text of
 * the skill's file; a failure throws `constraint_violation` and leaves no
 * bundle.
 */
export declare function buildModule(folder: string): Promise<BuildResult>;
//# sourceMappingURL=build.d.ts.map