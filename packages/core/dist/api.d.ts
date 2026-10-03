import type { AuthoredCommand, AuthoredScript, CommandResult, ObservableChange, ObservableDelta, ObservableListener, PersistenceInterface, TransientValue } from "./types.js";
export type { ObservableChange, ObservableDelta, ObservableListener };
import type { ScriptSession } from "./script.js";
export declare function registerPersistentFormat(impl: PersistenceInterface): void;
export declare function initDataset(locator: string, name: string): Promise<TransientValue>;
export declare function queryDataset(locator: string): Promise<TransientValue>;
/**
 * Bumps model_major_version and/or data_major_version by 1, resetting that
 * part's minor version to 0 (semver-style) — confirmed with Rémi 2026-08-12,
 * see scaffoldplan-log.md.
 */
export declare function bumpMajorVersions(locator: string, bumpModel: boolean, bumpPdata: boolean): Promise<TransientValue>;
export declare function deleteDataset(locator: string): Promise<TransientValue>;
export interface RestoreResult {
    dataset: TransientValue;
    pendingRealignment: TransientValue[];
}
type DumpFormat = "json" | "yaml";
/**
 * Serializes the dataset's model (schemas, scalar types) and data (every
 * instance of every schema the dataset itself defines) as a single string.
 * Deliberately dumps by schema name rather than filtering on `is_root`: the
 * fixture model in packages/conformance only tags `task` `is_root: true`
 * (not `person`/`comment`, which are still queried/created directly at the
 * top level today) — `is_root` isn't consistently authored yet, and every
 * schema already has its own independent store regardless of it. Embedded
 * schemas are skipped: they have no store of their own, only ever nesting
 * inside their owner's instance. See scaffoldplan-log.md for the full
 * reasoning; worth revisiting once the dataset's own auto-relation-per-root-
 * schema mechanism (document_part-feature-dataset.md) is implemented.
 */
export declare function dumpDataset(locator: string, format: DumpFormat): Promise<string>;
/**
 * Creates a new dataset at `locator` from a `dumpDataset` output — the exact
 * dumped versions/timestamps are carried over (via `updateDataset` right after
 * `createDataset`), not reset the way a fresh `initDataset` would, since a
 * restore is meant to reproduce the prior state exactly. The area's own
 * built-in, if the dump carries a synthesized entry for it (see
 * `builtinImportRecord`), is never installed as a standing import: every
 * restored instance of a built-in schema is checked against its current
 * definition instead (see `reconcileRestoredBuiltinData`). An instance whose
 * schema is missing everywhere is kept dormant. A restore that fails once the
 * dataset is created deletes it again, so it creates nothing.
 * `pendingRealignment` lists every import restored with a `none` caching
 * policy still needing manual realignment; the built-in never appears in it,
 * and no other kind of import is implemented yet (see scaffoldplan.md), so
 * it is always `[]`.
 */
export declare function restoreDataset(locator: string, dump: string, format: DumpFormat): Promise<RestoreResult>;
/**
 * Creates a temporary dataset holding a copy of `locator`'s current model
 * (schemas + scalar types, not data) and returns its locator. Every
 * subsequent `schema`/`scalar_type` change is made against *that* locator via
 * `runCommand`/`runScript` — never against `locator` itself, see
 * command.ts's `not_upgrade_locator` gating.
 */
export declare function createUpgradeLocator(locator: string): Promise<string>;
/**
 * Returns the model changes recorded in `upgradeLocator` so far, structured
 * as a `CommandResult`: `before`/`after` hold every added/modified/removed
 * `schema`/`scalar_type` (an addition has no `before` entry, a removal no
 * `after` entry — the two arrays aren't index-parallel here, unlike an
 * ordinary command's, since a batch of model edits is inherently mixed-kind).
 * `cascade-deleted` holds schemas that weren't themselves edited but
 * transitively `extends` one that was — "considered as deleted", per
 * document_part-definition-model_upgrade.md.
 *
 * `source_locator` and `namespace` are the marker's own, so an upgrade
 * locator identifies the dataset it was created for on its own terms: a
 * caller holding nothing but the locator — one left on disk by an earlier
 * process, say — recovers that dataset from here rather than having to
 * remember it from the `createUpgradeLocator` call.
 */
