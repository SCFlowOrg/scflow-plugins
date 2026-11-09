import { BASE_SCALAR_TYPES } from "./builtins.js";
import type { NormalizedProperty, NormalizedScalarType, NormalizedSchema, TransientValue } from "./types.js";
/**
 * Normalizes an authored property: the `[type]` sugar becomes `is_array`, and
 * every key the meta-model does not declare becomes a constraint. `inherited`
 * is the property of the same name on the parent schema: its type, default
 * value, null value and constraints carry over unless restated, and a
 * different `type` throws `property_type_change`.
 */
export declare function processPropertyDescription(raw: TransientValue, inherited?: NormalizedProperty): NormalizedProperty;
/**
 * Normalizes an authored schema. The schema named by `extends` must exist and
 * is flattened in: the result holds the complete property list and the merged
 * constraints, so nothing downstream walks the `extends` chain. An own property
 * named like an inherited one refines it. Throws `unknown_extends_target`,
 * `extends_cycle`, `duplicate_property_name`, `property_type_change`, and
 * `constraint_violation` for a malformed description or a constraint that does
 * not hold.
 */
export declare function processSchemaDescription(raw: TransientValue, ctx: TypeResolutionContext): NormalizedSchema;
/**
 * Normalizes an authored scalar type: its constraints are those of the scalar
 * type it extends, found through `resolveScalarType`, overlaid by its own; a
 * base scalar type contributes none. Throws `unknown_extends_target` for an
 * unknown parent and `extends_cycle` for a cycle.
 */
export declare function processScalarTypeDescription(raw: TransientValue, resolveScalarType: (name: string) => NormalizedScalarType | undefined): NormalizedScalarType;
/** A scalar type resolved to its base scalar type and its merged constraints. */
export interface ResolvedScalar {
    kind: "scalar";
    base: (typeof BASE_SCALAR_TYPES)[number];
    constraints: Record<string, TransientValue>;
}
export type ResolvedType = ResolvedScalar | {
    kind: "map";
    key: ResolvedScalar;
    value: ResolvedScalar;
} | {
    kind: "relation";
    schema: NormalizedSchema;
};
export interface TypeResolutionContext {
    resolveSchema(name: string): NormalizedSchema | undefined;
    resolveScalarType(name: string): NormalizedScalarType | undefined;
    /**
     * Whether `resolveType` falls back on `BUILTIN_SCALAR_TYPES` for a name the
     * context does not resolve. `true` when absent. A module set (modules.ts)
     * sets it to `false`: it resolves the standard types of `mcl:core` itself, and
     * a definition of a module that shadows one of them must win.
     */
    builtinScalarTypes?: boolean;
}
/**
 * Resolves a property `type` to a map of two scalar types when it is a map type
 * (`{K: V}`, `localized_string`, `localized_markdown`, see `mapTypes.ts`), else to a
 * base scalar type with its merged
 * constraints, or to a relation target. A scalar type declared by the dataset
 * or by its format's built-in overlay (`ctx.resolveScalarType`) takes
 * precedence over the placeholder of `BUILTIN_SCALAR_TYPES`, which serves only
 * when none is declared: the pattern of the format's `identifier` governs, not
 * the placeholder's empty pattern. A context that sets `builtinScalarTypes` to
 * `false` gets no placeholder at all. A name that is neither a scalar type nor
 * a schema throws `unknown_scalar_type`.
 */
export declare function resolveType(typeName: string, ctx: TypeResolutionContext): ResolvedType;
export declare function scalarDefaultValue(resolved: Extract<ResolvedType, {
    kind: "scalar";
}>): TransientValue;
export declare function scalarNullValue(resolved: Extract<ResolvedType, {
    kind: "scalar";
}>): TransientValue;
/**
 * The schema's `propertyRoles` — `Record<role, propertyName>` — handed to
 * `PersistenceInterface`'s `getInstance`/`listInstances`/`putInstance` per
 * the doc comment of `getInstance`. Assumes `schema` already
 * passed `validatePropertyRoles` (true for anything that went through
 * `processSchemaDescription`), so no re-validation here — just extraction.
 * Deliberately not memoized: `schema.properties` is already resolved,
 * in-memory data by the time anything calls this (Schema Processing has
 * already flattened `extends`), so this is a handful of property-array scans,
 * not an I/O cost worth caching against.
 */
export declare function derivePropertyRoles(schema: NormalizedSchema): Record<string, string>;
/**
 * Shared empty-roles constant for every call site that operates on
 * `scalar_type`/`import` themselves (or the internal upgrade-locator
 * schemas) — none of those carries a role, per both docs' "Property
 * roles" sections. Frozen so nothing downstream can mutate a shared instance.
 */
export declare const NO_ROLES: Record<string, string>;
/**
 * The `schema` meta-schema's own roles — its `content` property carries
 * `is_content` (packages/core/docs/spec/meta-model.md#schema), so a `schema` instance
 * reaches storage with a content role the same way any other instance does,
 * and every call site reading or writing one passes this rather than
 * `NO_ROLES`. Derived once from `META_SCHEMAS`, which is fixed at build time.
 */
export declare const SCHEMA_ROLES: Record<string, string>;
/** The values of the `on_delete` relation constraint. */
export declare const ON_DELETE_VALUES: readonly ["restrict", "cascade", "set_null", "confirm"];
/** What the deletion of the target of a relation does to the declaring instance. */
export type OnDelete = (typeof ON_DELETE_VALUES)[number];
//# sourceMappingURL=schemaProcessing.d.ts.map