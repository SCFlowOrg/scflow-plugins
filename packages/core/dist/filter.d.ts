import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { Filter, NormalizedSchema, PersistenceInterface, TransientValue } from "./types.js";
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
export declare function checkFilter(filter: Filter | undefined, schema: NormalizedSchema, ctx: TypeResolutionContext, where?: string): void;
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
/** True for embedded schemas — filters never traverse into embedded arrays as list targets here (out of scope for v1). */
export declare function assertNotEmbedded(schema: NormalizedSchema): void;
