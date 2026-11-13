import { docsError } from "./errors.js";
/** The kinds of topic, after the four kinds of documentation. */
export const TOPIC_KINDS = ["tutorial", "how-to", "reference", "explanation"];
/** The audiences of a topic: who reads it. The caller asks for the ones it wants. */
export const AUDIENCES = ["user", "plugin-dev", "model-dev"];
/** The locale a topic is written in when it says nothing, and the fallback of every lookup. */
export const DEFAULT_LOCALE = "en";
const TOPIC_ID = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;
const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/;
/** Whether `id` is a topic id: `namespace/name`, the name possibly with more `/` segments. */
export function isTopicId(id) {
    return typeof id === "string" && TOPIC_ID.test(id);
}
function strings(value, field, where) {
    if (value === undefined || value === null)
        return [];
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || item === ""))
        throw docsError("invalid_topic", `${where}: "${field}" must be a list of non-empty strings`);
    return [...new Set(value)];
}
function text(value, field, where) {
    if (typeof value !== "string" || value.trim() === "")
        throw docsError("invalid_topic", `${where}: "${field}" is required`);
    return value.trim();
}
/**
 * Checks a plain object as a topic and returns it normalized: `locale` defaults
 * to `DEFAULT_LOCALE`, `context` and `uses` to empty, `generated` to `false`.
 * Fails with `invalid_topic`, naming `where` when it is given.
 */
export function validateTopic(value, where = "topic") {
    if (typeof value !== "object" || value === null || Array.isArray(value))
        throw docsError("invalid_topic", `${where}: a topic is a mapping`);
    const raw = value;
    const id = raw.id;
    if (!isTopicId(id))
        throw docsError("invalid_topic", `${where}: "id" must be "namespace/name", got ${JSON.stringify(id)}`);
    const here = `${where} "${id}"`;
    const kind = raw.kind;
    if (!TOPIC_KINDS.includes(kind))
        throw docsError("invalid_topic", `${here}: "kind" must be one of ${TOPIC_KINDS.join(", ")}`);
    const audience = raw.audience;
    if (!AUDIENCES.includes(audience))
        throw docsError("invalid_topic", `${here}: "audience" must be one of ${AUDIENCES.join(", ")}`);
    const locale = raw.locale === undefined ? DEFAULT_LOCALE : raw.locale;
    if (typeof locale !== "string" || !LOCALE.test(locale))
        throw docsError("invalid_topic", `${here}: "locale" must be a language tag such as "en" or "fr-CA"`);
    if (raw.generated !== undefined && typeof raw.generated !== "boolean")
        throw docsError("invalid_topic", `${here}: "generated" must be true or false`);
    return Object.freeze({
        id,
        title: text(raw.title, "title", here),
        summary: text(raw.summary, "summary", here),
        kind: kind,
        audience: audience,
        locale,
        context: Object.freeze(strings(raw.context, "context", here)),
        uses: Object.freeze(strings(raw.uses, "uses", here)),
        generated: raw.generated === true,
    });
}
const LINK = /\[\[([^\]\n]+)\]\]/g;
/**
 * The topic ids a Markdown body links to with `[[id]]` (or `[[id|label]]`):
 * once each, in order, ignoring code spans and fenced code.
 */
export function topicLinks(body) {
    const prose = body.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "").replace(/`[^`\n]*`/g, "");
    const links = new Set();
    for (const match of prose.matchAll(LINK))
        links.add(match[1].split("|")[0].trim());
    return [...links];
}
//# sourceMappingURL=topic.js.map