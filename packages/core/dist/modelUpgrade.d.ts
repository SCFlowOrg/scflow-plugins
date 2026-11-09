import type { Resolvers } from "./resolvers.js";
import type { Command, CommandResult, NormalizedScalarType, NormalizedSchema, PersistenceInterface, TransientValue } from "./types.js";
/**
 * Shared internals for changing a dataset's model (`schema`/`scalar_type`)
 * through an upgrade locator, per packages/core/docs/spec/meta-model.md#model-upgrade
 * and `docs/model-upgrade.md`.
 *
 * Split out from command.ts/api.ts so command.ts's engine (the single choke
 * point `runCommand`/`runScript`/`createScriptSession` all funnel through,
 * per script.ts) can gate `schema`/`scalar_type` changes behind an upgrade
 * locator in one place, while api.ts's `createUpgradeLocator`/
 * `queryUpgradeLocator`/`checkUpgrade`/`upgradeDataset` reuse the same
 * marker/snapshot/diff plumbing. Nothing here imports from command.ts or
 * api.ts, to keep the dependency direction one-way (command.ts -> here).
 */
export declare function clone<T extends TransientValue>(value: T): T;
/** Whether `name` is a model-level schema, `schema` or `scalar_type`: a command on it goes through an upgrade locator. `dataset` is not one. */
export declare function isModelSchema(name: string): boolean;
/** Stored in an upgrade locator's own dataset to mark it as one and to record what it is for. */
export interface UpgradeMarker {
    /** The locator this upgrade locator was created for. */
    source_locator: string;
    /** The import namespace this upgrade locator was created for: always "", the dataset's own model. */
    namespace: string;
}
export declare function getUpgradeMarker(impl: PersistenceInterface, rest: string): Promise<UpgradeMarker | null>;
export declare function setUpgradeMarker(impl: PersistenceInterface, rest: string, marker: UpgradeMarker): Promise<void>;
export interface UpgradeSnapshot {
    /** The model as it stood the moment `createUpgradeLocator` was called — never mutated afterward. */
    schemas: Record<string, NormalizedSchema>;
    scalar_types: Record<string, NormalizedScalarType>;
}
export declare function getUpgradeSnapshot(impl: PersistenceInterface, rest: string): Promise<UpgradeSnapshot | null>;
export declare function setUpgradeSnapshot(impl: PersistenceInterface, rest: string, snapshot: UpgradeSnapshot): Promise<void>;
/**
 * Generates, on the target schema of each `inverse_name` relation of `schema`,
 * the virtual inverse relation. The target is looked up in `schemas`, then in
 * storage: it must already be registered, so a caller creating several schemas
 * registers all of them before applying the inverse relations of any.
 * Throws `unknown_extends_target` when a target is found in neither, and
 * `inverse_name_conflict` when the target already has a non-generated property
 * of that name.
 */
export declare function applyInverseRelations(impl: PersistenceInterface, rest: string, schemas: Map<string, NormalizedSchema>, schema: NormalizedSchema, acc?: {
    updatedBefore: TransientValue[];
    updatedAfter: TransientValue[];
}): Promise<void>;
/**
 * Runs a `create`/`update`/`delete` command targeting `schema` or
 * `scalar_type` against an upgrade dataset (`rest`) — the counterpart to
 * command.ts's generic `runCommand` for ordinary data schemas. The caller
 * (command.ts's `runCommand`) has already confirmed `rest` is an upgrade
 * locator and that `command.kind !== "query"` before calling this.
 *
 * Unlike a generic instance, `schema`/`scalar_type` go through Schema
 * Processing (`processSchemaDescription`/`processScalarTypeDescription`)
 * rather than the ordinary computePropertyValue/validateInstance pass — the
 * authored form is sugared (arbitrary keys become `constraints`, `properties`
 * entries are themselves sugared) in a way generic command processing never
 * had to handle for other schemas. `update`'s `input` item is treated as a
 * full replacement description (not a property-by-property patch) since a
 * schema's `properties` list is a whole structure, not a set of independent
 * scalar fields — the same behavior the old `updateSchema` had.
 *
 * A `create` of several schemas stores and registers all of them before it
 * generates any inverse relation, so the target of an `inverse_name` relation
 * may be a schema of the same command, placed before or after the declaring
 * one, or the declaring schema itself. A target found neither in the command
 * nor in the model throws `unknown_extends_target`. The `after` of the result
 * lists the schemas with the inverse properties generated on them. An `update`
 * keeps the inverse properties generated on a schema, including those generated
 * by another entry of the same command.
 */
export declare function runSchemaCommand(impl: PersistenceInterface, rest: string, command: Command, resolvers: Resolvers): Promise<CommandResult>;
/** One schema or scalar type whose definition differs between the snapshot of an upgrade locator and its current model. */
export interface ModelDiffEntry {
    name: string;
    kind: "schema" | "scalar_type";
    /** The snapshot (pre-edit) value, or null if this entry was newly added. */
    before: TransientValue | null;
    /** The current (post-edit) value, or null if this entry was removed. */
    after: TransientValue | null;
    /** True for a schema that wasn't itself edited but transitively `extends` one that was — "considered as deleted". */
    cascaded: boolean;
}
/** The differences between an upgrade locator's snapshot and its current model, in three groups. */
export interface ModelDiff {
    /** Added or directly modified entries (`before`/`after` both meaningful, or `before: null` for an addition). */
    changed: ModelDiffEntry[];
    /** Directly deleted entries (`after: null`). */
    deleted: ModelDiffEntry[];
    /** Schemas extending a modified/deleted schema, "considered as deleted" even though their own stored definition didn't change. */
    cascadeDeleted: ModelDiffEntry[];
}
export declare function computeModelDiff(impl: PersistenceInterface, rest: string): Promise<ModelDiff>;
//# sourceMappingURL=modelUpgrade.d.ts.map