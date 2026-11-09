import type { Filter as CommandFilter } from "./types.js";
import type { Resolvers } from "./resolvers.js";
import type { ResolvedType } from "./schemaProcessing.js";
import type { Command, CommandResult, Key, NormalizedProperty, NormalizedSchema, PersistenceInterface, TransientObject, TransientValue } from "./types.js";
/**
 * Command processing, per packages/core/docs/spec/model-command-language.md#command's "Processing" section.
 */
declare function clone<T extends TransientValue>(value: T): T;
declare function keyOf(schema: NormalizedSchema, instance: TransientValue): Key;
declare function emptyResult(): CommandResult;
/**
 * Resolves a command's authored (possibly sugared) form to its canonical
 * `kind`/`schema` shape, per packages/core/docs/spec/model-command-language.md#command's
 * "Authored form": `query`/`create`/`update`/`delete` are also accepted as
 * top-level keys — the key names `kind`, its value names `schema`. Exactly
 * one of `kind` or one sugar key must be given. Idempotent: a command
 * already in canonical form (or holding neither) passes straight through to
 * the relevant error/no-op, so calling it more than once on the same value
 * down a call chain is harmless.
 *
 * Also rejects any property outside `ALLOWED_COMMAND_KEYS` with
 * `unknown_command_property` — added so a misspelled property (`filter` for
 * `filters`) is caught here instead of being silently dropped and its
 * property falling back to its default. That default is particularly sharp
 * for `filters`: an absent filter matches every instance (see
 * matchFilter in filter.ts), so a typo'd `filters` on `update`/`delete`
 * used to silently target the whole schema instead of throwing.
 */
export declare function resolveCommandForm(raw: unknown): Record<string, unknown>;
declare function coerceScalar(value: TransientValue, base: "string" | "number" | "integer" | "boolean"): TransientValue;
/**
 * Validates the value of a map property: a mapping, whose number of entries
 * respects the property's `min_length` and `max_length`, each key valid for the
 * key type and each value for the value type. `null` and an absent value are
 * the empty map.
 */
declare function validateMapValue(propName: string, resolved: Extract<ResolvedType, {
    kind: "map";
}>, propConstraints: Record<string, TransientValue>, value: TransientValue | undefined): void;
declare function computePropertyValue(prop: NormalizedProperty, hasProvided: boolean, providedRaw: TransientValue | undefined, resolved: ResolvedType, instanceSoFar: TransientObject, schema: NormalizedSchema, datasetValue: TransientValue): TransientValue;
/** Whether the constraints of a property require its entries to be distinct: `is_set` and `is_unique`. */
declare function requiresDistinct(constraints: Record<string, TransientValue>): boolean;
/** Refuses a value of an `is_set` or `is_unique` property that holds the same entry twice, with `constraint_violation`. */
declare function assertDistinct(propName: string, values: TransientValue[]): void;
declare function validateScalarValue(propName: string, base: string, value: TransientValue, eff: Record<string, TransientValue>): void;
/**
 * Per-`executeCommand`-call cache for the live join a virtual relation reads
 * from — keyed by `${declaringRootSchema.name}::${prop.name}`, each entry a
 * (lazily built, memoized) `targetKey -> [keys]` reverse index over that
 * declaring family. Without it, `liveInverseKeys`
 * would rescan the whole declaring family from scratch for every candidate
 * instance being resolved (O(N x family size) for an N-instance query);
 * with it, the family is scanned once per (declaringRoot, prop) pair for the
 * whole command, and every candidate after the first is an O(1) map lookup.
 * Instantiated fresh in `executeCommand` and threaded through every call
 * below that resolves a virtual relation — never reused across two
 * `executeCommand` calls (see `runUpdateOne`'s recursive `runCommand`),
 * since a command earlier in the same script, or a write earlier in this
 * same command, may have changed the very data the index would reflect.
 */
type LiveJoinCache = Map<string, Promise<Map<Key, Key[]>>>;
/**
 * Fills every generated (virtual) relation property on `instance` with its
 * live-joined value. Mutates and returns `instance`; callers that need to
 * keep the original pass a clone.
 */
declare function resolveVirtualProperties(impl: PersistenceInterface, rest: string, resolvers: Resolvers, schema: NormalizedSchema, instance: TransientObject, cache: LiveJoinCache): Promise<TransientObject>;
/** An instance named by the impact of a delete. */
export interface ImpactedInstance {
    schema: string;
    key: Key;
}
/** A `restrict` reference that refuses a delete: from an instance that stays to one it would remove. */
export interface BlockingReference extends ImpactedInstance {
    property: string;
    target: ImpactedInstance;
}
/** What a delete would do, given before it runs (see Action, Impact of a delete, in `docs/spec/meta-model.md`). */
export interface DeleteImpact {
    /** Each instance and facet instance the delete would remove. */
    removed: ImpactedInstance[];
    /** The references that refuse the delete; it runs only when there is none. */
    blocked: BlockingReference[];
}
/**
 * The impact of deleting the instances of `schemaName` matched by `filters`.
 * Writes nothing. Throws what a `query` of them throws.
 */
export declare function deleteImpact(impl: PersistenceInterface, rest: string, resolvers: Resolvers, schemaName: string, filters: CommandFilter | undefined): Promise<DeleteImpact>;
/**
 * Whether `schema` is `ancestorName` itself or extends it, directly or
 * transitively — the mirror image of `collectExtendingSchemas` (which walks
 * from a schema down to its descendants): this walks up from `schema` via
 * `extends` instead, to check whether it eventually reaches `ancestorName`.
 */
declare function isSchemaOrDescendant(schema: NormalizedSchema, ancestorName: string, resolvers: Resolvers): boolean;
/**
 * Every schema whose instances a command targeting `schema` should match:
 * `schema` itself, plus every schema extending it, directly or through
 * further extension — per packages/core/docs/spec/meta-model.md#schema's `extends`
 * ("A command's `schema` matches instances of that schema and,
 * transitively, instances of every schema extending it") and
 * packages/core/docs/spec/model-command-language.md#command's Processing step 4. Walks each
 * candidate's own `extends` chain up to the root rather than walking
 * `schema`'s descendants down, since NormalizedSchema only carries the
 * parent link (`extends`), not a materialized list of children.
 */
declare function collectExtendingSchemas(schema: NormalizedSchema, resolvers: Resolvers): NormalizedSchema[];
/**
 * Runs `command` and shapes what it returns. Every caller — runCommand/
 * runScript/createScriptSession, see api.ts and script.ts — comes through
 * here, so `result` applies uniformly, including to a model command handed
 * on to runSchemaCommand.
 */
export declare function runCommand(impl: PersistenceInterface, rest: string, command: Command, resolvers: Resolvers): Promise<CommandResult>;
export { emptyResult, keyOf, clone, coerceScalar, validateScalarValue, assertDistinct, requiresDistinct, validateMapValue, computePropertyValue, collectExtendingSchemas, resolveVirtualProperties, isSchemaOrDescendant };
//# sourceMappingURL=command.d.ts.map