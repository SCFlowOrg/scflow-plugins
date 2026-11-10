/**
 * What the entries of the workspace share: a document, its transactions and its
 * undo, wherever its sections are kept. Nothing from Node is reached from here.
 */
import { isLocalModule, moduleDigest } from "@scfloworg/core";
import { DOCUMENT_SECTIONS } from "@scfloworg/project-file";
const HISTORY_LIMIT = 50;
const VERSION_FIELDS = [
    "model_major_version",
    "model_minor_version",
    "data_major_version",
    "data_minor_version",
];
/** Every refusal of the workspace itself. */
export class WorkspaceError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "WorkspaceError";
    }
}
/** The name of a dataset derived from `text`: an identifier. */
export function datasetNameOf(text) {
    const name = text.replace(/[^A-Za-z0-9_]/g, "_");
    return /^[A-Za-z_]/.test(name) ? name : `project_${name}`;
}
/** The modules whose embedded manifest does not give the digest recorded for it. */
async function handEditedModules(sections) {
    const modules = (sections.get("modules") ?? {});
    const model = (sections.get("model") ?? {});
    const edited = [];
    for (const [key, entry] of Object.entries(modules)) {
        const manifest = model[key];
        if (isLocalModule(key) || manifest === undefined)
            continue;
        if ((await moduleDigest(manifest)) !== entry.digest)
            edited.push(key);
    }
    return edited;
}
/** Fails with `unknown_format` when `file` is not a format of `environment`. */
export function requireFormat(environment, file) {
    if (!environment.formats.includes(file)) {
        throw new WorkspaceError("unknown_format", `The format "${file.name}" is not one of the environment`);
    }
}
/** The locator of the project at `key` in `file`. */
export function locatorOf(file, key) {
    return `${file.name}:${key}`;
}
/**
 * Makes the document of the project at `path` and registers it. `extras` gives
 * what its entry adds to it.
 */
