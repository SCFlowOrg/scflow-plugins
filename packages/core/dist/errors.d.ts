/**
 * Every exception code named across the Model convention's "Exceptions" tables
 * (Command, TypeScript API, Persistence Interface, Schema Processing, Filter,
 * Script), collected under one error class so callers can branch on `.code`
 * instead of parsing messages.
 */
export declare const ErrorCode: {
    readonly unknown_persistent_format: "unknown_persistent_format";
    readonly dataset_already_exists: "dataset_already_exists";
    readonly dataset_not_found: "dataset_not_found";
    readonly duplicate_name: "duplicate_name";
    readonly key_not_found: "key_not_found";
    readonly invalid_dump: "invalid_dump";
    readonly missing_command_kind: "missing_command_kind";
    readonly ambiguous_command_kind: "ambiguous_command_kind";
    readonly unknown_command_property: "unknown_command_property";
    readonly unknown_schema: "unknown_schema";
    readonly empty_input: "empty_input";
    readonly constraint_violation: "constraint_violation";
    /**
     * `result` is not a mapping, or carries a key other than `properties`/
     * `before` — see document_part-definition-command.md's "Result shaping".
     * A name in `result.properties` that isn't declared on the target schema
     * throws `unknown_property` instead, the code Filter already uses for a
     * property path that doesn't resolve.
     */
    readonly unknown_result_option: "unknown_result_option";
    /**
     * A text operation (an `update` patch value that is a mapping) whose key is
     * neither `append` nor `replace`, or that carries several keys — see the
     * part `command`'s "Text operations". Malformed operands of a valid
     * operation throw `constraint_violation` instead.
     */
    readonly unknown_text_operation: "unknown_text_operation";
    /** A `replace` finds no occurrence of `find` in the current value (`all: true` included). */
    readonly text_not_found: "text_not_found";
    /** A `replace` without `all: true` finds several occurrences of `find`. */
    readonly text_not_unique: "text_not_unique";
    /**
     * Thrown by validateRelationTargets (command.ts) when a relation
     * property's value doesn't resolve, by key, to an instance of that
     * relation's declared schema or a schema extending it — see
     * document_part-definition-relations.md and document_part-definition-
     * command.md's Exceptions table.
     */
    readonly unknown_relation_target: "unknown_relation_target";
    readonly not_upgrade_locator: "not_upgrade_locator";
    readonly upgrade_locator: "upgrade_locator";
    /**
     * Not named in document_part-definition-typescript_api_model_upgrade.md's
     * upgradeDataset exceptions table as written (only unknown_persistent_format/
     * dataset_not_found/not_upgrade_locator are listed there), but
     * document_part-definition-model_upgrade.md's concept doc is explicit that
     * an incompatible change "is rejected — the modelling language does not
     * perform it." Added here the same way deleteDataset was added to
     * PersistenceInterface: implementation needed a code the doc doesn't yet
     * spell out. Flagged in scaffoldplan-log.md for Rémi to fold back into the
     * vault doc's exceptions table.
     */
    readonly incompatible_upgrade: "incompatible_upgrade";
    /** beginTransaction/prepareTransaction/commitTransaction/rollbackTransaction/revert, on a locator whose format's supportsTransactions isn't true. */
    readonly transactions_not_supported: "transactions_not_supported";
    /** prepareTransaction/commitTransaction/rollbackTransaction/revert, when the locator has no open transaction (through this ApiSession). */
    readonly no_transaction_in_progress: "no_transaction_in_progress";
    /** commitTransaction/rollbackTransaction, when transactionId doesn't match the locator's currently open transaction. */
    readonly transaction_id_mismatch: "transaction_id_mismatch";
    /** prepareTransaction, when the locator's open transaction is nested more than one deep. */
    readonly transaction_not_outermost: "transaction_not_outermost";
    /** runCommand/runScript/createScriptSession/ScriptSession.run/revert/beginTransaction/prepareTransaction, when the locator's open transaction is already prepared. */
    readonly transaction_prepared: "transaction_prepared";
    /** revert, when the value is not a delta returned by prepareTransaction. */
    readonly invalid_delta: "invalid_delta";
    /** revert, when the dataset's versions differ from the versions the delta embeds. */
    readonly stale_delta: "stale_delta";
    readonly unknown_extends_target: "unknown_extends_target";
    readonly extends_cycle: "extends_cycle";
    readonly duplicate_property_name: "duplicate_property_name";
    /**
     * A property overriding an inherited one of the same name states a
     * different `type`. Restating the inherited type is fine — it's what makes
     * the two the same property; changing it isn't an override at all, so it's
     * rejected rather than silently taken. See document_part-feature-schema_processing.md's
     * "Extends resolution".
     */
    readonly property_type_change: "property_type_change";
    readonly inverse_name_conflict: "inverse_name_conflict";
    readonly unknown_scalar_type: "unknown_scalar_type";
    /**
     * A filter that is not a mapping (an array, a string...), an `and`/`or`
     * that is not an array, or a `not` that is not a mapping — see
     * document_part-definition-filter.md's "Shape". Without it, an array filter
     * reached `Object.entries` and surfaced as `unknown_property` on "0".
     */
    readonly invalid_filter: "invalid_filter";
    readonly unknown_property: "unknown_property";
    readonly invalid_operator: "invalid_operator";
    readonly type_mismatch: "type_mismatch";
    readonly unknown_reference: "unknown_reference";
};
export type ErrorCodeName = keyof typeof ErrorCode;
export declare class ModelError extends Error {
    readonly code: ErrorCodeName;
    constructor(code: ErrorCodeName, message?: string);
}
export declare function modelError(code: ErrorCodeName, message?: string): ModelError;
