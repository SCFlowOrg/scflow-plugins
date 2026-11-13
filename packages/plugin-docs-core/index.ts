/**
 * The `docs/` folder of a plugin as a source of `@scfloworg/docs` (ADR-0014).
 * The plugin ships Markdown topics (front matter + body) under
 * `resources/docs/<locale>/<name>.md`, copied next to its bundle by the
 * builder, and names them in a list; the source loads them on first use.
 * No kernel, no React: tested with `bun test`.
 */
import { createMemorySource, type DocsSource, type Topic } from "@scfloworg/docs";

/**
 * Builds the source `id` over `files`, paths relative to the resources of the
 * plugin (`docs/en/graph.md`). `loadText` is `ctx.resources.loadText`. The files
 * are read once, at the first `list` or `read`; a topic that does not parse
 * fails there with `invalid_topic`.
 */
export function createPluginDocsSource(
  id: string,
  files: readonly string[],
  loadText: (path: string) => Promise<string>,
): DocsSource {
  let inner: Promise<DocsSource> | undefined;
  const source = () => (inner ??= Promise.all(files.map(loadText)).then((texts) => createMemorySource(id, texts)));
  return {
    id,
    list: async (): Promise<Topic[]> => (await source()).list(),
    read: async (topicId, locale) => (await source()).read(topicId, locale),
  };
}
