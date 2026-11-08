/** The flow domains, in the declaration order of the `flow_domain` scalar type. */
export const FLOW_DOMAINS = ["physical", "information", "financial", "service"];
/** A text that holds something else than white space. */
const TEXT = { type: "string", pattern: "\\S" };
/** A string, or a non-empty map of language to string. */
const LOCALIZED = [TEXT, { type: "object", minProperties: 1, additionalProperties: TEXT }];
/**
 * JSON Schema of a text parameter: a string, or a map of language to string.
 *
 * `ParamProperty` requires a single `type`, which cannot express the union, so
 * the union is declared with `anyOf` and cast.
 */
export function localizedTextParam(description) {
    return { anyOf: LOCALIZED, description };
}
/** JSON Schema of a text parameter that also accepts `null`, to remove the text. */
export function nullableLocalizedTextParam(description) {
    return { anyOf: [...LOCALIZED, { type: "null" }], description };
}
/**
 * JSON Schema of a parameter that holds the id or the display name of an
 * instance of `schema`, a short name of the module. The body receives its key.
 */
export function refParam(schema, description) {
    return { type: "string", ref: schema, description };
}
/** JSON Schema of a reference parameter that also accepts `null`, to clear the relation. */
export function nullableRefParam(schema, description) {
    return { type: ["string", "null"], ref: schema, description };
}
/** JSON Schema of a parameter that holds a list of tags. */
export function tagsParam(description) {
    return { type: "array", items: { type: "string", minLength: 1 }, description };
}
/** JSON Schema of the `cascade` parameter of a delete action. */
export function cascadeParam(description) {
    return { type: "boolean", default: false, description };
}
/** The values of a list without duplicates, or `undefined` when the parameter is absent. */
export function unique(values) {
    return values === undefined ? undefined : [...new Set(values)];
}
//# sourceMappingURL=params.js.map