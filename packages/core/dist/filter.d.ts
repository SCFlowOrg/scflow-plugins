import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { Filter, NormalizedSchema, PersistenceInterface, TransientValue } from "./types.js";
export interface FilterEvalContext extends TypeResolutionContext {
    impl: PersistenceInterface;
    rest: string;
}
/**
 * Checks a filter against a schema before any instance is read: its shape
 * (`invalid_filter`, per the filter spec's *Shape*), then, per *Arrays as
 * values*, every property path must resolve (`unknown_property`), an array
 * used as a value — bare, or as the operand of `eq`/`ne` — on a property that
 * is not an array is refused, and so is an `in` operand that is not an array
 * (`type_mismatch`).
 */
export declare function checkFilter(filter: Filter | undefined, schema: NormalizedSchema, ctx: TypeResolutionContext, where?: string): void;
/**
 * `checkFilter` over the candidate schemas of one command (a schema and those
 * extending it): a path that resolves on none of them is `unknown_property`;
 * the candidates it does not resolve on keep matching as before.
 */
export declare function checkFilterOnCandidates(filter: Filter | undefined, candidates: NormalizedSchema[], ctx: TypeResolutionContext): void;
export declare function matchFilter(instance: TransientValue, filter: Filter | undefined, schema: NormalizedSchema, ctx: FilterEvalContext): Promise<boolean>;
/** True for embedded schemas — filters never traverse into embedded arrays as list targets here (out of scope for v1). */
export declare function assertNotEmbedded(schema: NormalizedSchema): void;