export function makeDocument(host, path, dataset, handEdited, extras) {
    const { file, documents } = host;
    const readOnly = dataset.readOnly || handEdited.length > 0;
    const undoStack = [];
    const redoStack = [];
    let open = null;
    const project = () => file.project(path);
    const refuseIfReadOnly = (what) => {
        if (readOnly)
            throw new WorkspaceError("read_only_document", `"${path}" is read only: ${what} is refused`);
    };
    const refuseIfOpen = (what) => {
        if (open)
            throw new WorkspaceError("transaction_open", `A transaction is open: ${what} is refused`);
    };
    const requireOpen = () => {
        if (!open)
            throw new WorkspaceError("no_transaction", "No transaction is open");
        return open;
    };
    function pushStep(step) {
        undoStack.push(step);
        if (undoStack.length > HISTORY_LIMIT)
            undoStack.shift();
        redoStack.length = 0;
    }
    /**
     * A revert moves the data version, so the older deltas look stale to the
     * engine. The stack guarantees the data is as each delta expects it.
     */
    async function rebased(delta) {
        const info = (await dataset.info());
        const raw = delta;
        if (!raw.versions)
            return delta;
        const versions = { ...raw.versions };
        for (const field of VERSION_FIELDS)
            if (typeof info[field] === "number")
                versions[field] = info[field];
        return { ...raw, versions };
    }
    /** Reverts the top of `from`, and pushes on `to` the delta that goes back. */
    async function move(from, to) {
        const step = from[from.length - 1];
        if (!step)
            return false;
        await dataset.begin(step.label);
        try {
            await dataset.revert(await rebased(step.delta));
            const { delta } = await dataset.prepare();
            await dataset.commit();
            from.pop();
            to.push({ label: step.label, delta });
            return true;
        }
        catch (error) {
            await dataset.rollback();
            throw error;
        }
    }
    async function run(id, params) {
        if (open) {
            try {
                return await dataset.run(id, params);
            }
            catch (error) {
                // The environment rolled the whole transaction back.
                open = null;
                throw error;
            }
        }
        const outcome = await dataset.run(id, params);
        if (outcome.changed && outcome.delta) {
            const action = dataset.actions().find((candidate) => candidate.id === id);
            pushStep({ label: action?.title ?? id, delta: outcome.delta });
        }
        return outcome;
    }
    async function setLanguages(languages) {
        if (open) {
            try {
                return await dataset.setLanguages(languages);
            }
            catch (error) {
                // The environment rolled the whole transaction back.
                open = null;
                throw error;
            }
        }
        const outcome = await dataset.setLanguages(languages);
        if (outcome.changed && outcome.delta)
            pushStep({ label: "Set languages", delta: outcome.delta });
        return { changed: outcome.changed };
    }
    async function begin(label) {
        refuseIfReadOnly("a transaction");
        refuseIfOpen("a second transaction");
        open = { label, prepared: null };
        try {
            await dataset.begin(label);
        }
        catch (error) {
            open = null;
            throw error;
        }
    }
    async function prepare() {
        const transaction = requireOpen();
        transaction.prepared = await dataset.prepare();
        return { changed: transaction.prepared.changed };
    }
    async function commit() {
        const transaction = requireOpen();
        const prepared = transaction.prepared ?? (await dataset.prepare());
        await dataset.commit();
        open = null;
        if (prepared.changed)
            pushStep({ label: transaction.label, delta: prepared.delta });
    }
    async function rollback() {
        requireOpen();
        await dataset.rollback();
        open = null;
    }
    const base = {
        locator: dataset.locator,
        dataset,
        readOnly,
        handEdited: Object.freeze(handEdited),
        get type() {
            return project().type;
        },
        set type(value) {
            project().type = value;
        },
        get title() {
            return project().title;
        },
        set title(value) {
            project().title = value;
        },
        section: (key) => project().sections.get(key),
        setSection(key, value) {
            refuseIfReadOnly("writing a section");
            if (DOCUMENT_SECTIONS.includes(key)) {
                throw new WorkspaceError("reserved_section", `Section "${key}" belongs to the dataset`);
            }
            project().sections.set(key, value);
        },
        run,
        setLanguages,
        async transaction(label, body) {
            await begin(label);
            try {
                const result = await body({ run });
                await commit();
                return result;
            }
            catch (error) {
                if (open)
                    await rollback();
                throw error;
            }
        },
        async addModule(key) {
            refuseIfReadOnly("adding a module");
            refuseIfOpen("adding a module");
            return dataset.addModule(key);
        },
        begin,
        prepare,
        commit,
        rollback,
        async undo() {
            refuseIfReadOnly("undo");
            refuseIfOpen("undo");
            return move(undoStack, redoStack);
        },
        async redo() {
            refuseIfReadOnly("redo");
            refuseIfOpen("redo");
            return move(redoStack, undoStack);
        },
        history: () => ({
            undo: undoStack.map((step) => step.label),
            redo: redoStack.map((step) => step.label),
        }),
        async close() {
            if (open)
                await rollback();
            await dataset.close();
            file.release(path);
            documents.delete(path);
        },
    };
    // Assigned onto `base`, whose accessors a spread would freeze.
    const document = Object.assign(base, extras({ refuseIfReadOnly, refuseIfOpen }));
    documents.set(path, document);
    return document;
}
/** Creates the document of a new project at `key`. */
export async function createDocument(host, key, options, extras) {
    const { environment, file } = host;
    const dataset = await environment.datasets.create({
        modules: options.modules,
        locator: locatorOf(file, key),
        name: options.name,
        ...(options.languages === undefined ? {} : { languages: options.languages }),
    });
    const project = file.project(key);
    project.type = options.type;
    project.title = options.title;
    return makeDocument(host, key, dataset, [], extras);
}
/** Opens the project at `key`, which `file` can read. */
export async function openDocument(host, key, readOnly, extras) {
    const { environment, file } = host;
    // The digests are checked on the file as it was read, before an upgrade changes it.
    await file.datasetExists(key);
    const handEdited = await handEditedModules(file.project(key).sections);
    const dataset = await environment.datasets.open(locatorOf(file, key), {
        readOnly: readOnly || handEdited.length > 0,
    });
    return makeDocument(host, key, dataset, handEdited, extras);
}
//# sourceMappingURL=document.js.map