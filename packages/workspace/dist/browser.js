/**
 * The workspace of a host that keeps the file itself, such as a browser:
 * documents are built from sections in memory and give them back, with no disk
 * and no path. Nothing from Node is reached from here.
 */
import { createDocument, datasetNameOf, openDocument, requireFormat, WorkspaceError, } from "./document.js";
export { WorkspaceError } from "./document.js";
/** Creates a workspace on sections in memory. Fails with `unknown_format` when `file` is not a format of `environment`. */
export function createSectionsWorkspace(options) {
    const { environment, file } = options;
    requireFormat(environment, file);
    const documents = new Map();
    const opening = new Set();
    const host = { environment, file, documents };
    const extrasOf = (id) => (guards) => ({
        id,
        async content() {
            guards.refuseIfOpen("reading the content");
            return file.content(id);
        },
    });
    return {
        async create({ id, name, ...rest }) {
            return createDocument(host, id, { ...rest, name: name ?? datasetNameOf(id) }, extrasOf(id));
        },
        async open(id, content, openOptions = {}) {
            if (documents.has(id) || opening.has(id)) {
                throw new WorkspaceError("document_open", `The document "${id}" is already open`);
            }
            opening.add(id);
            try {
                await file.load(id, content);
                return await openDocument(host, id, openOptions.readOnly === true, extrasOf(id));
            }
            catch (error) {
                file.release(id);
                throw error;
            }
            finally {
                opening.delete(id);
            }
        },
        get: (id) => documents.get(id),
        list: () => [...documents.values()],
    };
}
//# sourceMappingURL=browser.js.map