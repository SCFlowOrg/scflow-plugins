import type { DocsSource } from "./catalogue.js";
/**
 * A source over topic files held in memory: each string is a Markdown file
 * with front matter. For a fixture catalogue, a test, or a host that has read
 * its files already. Fails with `invalid_topic` for a file that does not parse.
 */
export declare function createMemorySource(id: string, files: readonly string[]): DocsSource;
//# sourceMappingURL=sources.d.ts.map