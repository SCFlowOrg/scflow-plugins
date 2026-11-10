/**
 * The skills of an environment: the catalogue of the skills of its installed
 * modules, the `use_skill` tool an AI host offers, and the check of the action
 * ids a body cites (see `docs/environment.md`, Skills, and Skill in
 * `packages/core/docs/spec/meta-model.md`).
 */
import { modelError } from "@scfloworg/core";
import { actionError } from "@scfloworg/actions";
export function createSkillCatalogue(modules) {
    const entries = () => modules.list().flatMap((installed) => (installed.manifest.skills ?? []).map((skill) => Object.freeze({
        id: skill.id,
        module: installed.key,
        title: skill.title,
        description: skill.description,
        uses: Object.freeze([...skill.uses]),
        exposure: skill.exposure,
    })));
    const get = (id) => entries().find((entry) => entry.id === id);
    return {
        list: entries,
        get,
        async load(id) {
            const entry = get(id);
            const loader = entry && modules.get(entry.module)?.skills.get(id);
            if (!entry || !loader)
                throw modelError("key_not_found", `no installed module offers the skill "${id}"`);
            return { skillId: id, title: entry.title, instructions: await loader() };
        },
    };
}
/** The name of the tool that loads a skill. */
export const SKILL_TOOL = "use_skill";
/**
 * Builds `use_skill` from `catalogue` for an assistant that offers
 * `options.actions`. A skill is offered only when it is `visible` and every
 * action of its `uses` is offered, so a skill never widens what an assistant
 * can do. Returns `null` when no skill is offered: the assistant then needs no
 * tool.
 */
export function createSkillTool(catalogue, options) {
    const offered = typeof options.actions === "function" ? options.actions : ((ids) => (id) => ids.has(id))(new Set(options.actions));
    const skills = catalogue.list().filter((skill) => skill.exposure === "visible" && skill.uses.every((id) => offered(id)));
    if (skills.length === 0)
        return null;
    const ids = new Set(skills.map((skill) => skill.id));
    const description = [
        "Loads the instructions of a skill, a method for a kind of request. Call it with the skillId of a relevant skill before doing the task.",
        "A skill never adds a tool or an action, and never bypasses an approval.",
        "Skills:",
        ...skills.map((skill) => `- ${skill.id}: ${skill.title}. ${skill.description}`),
    ].join("\n");
    return {
        spec: {
            name: SKILL_TOOL,
            title: "Use a skill",
            description,
            inputSchema: {
                type: "object",
                properties: {
                    skillId: { type: "string", enum: [...ids], description: "the id of the skill to load" },
                },
                required: ["skillId"],
                additionalProperties: false,
            },
            annotations: { title: "Use a skill", readOnlyHint: true },
        },
        skills,
        async call(input) {
            const skillId = input?.skillId;
            if (typeof skillId !== "string" || !ids.has(skillId))
                throw actionError("invalid_parameters", `${JSON.stringify(skillId)} is not a skill offered here`);
            return catalogue.load(skillId);
        },
    };
}
const ACTION_ID = /^[A-Za-z_][A-Za-z0-9_]*\/[A-Za-z_][A-Za-z0-9_]*$/;
/** The action ids a Markdown body cites: each code span in backticks that is an action id, once, in order. */
export function citedActionIds(body) {
    const cited = new Set();
    for (const match of body.matchAll(/`([^`\n]+)`/g)) {
        const text = match[1].trim();
        if (ACTION_ID.test(text))
            cited.add(text);
    }
    return [...cited];
}
/**
 * The test of a module's skills: loads the body of each skill of `catalogue`,
 * or of the skills of `ids`, and returns each cited action id that is not in
 * the `uses` of its skill. An empty list means every citation is declared.
 */
export async function checkSkillCitations(catalogue, ids = catalogue.list().map((skill) => skill.id)) {
    const findings = [];
    for (const id of ids) {
        const entry = catalogue.get(id);
        if (!entry)
            throw modelError("key_not_found", `no installed module offers the skill "${id}"`);
        const { instructions } = await catalogue.load(id);
        for (const action of citedActionIds(instructions))
            if (!entry.uses.includes(action))
                findings.push({ skill: id, action });
    }
    return findings;
}
//# sourceMappingURL=skills.js.map