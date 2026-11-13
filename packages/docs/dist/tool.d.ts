import type { DocsCatalogue, TopicFilter } from "./catalogue.js";
import type { Topic } from "./topic.js";
/** The name of the tool that reads documentation. */
export declare const DOCS_TOOL = "read_docs";
/**
 * The definition of the read tool, shaped as an `AiToolSpec`-like MCP tool
 * definition. The package defines it and its result; a host hands it to an AI.
 */
export interface DocsToolSpec {
    readonly name: string;
    readonly title: string;
    readonly description: string;
    /** The parameters, a JSON Schema object: `query` to search, or `topicId` to read. */
    readonly inputSchema: Readonly<Record<string, unknown>>;
    readonly annotations: {
        readonly title: string;
        readonly readOnlyHint: true;
    };
}
/** What the tool says of a topic: never its body. */
export interface DocsTopicInfo {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly kind: Topic["kind"];
    readonly audience: Topic["audience"];
}
/** The result of a call with `query`. */
export interface DocsSearchResult {
    readonly results: readonly (DocsTopicInfo & {
        readonly snippet: string;
    })[];
}
/** The result of a call with `topicId`. */
export interface DocsReadResult {
    readonly topic: DocsTopicInfo;
    /** The Markdown body. */
    readonly content: string;
}
export type DocsToolResult = DocsSearchResult | DocsReadResult;
/** The read tool for one reader: its definition and its call. */
export interface DocsTool {
    readonly spec: DocsToolSpec;
    /** Searches (`{query}`) or reads (`{topicId}`); exactly one. Fails with `invalid_parameters` or `not_found`. */
    call(input: unknown): Promise<DocsToolResult>;
}
/** What `createDocsTool` takes: the filter of the reader. The tool never reaches a topic outside it. */
export type DocsToolOptions = TopicFilter & {
    readonly limit?: number;
};
/**
 * Builds the read tool over `catalogue` for a reader that gives its audiences
 * and locale. A topic outside the audiences is neither found nor readable. The
 * description names how many topics are offered, and nothing else about them.
 * Returns `null` when the catalogue offers no topic: the reader then needs no
 * tool.
 */
export declare function createDocsTool(catalogue: DocsCatalogue, options?: DocsToolOptions): DocsTool | null;
//# sourceMappingURL=tool.d.ts.map