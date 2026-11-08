import type { DeleteImpact } from "./command.js";
import type { DatasetModel as LoadedDatasetModel } from "./datasetModules.js";
import type { Filter as CommandFilter } from "./types.js";
import type { UpgradeModuleOptions, UpgradeModuleResult } from "./migrations.js";
import type { CheckImportResult, RefreshResult } from "./imports.js";
import type { ModuleManifest } from "./mclCore.js";
import type { AuthoredCommand, AuthoredScript, CommandResult, Key, ObservableChange, ObservableDelta, ObservableListener, PersistenceInterface, TransientValue } from "./types.js";
export type { ObservableChange, ObservableDelta, ObservableListener };
import type { ScriptSession } from "./script.js";
/** Registers `impl` under `impl.name` for the free functions, the prefix of the locators it serves; a later registration under the same name replaces the earlier one. An engine made by `createEngine` does not see it. */
export declare function registerPersistentFormat(impl: PersistenceInterface): void;
/** What a new dataset is created with. */
export interface InitDatasetOptions {
    /**
     * The modules the dataset uses, each embedded with it. Published modules
     * (`publisher:module`) and local modules (`local:<name>`) alike; `mcl:core` is
     * always there and is never listed.
     */
    modules?: ModuleManifest[];
}
/** What `restoreDataset` returns: the restored dataset, and the imports restored without data (caching policy `none`) that still need realigning. */
export interface RestoreResult {
    dataset: TransientValue;
    pendingRealignment: TransientValue[];
}
type DumpFormat = "json" | "yaml";
/** Entities impacted by an upgrade: updated automatically (defaulted or removed properties), schema modified without automatic update, schema lost. */
export interface CheckUpgradeResult {
    autoUpdate: TransientValue[];
    modifiedSchema: TransientValue[];
    lostSchema: TransientValue[];
}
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
 * the contract. It is meaningful only against the dataset it came from:
 * `revert` checks the dataset's versions, not its identity.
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
/**
 * Runs commands and scripts like the free functions, caching each locator's `Resolvers`, and holds transactions, deltas and `revert`.
 * See `docs/sessions.md`.
 */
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
    /**
     * Opens a transaction on `locator`, or deepens the one already open and
     * returns its id. `label` is an informational tag (an entry of a UI history
     * list, say) with no role in nesting, delta or revert.
     */
    /** The model the dataset at `locator` reads from its modules, or `null` when it uses none. */
    datasetModel(locator: string): Promise<LoadedDatasetModel | null>;
    /**
     * What deleting the instances of `schema` matched by `filters` would remove
     * and what refuses it, without writing anything. Throws what a `query` throws.
     */
    deleteImpact(locator: string, schema: string, filters?: CommandFilter): Promise<DeleteImpact>;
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
     * of its transaction; nothing is written then. It writes the stored
     * instances directly and never replays a command, so it neither
     * re-validates against the current model nor re-triggers side effects. It is
     * one data change: the minor data version moves once, unless the delta is
     * empty, which changes nothing.
     */
    revert(locator: string, delta: Delta): Promise<void>;
    queryDataset(locator: string): Promise<TransientValue>;
    dumpDataset(locator: string, format: "json" | "yaml"): Promise<string>;
    /** Also drops the locator's cache and rolls back its open transaction, as `invalidate` does, before deleting. */
    deleteDataset(locator: string): Promise<TransientValue>;
    /**
     * Upgrades the module `manifest.name` of the dataset at `locator` to
     * `manifest`: a newer version, or the same version with another digest. In
     * one transaction, which joins the one this session has open on `locator`:
     * embeds `manifest` in place of the embedded manifest, runs the migrations
     * whose `to` is newer than the embedded version and not newer than
     * `manifest.version`, in version order (each through `options.migrate`,
     * or its declared form when `migrate` returns `false`), then checks every
     * instance of the schemas of the module against the new schemas, as a
     * compatible change: a missing property takes its default and an undeclared
     * one is dropped. Bumps `data_minor_version` when an instance changed;
     * observers get a reset. On a format without transactions, an upgrade
     * without migrations is checked before anything is written.
     *
     * Throws `dataset_not_found`; `key_not_found` when the dataset does not use
     * the module; `constraint_violation` for a manifest that breaks the `module`
     * schema, a local module, an older version, or the embedded version and
     * digest; `transactions_not_supported` for migrations on a format without
     * transactions; `incompatible_upgrade` when an instance does not match the
     * new schemas after the migrations; and what a migration throws. A refused
     * upgrade changes nothing.
     */
    upgradeModule(locator: string, manifest: ModuleManifest, options?: UpgradeModuleOptions): Promise<UpgradeModuleResult>;
    /**
     * Embeds in the dataset at `locator` each of `manifests` it does not use yet,
     * dependencies first, as Adding a module in Model Upgrade says, and returns the
     * keys added. Writes no instance and records no delta, and bumps
     * `model_minor_version` when something is added. A module embedded with the
     * same version and digest is skipped. Throws `dataset_not_found`;
     * `transaction_open` while a transaction is open; `duplicate_name` for another
     * version or digest of an embedded module; `constraint_violation` for a
     * local module or an invalid manifest; and what `createModuleSet` throws for the
     * new set of modules. A refusal changes nothing.
     */
    addModule(locator: string, manifests: readonly ModuleManifest[]): Promise<string[]>;
}
/** What `createEngine` takes. */
export interface EngineOptions {
    /** The persistent formats of the engine, by their `name`; two formats with one name fail with `duplicate_name`. */
    formats?: readonly PersistenceInterface[];
}
/**
 * One instance of the engine: the functions of the API, bound to the formats
 * the engine was created with and to its own observable listeners. Each
 * function behaves as the free function of the same name (see each one), and
 * a locator whose format the engine does not hold fails with
 * `unknown_persistent_format`. Two engines share nothing, and none sees the
 * formats of `registerPersistentFormat`. See `docs/formats.md`.
 */
