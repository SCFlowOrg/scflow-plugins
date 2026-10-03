import { createJsPersistenceInterfaceCore } from "./inMemory.js";
import { resolveAreaYamlState } from "./areaYaml.js";
/**
 * The `js` persistent format: an in-memory PersistenceInterface implementation
 * backed by plain JS objects (Maps of Maps), plus the area's built-in
 * YAML-file fallback (`node:fs/promises` + `js-yaml`). See README.md's
 * "Two entry points" — this is the package's default, Node-capable export;
 * a browser bundle imports `@scfloworg/format-js/browser` instead (see
 * `browser.ts`, and 10-CORE `todo_item` T034 for why this split exists).
 *
 * Everything this module has always exported from `.` is unchanged:
 * `@scfloworg/repl` (`--format-module @scfloworg/format-js`),
 * `@scfloworg/mcp`, and this package's own tests keep working against this
 * entry point exactly as before.
 */
export function createJsPersistenceInterface(name = "js") {
    return createJsPersistenceInterfaceCore(name, resolveAreaYamlState);
}
/** A ready-to-register shared instance, for convenience. */
export const jsFormat = createJsPersistenceInterface();
/**
 * Alias of `jsFormat` under the fixed name `packages/repl`'s `--format-module`
 * loader requires (see `packages/repl/README.md`'s "Persistent format
 * modules"): every persistent format module exports its `PersistenceInterface`
 * as `format`, so the loader doesn't need a package-specific export name.
 * `jsFormat` itself stays as the direct, package-name-scoped import other
 * code (this repo's own tests included) already uses.
 */
export const format = jsFormat;
//# sourceMappingURL=index.js.map