import type { Key, PersistenceInterface, TransientObject, TransientValue } from "./types.js";
/**
 * Import for data only (see `docs/datasets.md`, Imports, and the import API of
 * `docs/spec/typescript-reference-implementation.md`): an import copies the
 * instances of another dataset under a namespace that prefixes their keys, and
 * the imported dataset brings its modules. The functions here work on resolved
 * formats; `api.ts` resolves the locators, takes the lock and notifies
 * observers.
 */
/** The schema whose instances record the imports of a dataset. */
export declare const IMPORT_STORE = "import";
/** An instance of `import`. */
export interface ImportRecord extends TransientObject {
    name: string;
    locator: string;
    namespace: string;
    data_major_version: number;
    data_minor_version: number;
    caching_policy: "full" | "partial" | "none";
}
/** One dataset of an import: its format, its rest and its locator. */
export interface DatasetRef {
    impl: PersistenceInterface;
    rest: string;
    locator: string;
}
/** What `checkImport` reports; see `typescript-reference-implementation.md`, API Import. */
export interface CheckImportResult {
    canImport: boolean;
    backImport: TransientValue;
    existingImport: TransientValue;
    additionalImports: {
        imported: TransientValue;
        existing: TransientValue;
    }[];
}
/** What `refreshImport` returns: shallow copies of the instances it changed. */
export interface RefreshResult {
    added: TransientValue[];
    removed: TransientValue[];
    before: TransientValue[];
    after: TransientValue[];
    "updated-before": TransientValue[];
    "updated-after": TransientValue[];
}
/** The imports of the dataset at `rest`. The bookkeeping entry of a built-in (namespace `""`) is never stored, so never listed. */
export declare function listImports(impl: PersistenceInterface, rest: string): Promise<ImportRecord[]>;
/** `checkImport`, with the reasons that make `canImport` false. */
export declare function planImport(importer: DatasetRef, imported: DatasetRef): Promise<{
    result: CheckImportResult;
    reasons: string[];
}>;
/**
 * Creates the import of `imported` into `importer`, after `planImport` found
 * it possible: its modules join, its nested imports are flattened, and its
 * instances are copied. Returns the existing import when `imported` is already
 * imported at the same data versions, with `changed` false then.
 */
export declare function performImport(importer: DatasetRef, imported: DatasetRef): Promise<{
    record: ImportRecord;
    changed: boolean;
}>;
/** The import `key` of the dataset, or `key_not_found`. */
export declare function requireImport(ref: DatasetRef, key: Key): Promise<ImportRecord>;
/** Removes import `key`: its instances, the relations of the dataset's own instances to them, and the import itself. */
export declare function performRemoveImport(ref: DatasetRef, key: Key): Promise<ImportRecord>;
/**
 * Refreshes import `key` from its dataset: the instances added there are
 * copied, those changed are overwritten and those removed are deleted, with the
 * relations of the dataset's own instances to them cleared. Throws
 * `import_not_upgraded` when the imported dataset uses another version of a
 * module the dataset uses; a module the dataset does not use yet joins it.
 */
export declare function performRefreshImport(ref: DatasetRef, imported: (locator: string) => DatasetRef, key: Key): Promise<{
    result: RefreshResult;
    changed: boolean;
}>;
//# sourceMappingURL=imports.d.ts.map