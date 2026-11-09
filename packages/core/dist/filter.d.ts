import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { Filter, NormalizedSchema, PersistenceInterface, TransientObject, TransientValue } from "./types.js";
/**
 * The path an operand names on the instance being tested, without its leading
 * `this`, or `undefined` for a literal. A string holding any other `${...}`
 * (a function, surrounding text, another root, several placeholders) is
 * refused with `invalid_filter`, so that a filter stays translatable.
 */
export declare function operandPath(operand: unknown): string[] | undefined;
export interface FilterEvalContext extends TypeResolutionContext {
    impl: PersistenceInterface;
    rest: string;
}
/**
 * Checks a filter against a schema before any instance is read. The filter is
 * a mapping, `and` and `or` hold arrays and `not` a mapping (`invalid_filter`).
 * Every property path resolves on the schema alone (`unknown_property`), even
 * when the schema holds no instance: a relation segment continues on the target
 * schema, and `id` and `name` count as single-valued scalars. An array used as a
 * value, bare or as the
 * operand of `eq` or `ne`, on a property that is not an array is refused, and
 * so is an `in` operand that is not an array (`type_mismatch`).
 *
 * A polymorphic command checks each candidate schema (a schema and those
 * extending it) through `checkFilterOnCandidates`: a path that resolves on no
 * candidate is `unknown_property`, and the candidates it does not resolve on
 * keep matching as before.
 */
export declare function checkFilter(filter: Filter | undefined, schema: NormalizedSchema, ctx: TypeResolutionContext, where?: string, singleRelations?: boolean): void;
/**
 * `checkFilter` for the `when` and `require` of a rule (see `rules.ts`): a
 * path, on the left or on the right, that crosses a relation to several
 * instances is refused with `constraint_violation`.
 */
export declare function checkRuleFilter(filter: Filter | undefined, schema: NormalizedSchema, ctx: TypeResolutionContext, where: string): void;
/** Resolves a path on the schema alone, as `checkFilter` does a path on the left; `singleRelations` refuses a relation to several instances on the way. */
export declare function checkPath(schema: NormalizedSchema, path: string[], ctx: TypeResolutionContext, singleRelations?: boolean): void;
/**
 * `checkFilter` over the candidate schemas of one command (a schema and those
 * extending it): a path that resolves on none of them is `unknown_property`;
 * the candidates it does not resolve on keep matching as before.
 */
export declare function checkFilterOnCandidates(filter: Filter | undefined, candidates: NormalizedSchema[], ctx: TypeResolutionContext): void;
/**
 * Whether `instance` of `schema` satisfies `filter`. An absent or empty filter
 * matches; `and` needs every filter to match (an empty `and` matches), `or` at
 * least one (an empty `or` matches nothing), `not` a filter that does not
 * match; every other key is a predicate on a dot-separated property path,
 * which may cross relations. It does not validate the filter: run `checkFilter`
 * first.
 */
export declare function matchFilter(instance: TransientValue, filter: Filter | undefined, schema: NormalizedSchema, ctx: FilterEvalContext): Promise<boolean>;
/**
 * The value a path reaches on `instance` of `schema`, crossing relations as a
 * filter does, or `undefined` when it reaches none: a null relation on the way
 * or at its end, a missing entry of a map, an unset value of a facet. A rule
 * reads the operands of `each` and `with` this way (see `rules.ts`).
 */
export declare function valueOnPath(instance: TransientValue, schema: NormalizedSchema, path: string[], ctx: FilterEvalContext): Promise<TransientValue | undefined>;
/**
 * Whether the plain value `root` satisfies `filter`, for the `when` of a step
 * of a script (see `script.ts`): a path names keys of nested mappings, an index
 * of an array, or, otherwise on an array, its first entry, as a placeholder
 * does. A path that reaches nothing satisfies no predicate except
 * `{exists: false}`. The operators are those of a filter on instances.
 */
export declare function matchValueFilter(root: TransientObject, filter: unknown): boolean;
/** True for embedded schemas — filters never traverse into embedded arrays as list targets here (out of scope for v1). */
export declare function assertNotEmbedded(schema: NormalizedSchema): void;
//# sourceMappingURL=filter.d.ts.map