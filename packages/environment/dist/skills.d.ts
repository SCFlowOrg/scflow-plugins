import type { ModuleCatalogue } from "./catalogue.js";
/** A skill of the catalogue: what enters a prompt, never its body. */
export interface SkillEntry {
    /** The qualified id, the namespace of its module, a slash and a name. */
    readonly id: string;
    /** The key of the module that declares it. */
    readonly module: string;
    readonly title: string;
    /** When to use the skill. */
    readonly description: string;
    /** The ids of the actions the skill relies on. */
    readonly uses: readonly string[];
    readonly exposure: "visible" | "hidden";
}
/** A skill loaded for a model: the result of `use_skill`. */
export interface SkillContent {
    readonly skillId: string;
    readonly title: string;
    /** The Markdown body of the skill. */
    readonly instructions: string;
}
/** `env.skills`: the skills of the installed modules. */
export interface SkillCatalogue {
    /**
     * The skills of the installed modules, in the order of the modules, then of
     * their manifests. A module that comes only embedded in a dataset is not
     * installed, and its skills are never listed.
     */
    list(): readonly SkillEntry[];
    /** The skill of `id`, or `undefined`. */
    get(id: string): SkillEntry | undefined;
    /** Reads the body of the skill `id`. Fails with `key_not_found` for an id the catalogue does not hold. */
    load(id: string): Promise<SkillContent>;
}
export declare function createSkillCatalogue(modules: ModuleCatalogue): SkillCatalogue;
/** The name of the tool that loads a skill. */
export declare const SKILL_TOOL = "use_skill";
/**
 * The definition of `use_skill`, shaped as an `AiToolSpec` of
 * `@scfloworg/ai`, which knows nothing of skills.
 */
export interface SkillToolSpec {
    readonly name: string;
    readonly title: string;
    readonly description: string;
    /** The parameters, a JSON Schema object: `skillId`, one of the offered ids. */
    readonly inputSchema: Readonly<Record<string, unknown>>;
    readonly annotations: {
        readonly title: string;
        readonly readOnlyHint: true;
    };
}
/** `use_skill` for one assistant: its definition, the skills it offers and its call. */
export interface SkillTool {
    readonly spec: SkillToolSpec;
    /** The skills offered, for a host that lists them in its prompt. */
    readonly skills: readonly SkillEntry[];
    /** Loads an offered skill. Fails with `invalid_parameters` for an input that names no offered skill. */
    call(input: unknown): Promise<SkillContent>;
}
/** What `createSkillTool` takes. */
export interface SkillToolOptions {
    /** The actions the assistant offers: their ids, or a test on an id. */
    readonly actions: Iterable<string> | ((id: string) => boolean);
}
/**
 * Builds `use_skill` from `catalogue` for an assistant that offers
 * `options.actions`. A skill is offered only when it is `visible` and every
 * action of its `uses` is offered, so a skill never widens what an assistant
 * can do. Returns `null` when no skill is offered: the assistant then needs no
 * tool.
 */
export declare function createSkillTool(catalogue: SkillCatalogue, options: SkillToolOptions): SkillTool | null;
/** The action ids a Markdown body cites: each code span in backticks that is an action id, once, in order. */
export declare function citedActionIds(body: string): string[];
/** An action id a skill body cites although its `uses` does not name it. */
export interface SkillCitationFinding {
    readonly skill: string;
    readonly action: string;
}
/**
 * The test of a module's skills: loads the body of each skill of `catalogue`,
 * or of the skills of `ids`, and returns each cited action id that is not in
 * the `uses` of its skill. An empty list means every citation is declared.
 */
export declare function checkSkillCitations(catalogue: SkillCatalogue, ids?: readonly string[]): Promise<SkillCitationFinding[]>;
//# sourceMappingURL=skills.d.ts.map