/**
 * `core-plugin:localized_string` and `core-plugin:localized_markdown` value types.
 * Show the text in the shell's current language (with fallback, marked by the
 * language code); the editor edits the current language and keeps the others,
 * and can unfold every language. When the active document states its
 * languages, the source language (the first one) is the fallback and the
 * unfolded editor lists the document languages in their declared order.
 */
import { useState, useSyncExternalStore } from "react";
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import { asLocalized, editorLanguages, fallbackLanguage, resolveLocalized, setLocalized, type LocalizedMap } from "./localizedValue";

/** What the editors need from the document runtime. */
interface LanguageSource {
  languagesOf(docId: string): readonly string[];
  onChange(docId: string | null, listener: (docId: string) => void): () => void;
}

const NONE: readonly string[] = [];

export interface LocalizedConfig {
  /** Language used when the current one has no text (default `en`). */
  fallback?: string;
}

const fieldStyle = { width: "100%", background: "transparent", color: "inherit", font: "inherit", border: "none" } as const;
const tagStyle = { opacity: 0.6, fontSize: "0.75em", marginLeft: 4, textTransform: "uppercase" } as const;

export function registerLocalizedTypes(ctx: PluginContext, runtime: LanguageSource, activeDocId: () => string | null): void {
  const subscribe = (listener: () => void) => runtime.onChange(null, () => listener());
  const snapshot = () => {
    const docId = activeDocId();
    return docId ? runtime.languagesOf(docId) : NONE;
  };
  /** Languages of the active document (cached array, stable between changes). */
  const useDocumentLanguages = (): readonly string[] => useSyncExternalStore(subscribe, snapshot, () => NONE);

  /** Current language; subscribing through useT re-renders on language change. */
  const useLanguage = (): string => {
    ctx.hooks.useT();
    return ctx.i18n.locale;
  };

  const make = (id: "localized_string" | "localized_markdown", multiline: boolean) => {
    const Display = ({ value, config }: ValueDisplayProps<LocalizedMap, LocalizedConfig>) => {
      const language = useLanguage();
      const fallback = fallbackLanguage(useDocumentLanguages(), config?.fallback);
      const r = resolveLocalized(value, language, fallback);
      return (
        <span style={multiline ? { whiteSpace: "pre-wrap" } : undefined}>
          {r.text}
          {r.isFallback && r.language ? <span style={tagStyle}>{r.language}</span> : null}
        </span>
      );
    };

    const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }: ValueEditorProps<LocalizedMap, LocalizedConfig>) => {
      const language = useLanguage();
      const documentLanguages = useDocumentLanguages();
      const [all, setAll] = useState(false);
      const map = asLocalized(value);
      const fallback = fallbackLanguage(documentLanguages, config?.fallback);
      const languages = editorLanguages(language, documentLanguages, map, config?.fallback);
      const placeholder = resolveLocalized(map, language, fallback);
      const source = documentLanguages[0];

      const field = (lang: string, focus: boolean) => {
        const props = {
          "aria-label": `${label ?? ""} (${lang})`,
          value: map[lang] ?? "",
          disabled,
          autoFocus: focus,
          placeholder: lang === language && placeholder.isFallback ? placeholder.text : undefined,
          style: fieldStyle,
          onChange: (e: { target: { value: string } }) => onChange(setLocalized(map, lang, e.target.value)),
          onBlur: (e: { target: { value: string } }) => onCommit?.(setLocalized(map, lang, e.target.value)),
        };
        return multiline ? <textarea rows={3} {...props} /> : <input {...props} onKeyDown={(e) => e.key === "Enter" && onCommit?.(setLocalized(map, lang, (e.target as HTMLInputElement).value))} />;
      };

      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}>
          {(all ? languages : [language]).map((lang, i) => (
            <div key={lang} style={{ display: "flex", alignItems: multiline ? "flex-start" : "center", gap: 4 }}>
              <span style={{ ...tagStyle, marginLeft: 0, minWidth: 22, fontWeight: lang === source ? 700 : undefined }} title={lang === source ? "Source language" : undefined}>
                {lang}
              </span>
              {field(lang, Boolean(autoFocus) && i === 0)}
              {i === 0 ? (
                <button type="button" onClick={() => setAll(!all)} title="Languages" style={{ ...fieldStyle, width: "auto", cursor: "pointer", opacity: 0.6 }}>
                  {all ? "−" : "+"}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      );
    };

    ctx.registerValueType<LocalizedMap, LocalizedConfig>({
      id,
      name: multiline ? "Localized markdown" : "Localized text",
      defaultValue: {},
      format: (value, c) => resolveLocalized(value, c.locale, fallbackLanguage(snapshot(), c.config?.fallback)).text,
      parse: (raw) => setLocalized({}, ctx.i18n.locale, raw),
      Display,
      Editor,
    });
  };

  make("localized_string", false);
  make("localized_markdown", true);
}