export declare function queryUpgradeLocator(upgradeLocator: string): Promise<{
    source_locator: string;
    namespace: string;
    commandResult: CommandResult;
}>;
export interface CheckUpgradeResult {
    autoUpdate: TransientValue[];
    modifiedSchema: TransientValue[];
    lostSchema: TransientValue[];
}
/**
 * Analyses the data in the dataset at `locator` against the modified model
 * held in `upgradeLocator`. See `classifySchemaInstances` above for what
 * counts as automatic.
 */
export declare function checkUpgrade(locator: string, upgradeLocator: string): Promise<CheckUpgradeResult>;
/**
 * Applies every automatic change recorded in `upgradeLocator` to the dataset
 * at `locator`: backfills every instance `checkUpgrade` would put in
 * `autoUpdate`, replaces/removes the changed `schema`/`scalar_type`
 * definitions, and bumps `model_minor_version` (plus `data_minor_version` if
 * any instance was actually touched). Rejects outright — `incompatible_upgrade`
 * — if `checkUpgrade` would report any `modifiedSchema`/`lostSchema` entries,
 * per document_part-definition-model_upgrade.md's "If the change is
 * incompatible, it is rejected." Not in
 * document_part-definition-typescript_api_model_upgrade.md's own exceptions
 * table as written — see errors.ts's `incompatible_upgrade` doc comment.
 */
export declare function upgradeDataset(locator: string, upgradeLocator: string): Promise<CommandResult>;
export declare function runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
export declare function runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
/**
 * Opens a `ScriptSession` against `locator` — the incremental counterpart to
 * `runScript` above, for a caller (today: `@scfloworg/repl`) that wants to
 * run one `ScriptCommand` at a time, over an open-ended period, rather than a
 * complete `Script` in one call. See script.ts's `createScriptSession`.
 *
 * `resolvers` (schemas/scalar_types) are loaded once, when the session opens
 * — a schema added mid-session via `addSchema` on this same locator won't be
 * picked up by later `run()` calls on this session. Acceptable for now (the
 * REPL's `:new`/`:use` already implies "open a fresh session"); revisit if
 * that turns out to matter in practice.
 *
 * Unlike `runScript`'s single bump for the whole script, each `run()` call
 * here bumps `data_minor_version` on its own if it wasn't a `query` — every
 * separately-typed command is its own change, not a batch.
 */
export declare function createScriptSession(locator: string): Promise<ScriptSession>;
export declare function subscribeObservable(locator: string, listener: ObservableListener): () => void;
/** Opaque; only meaningful to the `ApiSession` that issued it. */
export type TransactionId = string;
/** A dataset's four version numbers. */
export interface DatasetVersions {
    model_major_version: number;
    model_minor_version: number;
    data_major_version: number;
    data_minor_version: number;
}
/**
 * Opaque, JSON-serializable and immutable. Carries no reference to the
 * session or the transaction that produced it; a caller stores it, serializes
 * it and hands it back to `ApiSession.revert`. Its structure is not part of
 * the contract.
 */
