import type { Resolvers } from "./resolvers.js";
import type { Key, PersistenceInterface, TransientValue } from "./types.js";
/**
 * Declared rules, per packages/core/docs/spec/meta-model.md#rules: `checks`
 * (`require` and `exists`), `unique` and `acyclic`. They only refuse. The
 * engine evaluates them at the end of a transaction, in its prepare phase,
 * on the instances the transaction wrote and on those whose rules read a path
 * that changed (`evaluateRules` with the delta), and on every instance after
 * an upgrade (`evaluateRules` with `"all"`). A breach is reported as a
 * `RuleViolation`, which `ruleViolationError` turns into `rule_violation`.
 *
 * `set_once` and `on_delete` are checked by the command itself (command.ts),
 * since each concerns one write.
 */
/** One breach of a rule: its name, the schema that declares it and the key of the instance at fault. */
export interface RuleViolation {
    rule: string;
    schema: string;
    key: Key;
    message: string;
}
/** One instance a transaction touched: `after` is `undefined` for a deleted one. */
export interface TouchedInstance {
    schema: string;
    key: Key;
    after: TransientValue | undefined;
}
/** Whether the model declares any rule on a schema with instances: without one, nothing needs capturing. */
export declare function modelHasRules(resolvers: Resolvers): boolean;
/**
 * The breaches of the declared rules, on the instances `scope` concerns: with
 * the instances a transaction touched, the instances it wrote of each schema
 * with rules, and, for a check reading a path through a schema whose instances
 * changed (the schema of an `exists` included), every instance of the schema;
 * with `"all"`, every instance of the dataset. An imported instance is read but
 * never at fault, since it cannot be changed here. Reads only.
 */
export declare function evaluateRules(impl: PersistenceInterface, rest: string, resolvers: Resolvers, scope: readonly TouchedInstance[] | "all"): Promise<RuleViolation[]>;
/**
 * The `rule_violation` refusing a transaction for `violations`: `details`
 * gives the first breach as `rule`, `schema` and `key`, and every breach in
 * `violations`.
 */
export declare function ruleViolationError(violations: readonly RuleViolation[], what?: string): Error;
//# sourceMappingURL=rules.d.ts.map