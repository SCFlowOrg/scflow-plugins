import { MCL_CORE } from "./mclCore.js";
import type { ModuleManifest } from "./mclCore.js";
import type { TypeResolutionContext } from "./schemaProcessing.js";
import type { NormalizedScalarType, NormalizedSchema, TransientValue } from "./types.js";
/**
 * Whether `file` is a path a skill may name: relative, inside the package of
 * its module, with `/` between its parts and the extension `.md`. A URL, an
 * absolute path, a drive, a part `.` or `..` and a `\` are refused (see Skill
 * in `docs/spec/meta-model.md`).
 */
export declare function isSkillFile(file: string): boolean;
/**
 * Validates a module manifest, already parsed, as an instance of the `module`
 * schema of `mcl:core`, and returns it with its defaults set.
 *
 * - `name` is a `module_key`, `namespace` an `identifier`, `version` a
 *   `semantic_version` and `mcl` a `version_range`: a missing one breaks its
 *   pattern. A key `module` does not declare is refused.
 * - Each dependency is a `module_dependency`; `mcl:core`, the module itself and
 *   a module listed twice are refused.
 * - The name of each schema and scalar type is an `identifier`, never a
 *   qualified name nor a primitive of the engine (`string`, `number`,
 *   `integer`, `boolean`). A name is unique in its module, schemas and scalar
 *   types together, since a property `type` names either: a second one throws
 *   `duplicate_name`.
 * - Each action is an `action`: its `id` is the namespace of the module, a
 *   slash and an identifier, unique in the module (`duplicate_name`), and its
 *   `kind` and `exposure` take their enums. Its `parameters`, `writes` and
 *   `body` are kept as given.
 * - Each skill is a `skill`: its `id` is the namespace of the module, a slash
 *   and an identifier, unique in the module (`duplicate_name`); its `title` and
 *   `description` are given; each name of `uses` is an action id; `exposure`
 *   takes its enum; `file` is a relative `.md` path (`isSkillFile`). Whether the
 *   actions of `uses` exist is checked in a module set (`createModuleSet`), and
 *   whether the file exists where the package is read. A manifest with no skill
 *   has no `skills` entry.
 * - Each topic of `docs` is a `topic`: its `id` is the namespace of the module,
 *   a slash and a name, and an id with its locale is unique in the module
 *   (`duplicate_name`); `title` and `summary` are given; `kind`, `audience` and
 *   `locale` are checked; each name of `uses` is an action id; `file` is a
 *   relative `.md` path. A manifest with no topic has no `docs` entry.
 * - `migrations` are kept as given.
 *
 * The schemas and scalar types themselves are processed when the module joins
 * a module set (`createModuleSet`), where the names they reference resolve.
 * Every other breach throws `constraint_violation`.
 */
export declare function validateModuleManifest(raw: unknown): ModuleManifest;
/**
 * Reads a `module.yaml` (YAML, or JSON) without running any code, and
 * validates it with `validateModuleManifest`. A text that does not parse throws
 * `constraint_violation`.
 */
export declare function readModuleManifest(text: string): ModuleManifest;
/** A module of a module set, with its schemas and scalar types processed. */
export interface LoadedModule {
    /** The key of the module, `publisher:module`. */
    readonly key: string;
    readonly namespace: string;
    readonly manifest: Readonly<ModuleManifest> | typeof MCL_CORE;
    /**
     * The schemas of the module by short name. A reference they hold (a property
     * `type`, `extends`) is in its canonical form: the qualified name, or the
     * short name for `mcl:core`, so it resolves from anywhere in the set.
     */
    readonly schemas: ReadonlyMap<string, NormalizedSchema>;
    /** The scalar types of the module by short name, `extends` in its canonical form. */
    readonly scalarTypes: ReadonlyMap<string, NormalizedScalarType>;
    /** The actions of the module by id. */
    readonly actions: ReadonlyMap<string, Record<string, TransientValue>>;
}
/** A name resolved in a module set. */
export interface ResolvedName<T> {
    /** The module that owns the definition. */
    module: LoadedModule;
    /** The definition: a normalized schema or scalar type. */
    definition: T;
    /**
     * The canonical form of the name, which is its key in a dataset: the
     * qualified name, such as `scflow.actor`, or the short name for `mcl:core`.
     */
    key: string;
}
/**
 * Modules used together, always with `mcl:core`.
 *
 * A name is resolved from where it is written (`from`, the key of a module, or
 * nothing outside a module):
 * - a short name, in a module, names a definition of that module, else of
 *   `mcl:core`; outside a module, of `mcl:core` only. It is never searched for
 *   across modules.
 * - a qualified name, `namespace.name`, names a definition of the module of
 *   that namespace. In a module, it must be that module, a dependency or
 *   `mcl:core`, else `reference_outside_module` is thrown. `mcl.date` names
 *   the `date` of `mcl:core`.
 */
export interface ModuleSet {
    /** Every module of the set, `mcl:core` first. */
    readonly modules: readonly LoadedModule[];
    /** The module of key `key`, if the set holds it. */
    module(key: string): LoadedModule | undefined;
    /** The schema `name` written in module `from`, or outside a module; `undefined` when it does not resolve. */
    resolveSchema(name: string, from?: string): ResolvedName<NormalizedSchema> | undefined;
    /** The scalar type `name` written in module `from`, or outside a module; `undefined` when it does not resolve. */
    resolveScalarType(name: string, from?: string): ResolvedName<NormalizedScalarType> | undefined;
    /** As `resolveSchema`, but a name that does not resolve throws `unknown_schema`, as the `schema` of a command does. */
    requireSchema(name: string, from?: string): ResolvedName<NormalizedSchema>;
    /**
     * The context `resolveType` and schema processing take, with the names
     * resolved as written in module `from`, or outside a module. A canonical name
     * resolves in the context outside a module.
     */
    context(from?: string): TypeResolutionContext;
}
/**
 * Puts `manifests` together with `mcl:core` and processes their schemas and
 * scalar types (see Schema Processing). Each manifest is validated first
 * (`validateModuleManifest`).
 *
 * Throws `namespace_conflict` when two modules declare the same namespace, or a
 * module declares `mcl`; `duplicate_name` when a key is given twice, or names
 * `mcl:core`; `reference_outside_module` when a schema or scalar type refers to
 * a module that is not its own, a dependency or `mcl:core`; and the exceptions
 * of schema processing, among them `unknown_scalar_type` for a property `type`
 * and `unknown_extends_target` for an `extends` that does not resolve. A
 * dependency is not required to be in the set, but its names resolve only when
 * it is; its version is not checked here.
 */
export declare function createModuleSet(manifests: readonly ModuleManifest[]): ModuleSet;
//# sourceMappingURL=modules.d.ts.map