import { copyJson } from "./json.js";
import { parametersSchema } from "./parameters.js";
/**
 * The tool name of an action id: the slash replaced by a hyphen, because AI
 * clients accept only letters, digits, `_` and `-` in a tool name. A hyphen
 * never appears in an identifier, so `actionIdOfTool` gives the id back.
 */
export function toolName(id) {
    return id.replace("/", "-");
}
/** The action id of a tool name made by `toolName`, or `undefined` when the name has no hyphen. */
export function actionIdOfTool(name) {
    const at = name.indexOf("-");
    return at < 0 ? undefined : `${name.slice(0, at)}/${name.slice(at + 1)}`;
}
/** What AI providers refuse at the top level of the schema of a tool. */
const TOP_LEVEL_REFUSED = ["anyOf", "oneOf", "allOf"];
/** The properties of an `anyOf` whose branches each require one property, else `undefined`. */
function atLeastOneOf(anyOf) {
    if (!Array.isArray(anyOf) || anyOf.length === 0)
        return undefined;
    const names = [];
    for (const branch of anyOf) {
        const required = branch?.required;
        if (Object.keys(branch ?? {}).length !== 1 || !Array.isArray(required) || required.length !== 1)
            return undefined;
        names.push(String(required[0]));
    }
    return names;
}
/** Whether a parameter schema is a localized text: a string, or a map of language to string, in an `anyOf`. */
function isLocalizedText(node) {
    const branches = node.anyOf;
    if (!Array.isArray(branches))
        return false;
    const isMapOfStrings = (branch) => {
        const values = branch.additionalProperties;
        return branch.type === "object" && typeof values === "object" && values !== null && values.type === "string";
    };
    return (branches.some((branch) => branch?.type === "string") &&
        branches.some((branch) => branch !== null && typeof branch === "object" && isMapOfStrings(branch)));
}
/** The sentence added to a localized parameter: the languages of the project and its source language. */
export function languagesNote(languages) {
    return `Write this text only in the languages of the project: ${languages.join(", ")}. The source language is ${languages[0]}. Give an object keyed by language code.`;
}
/** Appends `languagesNote` to every localized text found in `node`, in place. */
function nameLanguages(node, note) {
    if (Array.isArray(node)) {
        for (const entry of node)
            nameLanguages(entry, note);
        return;
    }
    if (node === null || typeof node !== "object")
        return;
    const object = node;
    if (isLocalizedText(object)) {
        object.description = [object.description, note].filter((part) => typeof part === "string" && part !== "").join(" ");
        return;
    }
    for (const value of Object.values(object))
        nameLanguages(value, note);
}
/**
 * The parameters of an action as `parametersSchema` gives them, with the
 * languages of the project named in the description of each localized text.
 * Gives the schema itself when `languages` is absent or empty.
 */
export function parametersWithLanguages(action, languages) {
    const schema = parametersSchema(action);
    if (!languages || languages.length === 0)
        return schema;
    const copy = copyJson(schema);
    nameLanguages(copy, languagesNote(languages));
    return copy;
}
/** The AI tool of one action, whatever its exposure. */
export function toAiTool(action, options = {}) {
    const { title } = action;
    const inputSchema = copyJson(parametersWithLanguages(action, options.languages));
    const required = atLeastOneOf(inputSchema.anyOf);
    for (const keyword of TOP_LEVEL_REFUSED)
        delete inputSchema[keyword];
    const rule = required ? `Give at least one of: ${required.join(", ")}.` : undefined;
    const description = rule ? [action.description, rule].filter(Boolean).join(" ") : action.description;
    return {
        name: toolName(action.id),
        ...(title === undefined ? {} : { title }),
        ...(description === undefined ? {} : { description }),
        inputSchema: inputSchema,
        annotations: {
            ...(title === undefined ? {} : { title }),
            readOnlyHint: action.kind === "read",
            destructiveHint: action.destructive === true,
        },
    };
}
/**
 * Exports actions to AI tools: the `visible` actions, in
 * order, each by `toAiTool`. An action whose `exposure` is `hidden` is left
 * out, because the author of the model says what an AI should use.
 */
export function toAiTools(actions, options = {}) {
    return [...actions].filter((action) => action.exposure !== "hidden").map((action) => toAiTool(action, options));
}
//# sourceMappingURL=tools.js.map