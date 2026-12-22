/**
 * The state provider of the AI traces: the open documents of the business
 * plugins, captured, and put back before a replay.
 */
import type { PluginContext, TraceJson, TraceStateProvider } from "@app/kernel/plugin-api";
import type { DocumentRuntime } from "document-runtime-core";
import { contentOfSections, sectionsOfContent, type DocumentContent } from "../../../packages/document-runtime-core/traceState";

interface OpenDocument {
  id: string;
  typeId: string;
  title: string;
}

interface State {
  active: string | null;
  documents: Record<string, DocumentContent & { type: string; title: string }>;
}

export function documentStateProvider(
  ctx: PluginContext,
  runtime: DocumentRuntime,
  open: () => { documents: readonly OpenDocument[]; activeDocId?: string | null },
): TraceStateProvider {
  let scratch = 0;
  /** The sections of a new document with these modules. */
  const emptySections = async (type: string, modules: string[]) => {
    const id = `__trace__${++scratch}`;
    await runtime.createDocument(id, modules, { type, title: "" });
    try {
      return await runtime.saveDocument(id);
    } finally {
      await runtime.disposeDocument(id);
    }
  };
  return {
    id: "scflow",
    version: 1,
    async capture() {
      const { documents, activeDocId } = open();
      const ours = documents.filter((document) => runtime.isOpen(document.id));
      const entries = await Promise.all(ours.map(async (document) => {
        const content = contentOfSections(await runtime.saveDocument(document.id));
        return [document.id, { type: document.typeId, title: document.title, ...content }] as const;
      }));
      return JSON.parse(JSON.stringify({
        active: ours.some((document) => document.id === activeDocId) ? activeDocId : null,
        documents: Object.fromEntries(entries),
      })) as TraceJson;
    },
    // Replaces the captured documents, reopening the closed ones; others stay. The file of a replaced
    // document is left untouched: the new one has no path.
    async restore(state) {
      const { active, documents } = state as unknown as State;
      const ids = Object.keys(documents).sort((a, b) => Number(a === active) - Number(b === active));
      for (const id of ids) {
        const { type, title, ...content } = documents[id]!;
        const data = sectionsOfContent(await emptySections(type, content.modules), content);
        if (open().documents.some((document) => document.id === id)) ctx.emit("documents/document.close", { docId: id, force: true }, { origin: "ui" });
        ctx.emit("documents/document.new", { typeId: type, id, title, data }, { origin: "ui" });
      }
    },
  };
}
