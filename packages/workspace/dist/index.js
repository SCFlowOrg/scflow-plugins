/**
 * The workspace: documents, their sections, transactions and undo, over an
 * environment and the `file` format, with no UI (see `docs/workspace.md`).
 * This entry works on disk paths; `@scfloworg/workspace/browser` on sections in
 * memory.
 */
import { basename, resolve } from "node:path";
import { createDocument, datasetNameOf, openDocument, requireFormat, } from "./document.js";
export { WorkspaceError } from "./document.js";
/** Creates a workspace. Fails with `unknown_format` when `file` is not a format of `environment`. */
export function createWorkspace(options) {
    const { environment, file } = options;
    requireFormat(environment, file);
    const documents = new Map();
    const opening = new Map();
    const host = { environment, file, documents };
    const extrasAt = (path) => (guards) => ({
        path,
        async save() {
            guards.refuseIfReadOnly("save");
            guards.refuseIfOpen("save");
            return file.save(path);
        },
    });
    return {
        async create({ path: given, name, ...rest }) {
            const path = resolve(given);
            return createDocument(host, path, { ...rest, name: name ?? datasetNameOf(basename(path, ".json")) }, extrasAt(path));
        },
        open(given, openOptions = {}) {
            const path = resolve(given);
            const known = documents.get(path);
            if (known)
                return Promise.resolve(known);
            let pending = opening.get(path);
            if (!pending) {
                pending = openDocument(host, path, openOptions.readOnly === true, extrasAt(path)).finally(() => opening.delete(path));
                opening.set(path, pending);
            }
            return pending;
        },
        get: (path) => documents.get(resolve(path)),
        list: () => [...documents.values()],
    };
}
//# sourceMappingURL=index.js.map