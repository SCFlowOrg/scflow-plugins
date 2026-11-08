import type { Action, RunEntry, RunHost, RunOutcome, RunTrace } from "./types.js";
/** A registry of actions, each known by its id. */
export interface ActionRegistry<C = RunTrace> {
    /**
     * Adds an action. Its id must be a namespace, a slash and a name, and its
     * parameters a valid JSON Schema object, or it is refused with
     * `constraint_violation`; an id already registered is refused with
     * `duplicate_name`.
     */
    register(action: Action<C>): void;
    /** The action with this id, or `undefined`. */
    get(id: string): Action<C> | undefined;
    /** Every action, in the order of registration. */
    list(): readonly Action<C>[];
    /**
     * Runs one action: checks its parameters (see `validateParameters`), runs its
     * body with the context the host builds, and records the call as a run
     * entry, which `host.onEntry` receives, done or refused. An id that names no
     * action is refused with `unknown_action`, and no entry is recorded.
     *
     * It opens no transaction: the host runs it inside the transaction of the
     * action.
     */
    run(id: string, params?: unknown, host?: RunHost<C>): Promise<RunOutcome>;
}
/** The run entry recorded for an exception a run threw, if any. */
export declare function entryOfRefusal(error: unknown): RunEntry | undefined;
/** Creates an empty registry. `C` is the context a host gives the bodies, the trace by default. */
export declare function createActionRegistry<C = RunTrace>(): ActionRegistry<C>;
/** A run log: the entries of the runs it is given to, in order. */
export interface RunLog {
    readonly entries: readonly RunEntry[];
    /** Adds an entry; pass it as `RunHost.onEntry`. */
    readonly record: (entry: RunEntry) => void;
}
/** Creates an empty run log, kept in memory. */
export declare function createRunLog(): RunLog;
//# sourceMappingURL=registry.d.ts.map