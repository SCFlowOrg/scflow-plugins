import type { Resolvers } from "./resolvers.js";
import type { ResolvedType } from "./schemaProcessing.js";
import type { Command, CommandResult, Key, NormalizedProperty, NormalizedSchema, PersistenceInterface, TransientObject, TransientValue } from "./types.js";
/**
 * Command processing, per document_part-definition-command.md's "Processing" section.
 */
declare function clone<T extends TransientValue>(value: T): T;
declare function keyOf(schema: NormalizedSchema, instance: TransientValue): Key;
declare function emptyResult(): CommandResult;
/**
 * Resolves a command's authored (possibly sugared) form to its canonical
 * `kind`/`schema` shape, per document_part-definition-command.md's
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
 * Runs `command` and shapes what it returns. Every caller — runCommand/
 * runScript/createScriptSession, see api.ts and script.ts — comes through
 * here, so `result` applies uniformly, including to a model command handed
 * on to runSchemaCommand.
 */
export declare function runCommand(impl: PersistenceInterface, rest: string, command: Command, resolvers: Resolvers): Promise<CommandResult>;
export { emptyResult, keyOf, clone, validateScalarValue, assertDistinct, requiresDistinct, validateMapValue, computePropertyValue };
