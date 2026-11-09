import type { ModuleManifest } from "./mclCore.js";
import type { ModuleSet } from "./modules.js";
import type { NormalizedScalarType, NormalizedSchema, PersistenceInterface } from "./types.js";
/**
 * The modules of a dataset (see `docs/datasets.md`, Modules of a dataset): the
 * `modules` list of the dataset, the manifests embedded with it, their digest,
 * and the model a dataset reads from them.
 */
/** A module a dataset uses, at the version the dataset was written against: an instance of `dataset_module`. */
export interface DatasetModule {
    module: string;
    version: string;
    /** `sha256:` and the lowercase hexadecimal SHA-256 of the canonical form of the embedded manifest. */
    digest: string;
}
/** The store, in a dataset, of the manifests of its modules: instances of `module` by module key. */
export declare const MODULE_STORE = "module";
/** The publisher of a local module, `local:<name>`: embedded in its dataset, in no catalogue, and editable. */
export declare const LOCAL_PUBLISHER = "local";
/** Whether `key` names a local module. */
export declare function isLocalModule(key: string): boolean;
/**
 * The canonical form of a JSON value: the keys of every object sorted, no white
 * space, a key whose value is `undefined` left out, as `JSON.stringify` does.
 */
export declare function canonicalJson(value: unknown): string;
/**
 * The digest of a module: `sha256:` followed by the lowercase hexadecimal
 * SHA-256 of the canonical JSON of its manifest, as `validateModuleManifest`
 * gives it (its defaults set), in UTF-8. Uses the Web Crypto API, present in
 * browsers and in Node 18 and later.
 */
export declare function moduleDigest(manifest: ModuleManifest): Promise<string>;
/** The `dataset_module` entry of `manifest`, already validated. */
export declare function datasetModuleOf(manifest: ModuleManifest): Promise<DatasetModule>;
/** The `modules` list stored on the dataset at `rest`: `[]` for a dataset that has none. */
export declare function readModuleEntries(impl: PersistenceInterface, rest: string): Promise<DatasetModule[]>;
/** The embedded manifests of the modules of the dataset at `rest`, in the order of its `modules` list. */
export declare function readModuleManifests(impl: PersistenceInterface, rest: string, entries?: DatasetModule[]): Promise<ModuleManifest[]>;
/**
 * Stores `manifests` as the modules of the dataset at `rest`: each manifest as
 * an instance of `module`, the `modules` list on the dataset, and the manifests
 * of modules no longer listed removed. The manifests are already validated.
 */
export declare function writeModules(impl: PersistenceInterface, rest: string, manifests: ModuleManifest[]): Promise<DatasetModule[]>;
/**
 * The model a dataset reads from its modules: each schema and scalar type of a
 * module under its key, the qualified name, which is also its `name` here, so
 * that commands and storage name it the same way; the standard scalar types of
 * `mcl:core` under their short names; on the target of each relation with an
 * `inverse_name`, its generated inverse relation, qualified by the namespace of
 * the declaring module when the target belongs to another; and, on the target
 * of each facet and the schemas extending it, the properties of the facet under
 * its namespace (see `facets.ts`).
 */
export interface DatasetModel {
    set: ModuleSet;
    schemas: Map<string, NormalizedSchema>;
    scalarTypes: Map<string, NormalizedScalarType>;
}
/**
 * Builds the model of a dataset from the manifests of its modules. Throws what
 * `createModuleSet` throws, `inverse_name_conflict` when a generated inverse
 * relation would take the name of a declared property, and
 * `constraint_violation` for an `inverse_is_mandatory` across modules and for
 * the rules of a facet that need every schema (see `assembleFacets`).
 */
export declare function buildDatasetModel(manifests: readonly ModuleManifest[]): DatasetModel;
/**
 * The model of the dataset at `rest`, or `null` when it uses no module. A model
 * is built once for each list of modules and digests, and kept: a list with the
 * same digests holds the same manifests.
 */
export declare function loadDatasetModel(impl: PersistenceInterface, rest: string): Promise<DatasetModel | null>;
//# sourceMappingURL=datasetModules.d.ts.map