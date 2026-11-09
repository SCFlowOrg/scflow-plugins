import type { ResolversLookup } from "./resolvers.js";
import type { CommandResult, PersistenceInterface, Script, ScriptCommand, TransientValue } from "./types.js";
/**
 * Script processing, per packages/core/docs/spec/model-command-language.md#script.
 *
 * The named-results context a script builds up as it runs (`namedResults` in
 * packages/core/docs/spec/model-command-language.md#script's "Chaining" section) is factored out
 * into `createScriptSession` below, so it can outlive a single `runScript`
 * call. `runScript` is a thin loop over one session, for a complete `Script`
 * run start-to-finish in one call. `@scfloworg/repl` uses the same session
 * directly instead, keeping it alive across many separately-typed commands —
 * see packages/repl/docs/commands.md.
 *
 * `createScriptSession`/`run` take a `getResolvers: ResolversLookup` rather
 * than a resolved `Resolvers` value — a deferred, re-callable way to get the
 * locator's `Resolvers`, called once per `run()`. This keeps the caching
 * policy entirely out of script.ts: api.ts's plain `createScriptSession`
 * loads once and hands back a lookup that just returns that same value every
 * time (see api.ts), while `ApiSession.createScriptSession`
 * (see `docs/sessions.md`) hands
 * back a lookup backed by its own per-locator cache — shared with, and
 * reused by, every other call the same `ApiSession` makes against that
 * locator, including a second `ScriptSession` opened against it later.
 */
/**
 * Runs commands one at a time on one dataset, keeping the named results of
 * earlier commands in `variables` for the placeholders of later ones.
 * `runScript` is a loop over one session; `@scfloworg/repl` keeps one open
 * across separately typed commands.
 */
export interface ScriptSession {
    /** Named results so far, keyed by each step's `as`. */
    readonly variables: Record<string, TransientValue>;
    /** Resolve placeholders in `scriptCommand` against `variables` (+ `dataset`), run it, record `as` if given. */
    run(scriptCommand: ScriptCommand): Promise<CommandResult>;
}
/**
 * Opens a script session against `rest`: fetches the dataset's transient
 * value once (used for `${dataset...}` placeholders throughout the session,
 * exactly as a single `runScript` call already did), and returns a `run`
 * function that can be called any number of times, threading `variables`
 * through each call the way a `Script`'s steps do within one array.
 */
export declare function createScriptSession(impl: PersistenceInterface, rest: string, getResolvers: ResolversLookup): Promise<ScriptSession>;
export declare function runScript(impl: PersistenceInterface, rest: string, script: Script, getResolvers: ResolversLookup): Promise<CommandResult>;
//# sourceMappingURL=script.d.ts.map