export type Delta = TransientValue;
/** What `prepareTransaction` resolves to. */
export interface PreparedTransaction {
    /** False when the transaction changed nothing; `delta` is then empty. */
    changed: boolean;
    delta: Delta;
    /** The versions the dataset has once the transaction is finalized. */
    versions: DatasetVersions;
}
export interface ApiSession {
    runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
    runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
    createScriptSession(locator: string): Promise<ScriptSession>;
    /**
     * Drops `locator`'s cached `Resolvers`, so the next call against it loads
     * the model fresh; a no-op for a `locator` this session never cached. A
     * `ScriptSession` already open against `locator` picks the reload up too —
     * its lookup runs once per `run()`, against this same cache. Also rolls
     * back `locator`'s open transaction, if any: a session told its view of a
     * locator may be stale can no longer trust the writes it captured for it.
     * The rollback itself is storage I/O and so asynchronous even though this
     * method isn't — it's queued to run, and guaranteed to finish before any
     * later call this session
     * makes against the same `locator`, but not necessarily before
     * `invalidate` itself returns.
     */
    invalidate(locator: string): void;
    /** Whether `locator`'s persistent format permits the rest of this section to run against it. */
    supportsTransactions(locator: string): Promise<boolean>;
    beginTransaction(locator: string, label?: string): Promise<TransactionId>;
    /**
     * The failable phase of the outermost commit, per the spec's "Two-phase
     * commit". Accepted only at depth one; once it succeeds the transaction is
     * prepared: it refuses commands, `revert` and a nested begin, and accepts
     * only `commitTransaction` (which then cannot fail) or
     * `rollbackTransaction`. Resolves to the transaction's delta and to the
     * versions the dataset will have once finalized, so a caller can use both
     * inside its own batch before the commit.
     */
    prepareTransaction(locator: string, transactionId: TransactionId): Promise<PreparedTransaction>;
    /** An outermost commit on a transaction not yet prepared runs the prepare phase first; it can fail only there. */
    commitTransaction(locator: string, transactionId: TransactionId): Promise<void>;
    rollbackTransaction(locator: string, transactionId: TransactionId): Promise<void>;
    /**
     * Applies the inverse of `delta` inside the open transaction on `locator`,
     * per the spec's "REVERT". Throws `stale_delta` when the dataset's versions
     * differ from those the delta embeds, which makes a revert the first change
     * of its transaction; nothing is written then.
     */
    revert(locator: string, delta: Delta): Promise<void>;
    queryDataset(locator: string): Promise<TransientValue>;
    dumpDataset(locator: string, format: "json" | "yaml"): Promise<string>;
    /** Also drops the locator's cache and rolls back its open transaction, as `invalidate` does, before deleting. */
    deleteDataset(locator: string): Promise<TransientValue>;
}
/**
 * Creates an `ApiSession`. Caching: the first call against a given
 * `locator`, through any method below, loads and keeps that locator's
 * `Resolvers` for the life of the session; every later call against the same
 * `locator`, through this same session, reuses them — including a
 * `ScriptSession` this session opens later, or a `runCommand`/`runScript`
 * call made in between two of that `ScriptSession`'s `run()` calls. A plain
 * performance optimization, not a consistency guarantee: this never checks
 * whether a locator's model changed since it was cached. A caller that knows
 * a locator's model changed — `upgradeDataset` against that locator's own
 * upgrade locator, say — drops the stale entry with `invalidate`; one with no
 * way to know starts a new session, or uses the plain `runCommand`/
 * `runScript`/`createScriptSession` instead.
 *
 * The cache is a `Map<locator, Promise<Resolvers>>` rather than
 * `Map<locator, Resolvers>` so that two calls against the same locator
 * arriving before the first `loadResolvers` has resolved still share the one
 * in-flight load instead of racing to start a second.
 *
 * Every method below that touches storage or transaction state runs through
 * `serialize`, the per-locator queue of the spec's "SESSION QUEUE": each such
 * call waits for any earlier one against the same locator to settle before
 * it starts, and a failed call does not stop the queue. This covers a caller
 * that does not await one call before making the next, `invalidate`'s
 * unawaited rollback, and the session's own `queryDataset`/`dumpDataset`/
 * `deleteDataset`, which would otherwise read or act on an intermediate
 * state.
 */
export declare function createApiSession(): ApiSession;
