import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { Key, NormalizedSchema, PersistenceInterface, TransientObject } from "./types.js";
/**
 * Reads into `instance`, an instance of `schema` with key `key`, the values the
 * extensions of `schema` hold for it. An extension with no instance for `key`
 * leaves its properties as they are. Returns `instance`.
 */
export declare function mergeExtensionValues(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key, instance: TransientObject): Promise<TransientObject>;
/**
 * Stores the instance of `extension` for the instance with key `key` of the
 * schema it extends: the key, the value of the `extension` relation (the same
 * key) and `values` for the properties the extension adds. It is created when
 * absent and replaced otherwise.
 */
export declare function writeExtensionInstance(impl: PersistenceInterface, rest: string, extension: NormalizedSchema, key: Key, values: TransientObject): Promise<void>;
/**
 * Stores, for each extension of `schema`, the instance holding the values
 * `instance` has for the properties of that extension, under the key `key`.
 */
export declare function writeExtensionInstances(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key, instance: TransientObject): Promise<void>;
/** Deletes, for each extension of `schema`, the instance stored under `key`, when there is one. */
export declare function deleteExtensionInstances(impl: PersistenceInterface, rest: string, ctx: TypeResolutionContext, schema: NormalizedSchema, key: Key): Promise<void>;
//# sourceMappingURL=extensionData.d.ts.map