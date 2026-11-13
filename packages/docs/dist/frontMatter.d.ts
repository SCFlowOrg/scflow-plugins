import { type Topic } from "./topic.js";
/** A topic file read: its metadata and its Markdown body. */
export interface ParsedTopic {
    readonly topic: Topic;
    readonly body: string;
}
/**
 * Reads the YAML subset a topic uses: `key: value` lines with strings,
 * booleans, flow lists `[a, b]` and block lists of `- item` lines, and `#`
 * comments. Anything else is refused, so a topic never depends on a full YAML
 * reader.
 */
export declare function parseFrontMatterBlock(block: string, where?: string): Record<string, unknown>;
/** Splits a file into its front matter block and its body; fails when there is no front matter. */
export declare function splitFrontMatter(source: string, where?: string): {
    block: string;
    body: string;
};
/** Parses and validates a topic file: front matter and body. Fails with `invalid_topic`. */
export declare function parseTopic(source: string, where?: string): ParsedTopic;
//# sourceMappingURL=frontMatter.d.ts.map