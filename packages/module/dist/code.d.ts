/**
 * `checkModuleCode`: the code of a module checked against its manifest, for
 * every host: `modules.load` and an environment that installs a module given
 * by `defineModule` (see `docs/module-packages.md`, Load a module). It reads no
 * file, so a browser bundle can import it.
 */
import { type ModuleManifest } from "@scfloworg/core";
import type { ModuleBody } from "./index.js";
/**
 * Checks the code of a module against its manifest and returns its bodies by
 * action id and by version. `bundle` holds the default export of the bundle,
 * or is `null` for a module with no code. It throws `constraint_violation` when the
 * default export is not the result of `defineModule`, when the manifest it
 * inlines is not `manifest` by name and version, when an action of the code is
 * not declared, when a declared action with no `body` has no code, and when a
 * migration of the code reaches a version no migration of the manifest
 * declares.
 */
export declare function checkModuleCode(manifest: ModuleManifest, bundle: {
    readonly default: unknown;
} | null): {
    actions: Map<string, ModuleBody>;
    migrations: Map<string, ModuleBody>;
};
//# sourceMappingURL=code.d.ts.map