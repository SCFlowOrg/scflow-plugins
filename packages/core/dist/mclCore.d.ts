import type { NormalizedScalarType, NormalizedSchema, TransientValue } from "./types.js";
/**
 * `mcl:core`, the module of the central concepts of MCL, per
 * packages/core/docs/spec/meta-model.md#the-core-module: the meta-model and the
 * standard scalar types, in the same manifest format as any module.
 *
 * The engine embeds it already normalized, as `schema` describes itself: it is
 * not read through `readModuleManifest`, because the meta-model names types
 * that are built into the engine and have no schema of their own
 * (`constraint_value`, `type_name`, `action_body`, `migration`), and nothing
 * resolves them. Its names are short everywhere.
 *
 * Until datasets use modules, the engine still resolves a dataset's names
 * through `META_SCHEMAS` and `BUILTIN_SCALAR_TYPES` (builtins.ts); this
 * manifest serves the module set (modules.ts).
 */
/** The key of the core module. */
export declare const MCL_CORE_KEY = "mcl:core";
/** The namespace of the core module, reserved: no other module can declare it. */
export declare const MCL_NAMESPACE = "mcl";
/** The version of the core module: the version of the specification. */
export declare const MCL_CORE_VERSION = "1.0.0";
/** The shape of a module manifest, `module.yaml`, once validated against the `module` schema. */
export interface ModuleManifest {
    /** The key of the module, `publisher:module`. */
    name: string;
    /** The prefix of the names of this module outside it. */
    namespace: string;
    /** The semantic version of the module. */
    version: string;
    /** The range of versions of `mcl:core` this module works with. */
    mcl: string;
    title: string;
    dependencies: ModuleDependency[];
    /** The schemas of the module, as authored: each is processed when the module joins a module set. */
    schemas: Array<Record<string, TransientValue>>;
    /** The scalar types of the module, as authored. */
    scalar_types: Array<Record<string, TransientValue>>;
    /** The actions the module declares, their `id`, `kind` and `exposure` checked, the rest as authored. */
    actions: Array<Record<string, TransientValue>>;
    /**
     * The skills the module declares, checked as instances of `skill`; absent
     * when it declares none, so the digest of a module without skills does not
     * depend on this section.
     */
    skills?: ModuleSkill[];
    /**
     * The documentation topics the module declares, checked as instances of
     * `topic`; absent when it declares none, so the digest of a module without
     * topics does not depend on them.
     */
    docs?: ModuleTopic[];
    /** The migrations of the module, as authored; `upgradeModule` runs those it needs, by their `to` (see `migrations.ts`). */
    migrations: TransientValue[];
}
/** A skill of a module: a method in Markdown that an AI assistant loads on demand (see Skill in `docs/spec/meta-model.md`). */
export interface ModuleSkill {
    /** The namespace of the module, a slash and a name, such as `scflow/image_to_model`. */
    id: string;
    title: string;
    /** When to use the skill. */
    description: string;
    /** The ids of the actions the skill relies on. */
    uses: string[];
    exposure: "visible" | "hidden";
    /** The path of the body, a Markdown file of the module package. */
    file: string;
}
/** A documentation topic of a module: Markdown for readers (see Topic in `docs/spec/meta-model.md`). */
export interface ModuleTopic {
    /** The namespace of the module, a slash and a name, such as `scflow/undo`. */
    id: string;
    title: string;
    /** One or two sentences, also the search text. */
    summary: string;
    kind: "tutorial" | "how-to" | "reference" | "explanation";
    audience: "user" | "plugin-dev" | "model-dev";
    /** The language of the body, `en` by default. */
    locale: string;
    /** The help keys that open the topic from an interface. */
    context: string[];
    /** The ids of the actions the topic describes. */
    uses: string[];
    /** `true` for reference built from declarations. */
    generated: boolean;
    /** The path of the body, a Markdown file of the module package, with no front matter. */
    file: string;
}
/** A module another module depends on, with the versions it accepts. */
export interface ModuleDependency {
    module: string;
    version: string;
}
/** The manifest of `mcl:core`: a module manifest whose schemas and scalar types are already normalized. */
export interface CoreManifest extends Omit<ModuleManifest, "schemas" | "scalar_types"> {
    schemas: NormalizedSchema[];
    scalar_types: NormalizedScalarType[];
}
/**
 * The manifest of `mcl:core`. Unlike any other manifest, its `schemas` and
 * `scalar_types` are already normalized.
 */
export declare const MCL_CORE: CoreManifest;
//# sourceMappingURL=mclCore.d.ts.map