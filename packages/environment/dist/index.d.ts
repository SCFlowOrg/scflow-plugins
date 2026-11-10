/**
 * `@scfloworg/environment`: the catalogue of modules with their code, the
 * formats given at creation, the open datasets, the context of actions and the
 * transaction of one action (see `docs/environment.md`).
 */
import { type Environment, type EnvironmentOptions } from "./environment.js";
/** Creates an environment over `formats`; it shares nothing with another one. Fails with `duplicate_name` for two formats of one name. */
export declare function createEnvironment(options: EnvironmentOptions): Environment;
export type { ActionBody, ActionContext, ActionOutcome, CreateDatasetOptions, DatasetRegistry, DumpFormat, Environment, EnvironmentOptions, MigrationBody, MigrationContext, ModuleState, ModuleStateName, ModuleUpgrade, OpenDataset, OpenOptions, } from "./environment.js";
export type { InstalledModule, ModuleCatalogue } from "./catalogue.js";
export { SKILL_TOOL, checkSkillCitations, citedActionIds, createSkillTool } from "./skills.js";
export type { SkillCatalogue, SkillCitationFinding, SkillContent, SkillEntry, SkillTool, SkillToolOptions, SkillToolSpec, } from "./skills.js";
export type { Action, RunEntry } from "@scfloworg/actions";
//# sourceMappingURL=index.d.ts.map