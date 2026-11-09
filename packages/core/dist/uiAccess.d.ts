import type { NormalizedProperty, NormalizedSchema, TransientValue } from "./types.js";
/** What a user interface may do with a schema or a property: not show it, show it, or show it and let the user change it. */
export type UiAccess = "hidden" | "read_only" | "editable";
/** The levels of `ui_access`, lowest first. */
export declare const UI_ACCESS_LEVELS: readonly UiAccess[];
/** Rejects a `ui_access` that is not one of the three levels, on the schema or on any of its properties. */
export declare function validateUiAccessConstraints(schemaName: string, properties: NormalizedProperty[], schemaConstraints: Record<string, TransientValue>): void;
/**
 * The level a user interface may expose a schema, or one of its properties.
 * Without `propertyName`, the schema's `ui_access` (`read_only` when absent).
 * With one, the lowest of the schema's level, the property's own `ui_access`
 * (the schema's level when absent) and, for a property that cannot be updated,
 * `read_only`. A property cannot be updated when it is `constant`, the key of a
 * shared instance (`name` of a `shared_by_name` schema, `id` of another shared
 * schema), a property of a `constant` schema, or generated (an inverse
 * relation). A `hidden` schema hides all its properties. Advisory: nothing in
 * command processing consults it.
 * Throws `unknown_property` when the schema has no such property.
 */
export declare function uiAccessOf(schema: NormalizedSchema, propertyName?: string): UiAccess;
//# sourceMappingURL=uiAccess.d.ts.map