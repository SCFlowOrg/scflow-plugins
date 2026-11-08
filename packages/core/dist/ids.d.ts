import type { Key, PersistenceInterface, TransientObject } from "./types.js";
/** The canonical form of a uuid: lowercase hexadecimal digits in groups of 8-4-4-4-12. */
export declare const UUID_PATTERN = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";
/** Whether `value` is a canonical lowercase uuid (8-4-4-4-12 hexadecimal digits). */
export declare function isUuid(value: unknown): value is string;
/** Generates a random (version 4) uuid with the runtime's cryptographic generator. */
export declare function generateUuid(): string;
/**
 * Resolves the `id` of an instance created in a schema that is not
 * `shared_by_name`: the `id` the entry supplies, or a generated uuid.
 * A supplied `id` must be a canonical lowercase uuid that no instance of
 * `schema` holds yet, otherwise `constraint_violation`.
 */
export declare function resolveCreateId(impl: PersistenceInterface, rest: string, schema: string, entry: TransientObject, propertyRoles: Record<string, string>): Promise<Key>;
//# sourceMappingURL=ids.d.ts.map