/**
 * "Document languages…" command: shows and edits the ordered language list of
 * the active document (the first one is the source language). The edit goes
 * through the runtime's `setLanguages`, so it is one undo step.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import { validateLanguages } from "@scfloworg/core";

interface LanguageRuntime {
  languagesOf(docId: string): readonly string[];
  setLanguages(docId: string, languages: readonly string[]): Promise<void>;
  isOpen(docId: string): boolean;
  isReadOnly(docId: string): boolean;
  onChange(docId: string | null, listener: (docId: string) => void): () => void;
}

const EVENT = "core-plugin/document.languages";

/** Parses "fr, en" (commas, spaces or semicolons) into a deduplicated, lower-cased list. */
export function parseLanguageList(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const code = part.trim().toLowerCase();
    if (code) seen.add(code);
  }
  return [...seen];
}

export function registerLanguageCommand(ctx: PluginContext, runtime: LanguageRuntime, activeDocId: () => string | null): void {
  const usable = () => {
    const docId = activeDocId();
    return docId && runtime.isOpen(docId) ? docId : null;
  };

  ctx.registerHandler(EVENT, async () => {
    const docId = usable();
    const dialogs = ctx.getServices().dialogs;
    if (!docId || !dialogs) return;
    if (runtime.isReadOnly(docId)) {
      await dialogs.choose({ title: "Document languages", message: "This document is read only.", choices: [{ id: "ok", label: "OK" }] });
      return;
    }
    let value = runtime.languagesOf(docId).join(", ");
    for (;;) {
      const raw = await dialogs.prompt({
        title: "Document languages",
        message: "Language codes separated by commas, for example: fr, en.\nThe first one is the source language, used when a text has no translation.",
        value,
        confirmLabel: "Apply",
      });
      if (raw === null) return;
      value = raw;
      try {
        const next = validateLanguages(parseLanguageList(raw));
        if (next.length === 0) throw new Error("Give at least one language code.");
        const current = runtime.languagesOf(docId);
        if (next.length === current.length && next.every((l, i) => l === current[i])) return;
        await runtime.setLanguages(docId, next);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const again = await dialogs.choose({ title: "Invalid languages", message, choices: [{ id: "retry", label: "Edit" }, { id: "cancel", label: "Cancel", variant: "outline" }] });
        if (again !== "retry") return;
      }
    }
  });

  const state = {
    subscribe: (listener: () => void) => runtime.onChange(null, () => listener()),
    get: () => ({ enabled: usable() !== null }),
  };
  ctx.registerCommand({ id: "core-plugin.documentLanguages", title: "Document languages…", event: EVENT, state });
  ctx.place({ commandId: "core-plugin.documentLanguages", menu: "file", group: "document", order: 80 });
}
