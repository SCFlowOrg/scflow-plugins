/**
 * Map types — the "Map types" paragraph of the `property` part and the
 * `internationalization` part in the `core` dataset. A property typed
 * `{K: V}` holds a map: unordered entries, each key of the string-based scalar
 * type `K` unique, each value of the scalar type `V`. This module reads the
 * notation; `resolveType` turns it into a resolved map type, and `command.ts`
 * validates and stores the values.
 */
/** The built-in names of two map types, each mapped to the `{K: V}` notation it stands for. */
export declare const LOCALIZED_MAP_TYPES: ReadonlyMap<string, string>;
/** The two scalar type names a map type `{K: V}` is made of. */
export interface MapTypeParts {
    key: string;
    value: string;
}
/**
 * Reads a property `type` as a map type: the `{K: V}` notation, or the name of
 * a built-in map type (`localized_string`, `localized_markdown`). Returns
 * `null` when `typeName` is neither. Throws `constraint_violation` when the
 * notation is malformed: unclosed, without a key or a value, or with a
 * relation, an array or another map as a value or key, none of which a map
 * supports.
 */
export declare function parseMapType(typeName: string): MapTypeParts | null;
//# sourceMappingURL=mapTypes.d.ts.map