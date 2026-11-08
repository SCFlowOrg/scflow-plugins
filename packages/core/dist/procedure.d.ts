import type { AuthoredCommand, CommandResult } from "./types.js";
/**
 * Procedures, per packages/core/docs/spec/model-command-language.md#script: a
 * script with parameters, the declared body of an action. A procedure emits
 * MCL commands and calls of other actions through its host, and nothing else,
 * so it follows the contract of a body (see meta-model.md#action) whatever the
 * host: an environment, a test, or another language replaying it.
 */
/** A procedure as a module declares it in the `body` of an action. */
export interface Procedure {
    /** The parameters, as JSON Schema; the host validates them before the procedure runs. */
    parameters?: unknown;
    /** The steps, run in order. */
    commands: readonly unknown[];
    /** A placeholder giving the result; the result of the last step that ran when absent. */
    result?: string;
}
/** What a procedure runs its steps through. */
export interface ProcedureHost {
    /**
     * Runs one command, in the transaction of the procedure. A placeholder reading
     * the clock is still in the command: the host records it as it is and runs
     * the result of `resolveClockPlaceholders`.
     */
    runCommand(command: AuthoredCommand): Promise<CommandResult>;
    /** Calls an action by id, in the same transaction. A `call` step without it is refused with `unknown_action`. */
    call?(id: string, params: unknown): Promise<unknown>;
}
/**
 * Runs `procedure` with `params` through `host` and returns its result: its
 * `result` resolved when given, else the result of the last step that ran.
 *
 * Each step is a command, a `call`, an `each` with its `do`, or a `fail`; `as`
 * names its result for later placeholders, and a step whose `when` does not
 * hold on the parameters and the named results is skipped, its `as` left
 * unset. An `each` runs its `do` once per entry of the array it gives, the
 * entry named by `as`, and a name set inside `do` stays local to that run. A
 * `fail` refuses the procedure with `procedure_failed` and its message. A
 * command's `input`, `filters` and `result`, and a call's `with`, are resolved
 * first; a `${this...}` of a filter is left for the command, and a placeholder
 * reading the clock in `input`, `filters` or `with` is left for the host, so
 * that the run log records it as the procedure emitted it.
 *
 * Throws `invalid_script_step` for a step of another shape, `procedure_failed`,
 * `unknown_reference` for a placeholder that does not resolve, `unknown_action`
 * for a call the host cannot make, and whatever a command or a call throws.
 */
export declare function runProcedure(procedure: Procedure, params: unknown, host: ProcedureHost): Promise<unknown>;
/**
 * The command a host runs for a command emitted by a body: the placeholders
 * reading the clock in its `input` and `filters` resolved, every other
 * placeholder left as it is, and `command` unchanged so that it can be recorded.
 * The `input` of a command on a model schema is left whole: a `default_value`
 * in it belongs to the instances that schema will construct.
 */
export declare function resolveClockPlaceholders(command: AuthoredCommand): AuthoredCommand;
//# sourceMappingURL=procedure.d.ts.map