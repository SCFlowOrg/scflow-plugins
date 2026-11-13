import { docsError } from "./errors.js";
import { DEFAULT_LOCALE, topicLinks } from "./topic.js";
const key = (id, locale) => `${id}\u0000${locale}`;
function audienceTest(filter) {
    const wanted = filter?.audience === undefined ? undefined : new Set([filter.audience].flat());
    return (topic) => wanted === undefined || wanted.has(topic.audience);
}
function tokens(text) {
    return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
/**
 * Merges the topics of `sources`. A topic id with the same locale from two
 * sources is a duplicate: the first source keeps it, and `check` reports it.
 * Lists every source once here; call `refresh` to list them again.
 */
export async function createCatalogue(sources, options = {}) {
    const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
    let entries = new Map();
    let duplicates = [];
    const bodies = new Map();
    async function load() {
        const next = new Map();
        const found = [];
        for (const source of sources) {
            for (const topic of await source.list()) {
                const at = key(topic.id, topic.locale);
                const held = next.get(at);
                if (held) {
                    found.push({
                        code: "duplicate_id",
                        id: topic.id,
                        locale: topic.locale,
                        sources: [held.source.id, source.id],
                        message: `topic "${topic.id}" (${topic.locale}) is given by "${held.source.id}" and by "${source.id}"`,
                    });
                }
                else
                    next.set(at, { topic, source });
            }
        }
        entries = next;
        duplicates = found;
        bodies.clear();
    }
    await load();
    const ids = () => [...new Set([...entries.values()].map((entry) => entry.topic.id))].sort();
    function entryOf(id, locale) {
        for (const wanted of [locale ?? defaultLocale, defaultLocale]) {
            const entry = entries.get(key(id, wanted));
            if (entry)
                return entry;
        }
        return [...entries.values()].filter((entry) => entry.topic.id === id).sort((a, b) => a.topic.locale.localeCompare(b.topic.locale))[0];
    }
    function body(entry) {
        const at = key(entry.topic.id, entry.topic.locale);
        let held = bodies.get(at);
        if (!held) {
            held = entry.source.read(entry.topic.id, entry.topic.locale);
            bodies.set(at, held);
            held.catch(() => bodies.delete(at));
        }
        return held;
    }
    function visible(filter) {
        const allowed = audienceTest(filter);
        return ids()
            .map((id) => entryOf(id, filter?.locale))
            .filter((entry) => entry !== undefined && allowed(entry.topic));
    }
    return {
        topics: (filter) => visible(filter).map((entry) => entry.topic),
        get: (id, locale) => entryOf(id, locale)?.topic,
        resolveHelpKey(helpKey, filter) {
            // The help keys belong to the topic, whatever the locale: a translation need not repeat them.
            const keyed = new Set([...entries.values()].filter((entry) => entry.topic.context.includes(helpKey)).map((entry) => entry.topic.id));
            return visible(filter).find((entry) => keyed.has(entry.topic.id))?.topic;
        },
        async read(id, locale) {
            const entry = entryOf(id, locale);
            if (!entry)
                throw docsError("not_found", `no documentation topic "${id}"`);
            return body(entry);
        },
        async search(query, filter) {
            const terms = [...new Set(tokens(query))];
            if (terms.length === 0)
                return [];
            const hits = [];
            for (const entry of visible(filter)) {
                const { topic } = entry;
                const title = tokens(topic.title);
                const summary = tokens(topic.summary);
                let text = "";
                try {
                    text = await body(entry);
                }
                catch {
                    // A body that cannot be read is searched by its metadata; `check` reports it.
                }
                const words = tokens(text);
                let score = 0;
                let matched = 0;
                for (const term of terms) {
                    const count = (list) => list.filter((word) => word === term).length;
                    const part = (title.includes(term) ? 5 : 0) + (summary.includes(term) ? 3 : 0) + Math.min(count(words), 5);
                    if (part > 0)
                        matched += 1;
                    score += part;
                }
                if (matched === 0)
                    continue;
                score += matched === terms.length ? 5 * terms.length : 0;
                hits.push({ topic, score, snippet: snippet(text, terms) || topic.summary });
            }
            hits.sort((a, b) => b.score - a.score || a.topic.id.localeCompare(b.topic.id));
            return hits.slice(0, filter?.limit ?? 10);
        },
        async check(checkOptions = {}) {
            const problems = [...duplicates];
            const known = new Set(ids());
            for (const entry of [...entries.values()].sort((a, b) => key(a.topic.id, a.topic.locale).localeCompare(key(b.topic.id, b.topic.locale)))) {
                let text;
                try {
                    text = await body(entry);
                }
                catch (error) {
                    problems.push({
                        code: "unreadable_topic",
                        id: entry.topic.id,
                        locale: entry.topic.locale,
                        source: entry.source.id,
                        message: `topic "${entry.topic.id}" (${entry.topic.locale}) cannot be read: ${error instanceof Error ? error.message : String(error)}`,
                    });
                    continue;
                }
                for (const link of topicLinks(text))
                    if (!known.has(link))
                        problems.push({
                            code: "unresolved_link",
                            id: entry.topic.id,
                            locale: entry.topic.locale,
                            link,
                            message: `topic "${entry.topic.id}" (${entry.topic.locale}) links to "${link}", which no source gives`,
                        });
            }
            const owners = new Map(); // help key to the ids of the topics that list it, in any locale
            for (const entry of entries.values())
                for (const helpKey of entry.topic.context)
                    owners.set(helpKey, (owners.get(helpKey) ?? new Set()).add(entry.topic.id));
            for (const [helpKey, topics] of [...owners].sort(([a], [b]) => a.localeCompare(b)))
                if (topics.size > 1)
                    problems.push({
                        code: "ambiguous_help_key",
                        key: helpKey,
                        topics: [...topics].sort(),
                        message: `help key "${helpKey}" opens ${topics.size} topics: ${[...topics].sort().join(", ")}`,
                    });
            for (const helpKey of checkOptions.helpKeys ?? [])
                if (!owners.has(helpKey))
                    problems.push({ code: "unresolved_help_key", key: helpKey, message: `help key "${helpKey}" opens no topic` });
            return problems;
        },
        refresh: load,
        all: () => [...entries.values()]
            .map((entry) => entry.topic)
            .sort((a, b) => a.id.localeCompare(b.id) || a.locale.localeCompare(b.locale)),
    };
}
/** About 160 characters of `text` around the first term it holds. */
function snippet(text, terms) {
    const lower = text.toLowerCase();
    const at = terms.map((term) => lower.indexOf(term)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
    if (at === undefined)
        return "";
    const from = Math.max(0, at - 60);
    const piece = text.slice(from, from + 160).replace(/\s+/g, " ").trim();
    return `${from > 0 ? "…" : ""}${piece}${from + 160 < text.length ? "…" : ""}`;
}
//# sourceMappingURL=catalogue.js.map