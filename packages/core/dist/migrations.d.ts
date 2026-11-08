import type { ModuleManifest } from "./mclCore.js";
import type { Delta } from "./api.js";
import type { PersistenceInterface, TransientValue } from "./types.js";
import type { DatasetModel } from "./datasetModules.js";
/**
 * The migrations of a module upgrade (see `docs/model-upgrade.md`, Upgrading a
 * module, and Model Upgrade in `docs/spec/meta-model.md`): which migrations
 * apply, in which order, and the declared forms the engine applies itself.
 */
/** One migration of a module upgrade, as `upgradeModule` hands it to its `migrate` hook. */
export interface MigrationStep {
    /** The key of the module. */
    readonly module: string;
    /** The version embedded in the dataset before the upgrade. */
    readonly from: string;
    /** The version this migration reaches: its `to`. */
    readonly to: string;
    /** The entry of the manifest, as authored. */
    readonly migration: TransientValue;
}
/** What `ApiSession.upgradeModule` takes besides the manifest. */
export interface UpgradeModuleOptions {
    /**
     * Runs a migration the host has code for, through the session of the
     * upgrade so that its commands join the transaction, and resolves to `true`;
     * resolves to `false` to let the engine apply the declared form of the
     * migration. Without it, the engine applies every declared form.
     */
    migrate?: (step: MigrationStep) => Promise<boolean>;
}
/** What `ApiSession.upgradeModule` returns. */
export interface UpgradeModuleResult {
    /** The key of the module. */
    readonly module: string;
    /** The version embedded before the upgrade. */
    readonly from: string;
    /** The version embedded now: the version of the manifest given. */
    readonly to: string;
    /** The `to` of each migration that ran, in order. */
    readonly migrations: readonly string[];
    /** Whether an instance changed. */
    readonly changed: boolean;
    /** The delta of the transaction, or `null` on a format without transactions or in a joined transaction. */
    readonly delta: Delta | null;
}
/** Compares two semantic versions `major.minor.patch`: negative when `a` is older, positive when newer. */
export declare function compareVersions(a: string, b: string): number;
/**
 * The migrations of `manifest` that carry a dataset from the version `from`:
 * those whose `to` is newer than `from` and not newer than the version of the
 * manifest, in version order. An entry without a `to` is ignored.
 */
export declare function migrationsBetween(manifest: ModuleManifest, from: string): MigrationStep[];
/** The models of a module upgrade: before and after the installed manifest replaces the embedded one. */
export interface UpgradeModels {
    readonly before: DatasetModel;
    readonly after: DatasetModel;
}
/**
 * Applies the declared form of a migration (`rename_property`,
 * `rename_schema`, `delete_property`) to the stored values of the dataset,
 * through `target`, the delta-capturing writer of the transaction of the
 * upgrade, so a rollback undoes it. A declared form rewrites the stored values
 * directly, by name, whatever schema declares them: the names of its operand
 * are short names of the module `namespace`, or qualified names. The roles
 * and key of a schema come from the installed model, or from the embedded one
 * for a schema the installed module no longer declares (the `from` of a
 * `rename_schema`). Resolves to the qualified names of a `rename_schema`, so
 * that the check at the end lets a relation follow its schema.
 *
 * Throws `constraint_violation` for a migration with more than one form or an
 * operand without its names, and `incompatible_upgrade` for a migration with
 * no declared form (a `body`, or none) that no host code ran.
 */
export declare function applyDeclaredMigration(target: PersistenceInterface, rest: string, locator: string, namespace: string, step: MigrationStep, models: UpgradeModels): Promise<{
    from: string;
    to: string;
} | undefined>;
//# sourceMappingURL=migrations.d.ts.map