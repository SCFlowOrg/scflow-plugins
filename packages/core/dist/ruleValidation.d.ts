import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { NormalizedSchema, TransientValue } from "./types.js";
/** `${each}`, the value an `each` gives in turn to the `with` of an `exists`. */
export declare const EACH: RegExp;
/** Whether a schema declares a rule: `checks`, `unique` or an `acyclic` relation. */
export declare function hasRules(schema: NormalizedSchema): boolean;
/** The path a `${this...}` value names, or `undefined` for anything else. */
export declare function thisPath(value: TransientValue): string[] | undefined;
/**
 * Checks the declarations of every rule against the whole model, once every
 * schema is processed: the paths of `when` and `require`, on the left and on
 * the right, and those of `each` and `with`, resolve and cross single-valued
 * relations only; the schema of an `exists` resolves (`unknown_schema`) and
 * `with` names its properties; a `unique` group names no generated relation;
 * an `acyclic` relation targets its own schema or an ancestor. Every other
 * breach is a `constraint_violation`.
 */
export declare function validateRules(schemas: ReadonlyMap<string, NormalizedSchema>, ctx: TypeResolutionContext): void;
//# sourceMappingURL=ruleValidation.d.ts.map