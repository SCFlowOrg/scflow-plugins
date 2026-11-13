/**
 * `@scfloworg/environment`: the catalogue of modules with their code, the
 * formats given at creation, the open datasets, the context of actions and the
 * transaction of one action (see `docs/environment.md`).
 */
import { createEnvironmentWith } from "./environment.js";
/** Creates an environment over `formats`; it shares nothing with another one. Fails with `duplicate_name` for two formats of one name. */
export function createEnvironment(options) {
    return createEnvironmentWith(options, async (path) => {
        // A dynamic import: only a host that loads modules from disk pays for it.
        const { modules } = await import("@scfloworg/module/host");
        return modules.load(path);
    });
}
export { MODULE_DOCS_SOURCE, createModuleDocsSource } from "./docs.js";
export { AUDIENCES as DOCS_AUDIENCES, DOCS_MANIFEST_FILE, DOCS_TOOL, buildManifest as buildDocsManifest, createCatalogue as createDocsCatalogue, createDocsTool, serializeManifest as serializeDocsManifest, } from "@scfloworg/docs";
export { SKILL_TOOL, checkSkillCitations, citedActionIds, createSkillTool } from "./skills.js";
//# sourceMappingURL=index.js.map