import type { ResolvedType } from "./schemaProcessing.js";
import type { NormalizedProperty, TransientValue } from "./types.js";
/**
 * Text operations of an `update` — the part `command`'s "Text operations" in
 * the `core` dataset. A patch value that is a mapping edits the current value
 * of a single-valued `string` property in place; the value it yields is then
 * an ordinary patch value for the rest of the update.
 */
/** A mapping: neither `null`, nor an array, nor a scalar. */
export declare function isPlainObject(value: unknown): value is Record<string, TransientValue>;
/**
 * Resolves the text operation `operation` on the property `prop` of an
 * instance whose current value for it is `current`, and returns the text the
 * patch sets.
 *
 * Throws `constraint_violation` when the property is not a single-valued
 * `string` or an operand is malformed, `unknown_text_operation` when the
 * mapping is not exactly one of `append`/`replace`, and `text_not_found`/
 * `text_not_unique` when a `replace` does not find `find` exactly once
 * (without `all: true`) or at least once (with it).
 */
export declare function resolveTextOperation(prop: NormalizedProperty, resolved: ResolvedType, schemaName: string, current: TransientValue | undefined, operation: Record<string, TransientValue>): string;
//# sourceMappingURL=textOperations.d.ts.map