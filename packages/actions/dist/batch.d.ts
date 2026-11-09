import type { ActionRegistry } from "./registry.js";
import type { RunEntry, RunHost, RunTrace } from "./types.js";
/**
 * A step of a batch run by this package: a call of an action by id, with its
 * parameters in `with`, its result named by `as`.
 */
export interface BatchCall {
    readonly call: string;
    readonly with?: unknown;
    readonly as?: string;
}
/**
 * A batch: a script whose steps call actions, with no parameters
 * (`packages/core/docs/spec/model-command-language.md`, section Script). This
 * package runs the batches whose steps are only calls; a batch with `when`,
 * `each` or `fail` runs through the script runner of the engine.
 */
export interface Batch {
    readonly commands: readonly BatchCall[];
    /** A placeholder giving the result of the batch; the result of its last call when absent. */
    readonly result?: string;
}
/** What a batch gives: its result, and the entry of each of its calls, in order. */
export interface BatchOutcome {
    readonly result: unknown;
    readonly entries: readonly RunEntry[];
}
/**
 * Runs a batch of calls in order through a registry, each a run of
 * `registry.run` with the host, so the run log gets one entry per call.
 * Before each call, the placeholders of its `with` are resolved against the
 * results named by the `as` of earlier calls.
 *
 * The batch is checked whole before any call: a step that is not a `call`
 * with only `with` and `as`, or a batch with `parameters`, is refused with
 * `invalid_script_step`. A placeholder naming an `as` name not set yet is
 * refused with `unknown_reference`. A refused call stops the batch and its
 * exception is thrown as is.
 *
 * It opens no transaction: the host runs the whole batch in one, and rolls it
 * back when the batch throws, so a batch can be undone as one.
 */
export declare function runBatch<C = RunTrace>(registry: ActionRegistry<C>, batch: Batch, host?: RunHost<C>): Promise<BatchOutcome>;
//# sourceMappingURL=batch.d.ts.map