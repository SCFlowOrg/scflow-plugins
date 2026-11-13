import { docsError } from "./errors.js";
import { parseTopic } from "./frontMatter.js";
/**
 * A source over topic files held in memory: each string is a Markdown file
 * with front matter. For a fixture catalogue, a test, or a host that has read
 * its files already. Fails with `invalid_topic` for a file that does not parse.
 */
export function createMemorySource(id, files) {
    const parsed = files.map((file, index) => parseTopic(file, `${id} file ${index + 1}`));
    const at = (topicId, locale) => parsed.find(({ topic }) => topic.id === topicId && topic.locale === locale);
    return {
        id,
        async list() {
            return parsed.map(({ topic }) => topic);
        },
        async read(topicId, locale = "en") {
            const found = at(topicId, locale);
            if (!found)
                throw docsError("not_found", `source "${id}" has no topic "${topicId}" in "${locale}"`);
            return found.body;
        },
    };
}
//# sourceMappingURL=sources.js.map