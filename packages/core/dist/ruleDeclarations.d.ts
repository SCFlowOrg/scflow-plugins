import type { Filter, NormalizedProperty, TransientObject, TransientValue } from "./types.js";
/**
 * The declarations of the rules of a schema, per
 * packages/core/docs/spec/meta-model.md#rules, as schema processing reads them
 * (model-command-language.md#schema-processing, *Rules*): the shapes that one
 * schema decides alone. What needs the whole model (paths, the schema of an
 * `exists`, the target of `acyclic`) is checked by `validateRules` in
 * `rules.ts`, once every schema is known.
 */
/** An entry of `checks`: a condition on one instance, `require`, or an instance that must exist, `exists`. */
export interface CheckRule {
    name: string;
    /** The instances the rule applies to; every instance when absent. */
    when?: Filter;
    require?: Filter;
    exists?: {
        schema: string;
        with: TransientObject;
    };
    /** With `exists` only: values tested in turn under the name `each`, a list or one placeholder giving one. */
    each?: TransientValue;
}
/** A group of `unique`: no two instances share the values of its properties. */
export interface UniqueGroup {
    name: string;
    properties: string[];
}
/** The `checks` of a schema's constraints, as stored. */
export declare function checksOf(constraints: Record<string, TransientValue>): CheckRule[];
/** The `unique` groups of a schema's constraints, as stored. */
export declare function uniqueGroupsOf(constraints: Record<string, TransientValue>): UniqueGroup[];
/**
 * Reads and checks the rule declarations of a schema being processed, and
 * returns its `checks` and `unique` as stored: those of `parent`, then its own,
 * since a schema extending another keeps its rules. A rule name declared twice,
 * a `checks` entry with both or neither of `require` and `exists`, `each`
 * without `exists`, a `unique` group naming something other than a direct
 * scalar or single-valued relation, `set_once` with `constant`, on an array or
 * on a map, and `acyclic` on an array are refused with `constraint_violation`.
 */
export declare function processRuleDeclarations(schemaName: string, own: Record<string, TransientValue>, parent: Record<string, TransientValue> | undefined, properties: NormalizedProperty[]): {
    checks?: TransientValue;
    unique?: TransientValue;
};
//# sourceMappingURL=ruleDeclarations.d.ts.map