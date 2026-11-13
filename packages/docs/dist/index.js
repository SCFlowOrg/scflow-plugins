/**
 * `@scfloworg/docs`: the neutral documentation package. Topics with front
 * matter, the source contract, the catalogue merged from sources, the manifest
 * and the contract of the read tool (see `docs/docs.md`). It knows no module,
 * plugin or user interface.
 */
export { AUDIENCES, DEFAULT_LOCALE, TOPIC_KINDS, isTopicId, topicLinks, validateTopic } from "./topic.js";
export { parseFrontMatterBlock, parseTopic, splitFrontMatter } from "./frontMatter.js";
export { createCatalogue } from "./catalogue.js";
export { createMemorySource } from "./sources.js";
export { DOCS_MANIFEST_FILE, buildManifest, parseManifest, serializeManifest } from "./manifest.js";
export { DOCS_TOOL, createDocsTool } from "./tool.js";
export { DocsError, DocsErrorCode, docsError } from "./errors.js";
//# sourceMappingURL=index.js.map