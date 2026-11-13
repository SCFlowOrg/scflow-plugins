/**
 * `createEnvironment`: an engine of its own over the formats it is given, the
 * catalogue, the open datasets, the context of an action and the transaction
 * of one action (see `docs/environment.md`).
 */
import { type AuthoredCommand, type AuthoredScript, type CommandResult, type DeleteImpact, type Delta, type MclAccess, type PersistenceInterface, type TransientValue } from "@scfloworg/core";
import { type Action, type RunEntry } from "@scfloworg/actions";
import { type ModuleCatalogue, type ModuleLoader } from "./catalogue.js";
import type { DocsSource } from "@scfloworg/docs";
import { type SkillCatalogue } from "./skills.js";
/** What `createEnvironment` takes. */
export interface EnvironmentOptions {
    /** The persistent formats of the environment, fixed for its life. */
    formats: readonly PersistenceInterface[];
}
/** An environment: its formats, its catalogue and its datasets. */
export interface Environment {
    /** The formats of the environment, in the order given. */
    readonly formats: readonly PersistenceInterface[];
    /** The catalogue: one active version of each module, with its code. */
    readonly modules: ModuleCatalogue;
    /** The skills of the installed modules, never those of a module that comes only with a dataset. */
    readonly skills: SkillCatalogue;
    /** The documentation topics of the installed modules, a source for `createCatalogue` of `@scfloworg/docs`; never those of a module that comes only with a dataset. */
    readonly docs: DocsSource;
    /** The datasets the environment creates, opens and restores. */
    readonly datasets: DatasetRegistry;
}
/** What `datasets.create` takes. */
export interface CreateDatasetOptions {
    /** The keys of the installed modules the dataset uses; their dependencies are added. */
    modules: readonly string[];
    /** Where the dataset is created; by default the first free `dataset-<n>` of the first format. */
    locator?: string;
    /** The name of the dataset, `dataset` by default. */
    name?: string;
    /** The ordered languages of the texts, the first being the source language; a host passes the language of its user interface. */
    languages?: readonly string[];
}
/** `env.datasets`: the datasets of an environment. */
export interface DatasetRegistry {
    /**
     * Creates an empty dataset that uses the modules of `options` and their
     * dependencies, embedded, and opens it. Fails with `key_not_found` for a
     * module that is not installed, and as `initDataset` does.
     */
    create(options: CreateDatasetOptions): Promise<OpenDataset>;
    /**
     * Opens the dataset at `locator`, or returns it when it is open, whatever
     * `options`. Unless `options.readOnly`, first upgrades each module whose
     * installed version is newer, or the same with another digest, one by one in
     * the order of the dataset's modules (see `docs/environment.md`, Opening a
     * dataset). Fails with `dataset_not_found`, and with the error of an upgrade
     * that is refused: the dataset is not opened then, and the modules upgraded
     * before stay upgraded.
     */
    open(locator: string, options?: OpenOptions): Promise<OpenDataset>;
    /** Restores a dump at `locator`, as `restoreDataset` does, and opens it as `open` does. */
    restore(locator: string, dump: string, format: DumpFormat, options?: OpenOptions): Promise<OpenDataset>;
    /** The open dataset at `locator`, or `undefined`. */
    get(locator: string): OpenDataset | undefined;
    /** The open datasets, in the order they were opened. */
    list(): readonly OpenDataset[];
}
/** What `datasets.open` and `datasets.restore` take. */
export interface OpenOptions {
    /** Opens the dataset read only: nothing is upgraded, and an action that writes is refused. */
    readOnly?: boolean;
}
/** A module upgraded when its dataset was opened. */
export interface ModuleUpgrade {
    readonly module: string;
    /** The version embedded before the upgrade. */
    readonly from: string;
    /** The version embedded now, the installed one. */
    readonly to: string;
    /** The `to` of each migration that ran, in order. */
    readonly migrations: readonly string[];
    /** Whether an instance changed. */
    readonly changed: boolean;
}
/** The format of a dump. */
export type DumpFormat = "json" | "yaml";
/** How the embedded version of a module stands against the installed one (see `docs/environment.md`, Opening a dataset). */
export type ModuleStateName = "current" | "local" | "missing" | "outdated" | "ahead" | "changed";
/** A module an open dataset uses. */
export interface ModuleState {
    readonly module: string;
    /** The version embedded in the dataset. */
    readonly version: string;
    /** The installed version, or `null` when the module is not installed or is local. */
    readonly installed: string | null;
    readonly state: ModuleStateName;
}
/** What `run` returns. */
export interface ActionOutcome {
    /** What the body returned. */
    readonly result: unknown;
    /** Whether the action changed the dataset. */
    readonly changed: boolean;
    /** The delta of the transaction, to undo it, or `null` for a run in no transaction. */
    readonly delta: Delta | null;
    /** The run entry of the call, with its commands and nested calls as steps. */
    readonly entry: RunEntry;
}
/** A dataset the environment has open. */
export interface OpenDataset {
    readonly locator: string;
    /** The modules the dataset uses, each with its state. */
    readonly modules: readonly ModuleState[];
    /** The modules upgraded when the dataset was opened, in order. */
    readonly upgrades: readonly ModuleUpgrade[];
    /**
     * Whether an action that writes is refused: the dataset was opened read
     * only, or a module is neither `current` nor `local`.
     */
    readonly readOnly: boolean;
    /**
     * Runs the action `id` with `params`, in one transaction unless it is a
     * `read` action. Fails with `unknown_action` for an action no module of the
     * dataset declares, with `invalid_parameters` for parameters that break its
     * JSON Schema, with `write_not_declared` for a write beyond its limit, with
     * `read_only_dataset` for an action that writes on a
     * read-only dataset, and with what the body throws, the transaction rolled
     * back.
     */
    run(id: string, params?: unknown): Promise<ActionOutcome>;
    /**
     * Replaces the ordered `languages` of the dataset (see `languages` of
     * `dataset` in `docs/spec/meta-model.md`), in one transaction unless one is
     * open, which it joins: then `changed` is `false` and `delta` `null`, as for
     * `run`. Fails with `constraint_violation` for a bad code or a duplicate,
     * and with `read_only_dataset` on a read-only dataset.
     */
    setLanguages(languages: readonly string[]): Promise<{
        changed: boolean;
        delta: Delta | null;
    }>;
    /**
     * Opens a transaction that the next runs join, so that they are one step. A
     * joined run gives `changed: false` and `delta: null`: `prepare` tells for
     * all of them. Fails with `transaction_open` when one is open, and with
     * `read_only_dataset` on a read-only dataset.
     */
    begin(label?: string): Promise<void>;
    /** The failable phase of the open transaction. Fails with `no_transaction` when none is open. */
    prepare(): Promise<{
        changed: boolean;
        delta: Delta;
    }>;
    /** Finalizes the open transaction. Fails with `no_transaction` when none is open. */
    commit(): Promise<void>;
    /** Discards the open transaction. Fails with `no_transaction` when none is open. */
    rollback(): Promise<void>;
    /**
     * Adds the installed module `key` and its missing dependencies, as Adding a
     * module in Model Upgrade says, and gives the keys added: `[]` when the dataset
     * already uses them. Writes no instance and records no delta. `modules` and
     * `actions` then include them. Fails with `read_only_dataset`, with
     * `transaction_open` during a transaction, with `key_not_found` for a module
     * not installed, and as `addModule` of the engine does.
     */
    addModule(key: string): Promise<string[]>;
    /** Applies the inverse of `delta` in the open transaction, as `revert` of the engine does. */
    revert(delta: Delta): Promise<void>;
    /** The actions of the dataset, declared and generated, that it can run. */
    actions(): readonly Action<ActionContext>[];
    /**
     * What deleting the instances of `schema` matched by `filters` would remove
     * and what refuses it, without writing anything.
     */
    deleteImpact(schema: string, filters?: unknown): Promise<DeleteImpact>;
    /** Runs a command outside any action, for a read. A write is not refused yet (see `docs/environment.md`). */
    query(command: AuthoredCommand): Promise<CommandResult>;
    /** The dataset, as `queryDataset` gives it. */
    info(): Promise<TransientValue>;
    /** The dump of the dataset, with its modules embedded, as `dumpDataset` writes it. */
    dump(format: DumpFormat): Promise<string>;
    /** Forgets the dataset, without deleting it: a later `open` reads it again. */
    close(): Promise<void>;
}
/**
 * The context an action receives: an `MclAccess` limited to the dataset of the
 * action, inside its transaction, and the calls to other actions. It is the
 * only way a body reaches the engine.
 */
