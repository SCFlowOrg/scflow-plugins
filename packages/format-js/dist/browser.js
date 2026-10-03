import { createJsPersistenceInterfaceCore } from "./inMemory.js";
/**
 * The `js` persistent format's bundler-safe entry point: the same in-memory
 * core `index.ts` uses (`inMemory.ts`), with no disk-backed area built-in
 * fallback layered on top of it. This module, and everything it imports
 * (`inMemory.ts` alone), never references `node:fs`/`node:fs/promises`/
 * `js-yaml` — so it is safe to load into a browser bundle even if nothing
 * built-in-related is ever called, unlike the default `.` export (see
 * `index.ts` and 10-CORE `todo_item` T034 for the bug this fixes).
 *
 * `areaOf`/`builtinRestFor` still work exactly as in `index.ts` — pure
 * string functions of `rest`, no I/O either way. The one behavioral
 * difference: `datasetExists`/`getDataset`/`getInstance`/`listInstances`
 * against an area's built-in rest resolve to "no dataset" (or throw
 * `dataset_not_found`, per the usual rules) unless that rest was
 * `createDataset`'d in-memory first — there is no YAML-file fallback to
 * fall through to. A consumer that creates and populates its own built-in
 * dataset in-memory before anything reads it — `@scfloworg/app-framework`'s
 * `ensureApplicationModelBuiltin`, see app_framework's
 * `application_model_builtin` (HOW) — never hits that difference. A
 * consumer that actually needs the disk-backed fallback (the REPL,
 * interactively, or this package's own tests) imports the default
 * `@scfloworg/format-js` instead.
 */
export function createJsPersistenceInterface(name = "js") {
    return createJsPersistenceInterfaceCore(name);
}
/** A ready-to-register shared instance, for convenience. */
export const jsFormat = createJsPersistenceInterface();
/** Alias of `jsFormat`, for symmetry with `index.ts`'s own `format` export. */
export const format = jsFormat;
//# sourceMappingURL=browser.js.map