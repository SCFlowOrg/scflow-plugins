/** The user topics of the plugin: Markdown files of `resources/docs/`, loaded on first use. */
import type { PluginContext } from "@app/kernel/plugin-api";
import { createPluginDocsSource } from "plugin-docs-core";

export const DOC_FILES = ["docs/en/graph.md", "docs/fr/graph.md", "docs/en/graph-pages.md", "docs/fr/graph-pages.md"] as const;

/** Adds the topics to the documentation catalogue; returns the removal. */
export function registerDocs(ctx: PluginContext): () => void {
  return ctx.docs.registerSource(createPluginDocsSource("scflow-plugin", DOC_FILES, (path) => ctx.resources.loadText(path)));
}