export interface ActionContext extends MclAccess {
    /** The locator of the dataset the action runs on. */
    readonly locator: string;
    /** The id of the running action. */
    readonly action: string;
    /** Runs a command on the dataset; another locator fails with `dataset_not_found`. */
    runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
    /** Runs a script on the dataset; another locator fails with `dataset_not_found`. */
    runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
    /**
     * Runs the action `id` of the same module or of a dependency, in the same
     * transaction, its parameters checked, and returns its result. Any other id
     * fails with `unknown_action`.
     */
    call(id: string, params?: unknown): Promise<unknown>;
}
/** The body of an action, as the environment calls it. */
export type ActionBody = (context: ActionContext, params: unknown) => unknown;
/**
 * The context a migration receives: an `MclAccess` limited to the dataset it
 * upgrades, inside the transaction of the upgrade, with the installed schemas
 * of the module (see `docs/environment.md`, Migrations).
 */
export interface MigrationContext extends MclAccess {
    /** The locator of the dataset being upgraded. */
    readonly locator: string;
    /** The key of the module being upgraded. */
    readonly module: string;
    /** The version embedded before the upgrade. */
    readonly from: string;
    /** The version this migration reaches. */
    readonly to: string;
    /** Runs a command on the dataset; another locator fails with `dataset_not_found`. */
    runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
    /** Runs a script on the dataset; another locator fails with `dataset_not_found`. */
    runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
}
/** The body of a migration, as the environment calls it: with no parameters. */
export type MigrationBody = (context: MigrationContext, params: undefined) => unknown;
/** Creates an environment whose `modules.load` is `load`. Each entry of the package gives its own. */
export declare function createEnvironmentWith(options: EnvironmentOptions, load: ModuleLoader): Environment;
//# sourceMappingURL=environment.d.ts.map