export interface Engine {
    /** The formats of the engine, in the order given. */
    readonly formats: readonly PersistenceInterface[];
    initDataset(locator: string, name: string, options?: InitDatasetOptions): Promise<TransientValue>;
    queryDataset(locator: string): Promise<TransientValue>;
    bumpMajorVersions(locator: string, bumpModel: boolean, bumpData: boolean): Promise<TransientValue>;
    deleteDataset(locator: string): Promise<TransientValue>;
    dumpDataset(locator: string, format: DumpFormat): Promise<string>;
    restoreDataset(locator: string, dump: string, format: DumpFormat): Promise<RestoreResult>;
    setLocalModule(locator: string, manifest: ModuleManifest): Promise<TransientValue>;
    checkImport(locator: string, importedLocator: string): Promise<CheckImportResult>;
    createImport(locator: string, importedLocator: string): Promise<TransientValue>;
    removeImport(locator: string, importKey: Key): Promise<TransientValue>;
    refreshImport(locator: string, importKey: Key): Promise<RefreshResult>;
    createUpgradeLocator(locator: string): Promise<string>;
    queryUpgradeLocator(upgradeLocator: string): Promise<{
        source_locator: string;
        namespace: string;
        commandResult: CommandResult;
    }>;
    checkUpgrade(locator: string, upgradeLocator: string): Promise<CheckUpgradeResult>;
    upgradeDataset(locator: string, upgradeLocator: string): Promise<CommandResult>;
    runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
    runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
    createScriptSession(locator: string): Promise<ScriptSession>;
    createApiSession(): ApiSession;
    subscribeObservable(locator: string, listener: ObservableListener): () => void;
}
/**
 * Creates an engine with its own formats, given here and fixed for its life.
 * Fails with `duplicate_name` when two formats have one name. See
 * `docs/formats.md`.
 */
export declare function createEngine(options?: EngineOptions): Engine;
/**
 * The free functions: the engine of the global scope, whose formats
 * `registerPersistentFormat` registers. Each is documented on its
 * implementation above (`initDatasetIn` for `initDataset`, and so on).
 */
export declare const initDataset: (locator: string, name: string, options?: InitDatasetOptions) => Promise<TransientValue>, queryDataset: (locator: string) => Promise<TransientValue>, bumpMajorVersions: (locator: string, bumpModel: boolean, bumpData: boolean) => Promise<TransientValue>, deleteDataset: (locator: string) => Promise<TransientValue>, dumpDataset: (locator: string, format: DumpFormat) => Promise<string>, restoreDataset: (locator: string, dump: string, format: DumpFormat) => Promise<RestoreResult>, setLocalModule: (locator: string, manifest: ModuleManifest) => Promise<TransientValue>, checkImport: (locator: string, importedLocator: string) => Promise<CheckImportResult>, createImport: (locator: string, importedLocator: string) => Promise<TransientValue>, removeImport: (locator: string, importKey: Key) => Promise<TransientValue>, refreshImport: (locator: string, importKey: Key) => Promise<RefreshResult>, createUpgradeLocator: (locator: string) => Promise<string>, queryUpgradeLocator: (upgradeLocator: string) => Promise<{
    source_locator: string;
    namespace: string;
    commandResult: CommandResult;
}>, checkUpgrade: (locator: string, upgradeLocator: string) => Promise<CheckUpgradeResult>, upgradeDataset: (locator: string, upgradeLocator: string) => Promise<CommandResult>, runCommand: (locator: string, command: AuthoredCommand) => Promise<CommandResult>, runScript: (locator: string, script: AuthoredScript) => Promise<CommandResult>, createScriptSession: (locator: string) => Promise<ScriptSession>, createApiSession: () => ApiSession, subscribeObservable: (locator: string, listener: ObservableListener) => () => void;
//# sourceMappingURL=api.d.ts.map