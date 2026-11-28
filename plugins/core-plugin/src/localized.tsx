/**
 * `core-plugin:localized_string` and `core-plugin:localized_markdown` value types.
 *
 * When the active document states its languages, display and editor follow
 * them (`displayLanguages`): the interface language when the list holds it,
 * else the source language (the first one), marked by its code when it is not
 * the interface language. The unfolded editor gives a field to each document
 * language, source first; a text in another language is listed apart, as an
 * "other language", with an action to remove it or to add its language to the
 * document; a new language can be added to the document from there. The
 * `fallback` of the configuration applies only to a document without a list,
 * which keeps the interface language then `fallback` (default `en`).
 */
import { useState, useSyncExternalStore } from "react";
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import { validateLanguages } from "@scfloworg/core";
import { parseLanguageList } from "./languages";
import { asLocalized, displayLanguages, editorLanguages, otherLanguages, resolveIn, setLocalized, type LocalizedMap } from "./localizedValue";

/** What the editors need from the document runtime. */
interface LanguageSource {
  languagesOf(docId: string): readonly string[];
  setLanguages(docId: string, languages: readonly string[]): Promise<void>;
  isReadOnly(docId: string): boolean;
  onChange(docId: string | null, listener: (docId: string) => void): () => void;
}

const NONE: readonly string[] = [];

export interface LocalizedConfig {
  /** Language used when the current one has no text and the document states no languages (default `en`). */
  fallback?: string;
}

const fieldStyle = { width: "100%", background: "transparent", color: "inherit", font: "inherit", border: "none" } as const;
const tagStyle = { opacity: 0.6, fontSize: "0.75em", marginLeft: 4, textTransform: "uppercase" } as const;
const buttonStyle = { ...fieldStyle, width: "auto", cursor: "pointer", opacity: 0.6 } as const;

export function registerLocalizedTypes(ctx: PluginContext, runtime: LanguageSource, activeDocId: () => string | null): void {
  const subscribe = (listener: () => void) => runtime.onChange(null, () => listener());
  const snapshot = () => {
    const docId = activeDocId();
    return docId ? runtime.languagesOf(docId) : NONE;
  };
  /** Languages of the active document (cached array, stable between changes). */
  const useDocumentLanguages = (): readonly string[] => useSyncExternalStore(subscribe, snapshot, () => NONE);

  /** Translation function; subscribing through useT re-renders on language change. */
  const useText = (): ((key: string, params?: Record<string, string>) => string) => {
    ctx.hooks.useT();
    return (key, params) => ctx.i18n.t(`localized.${key}`).replace(/\{(\w+)\}/g, (m, name: string) => params?.[name] ?? m);
  };

  /** Adds `languages` at the end of the languages of the active document (one undo step). */
  const addLanguages = async (languages: readonly string[]): Promise<void> => {
    const docId = activeDocId();
    if (!docId) return;
    const current = runtime.languagesOf(docId);
    await runtime.setLanguages(docId, validateLanguages([...current, ...languages.filter((l) => !current.includes(l))]));
  };

  const make = (id: "localized_string" | "localized_markdown", multiline: boolean) => {
    const Display = ({ value, config }: ValueDisplayProps<LocalizedMap, LocalizedConfig>) => {
      useText();
      const r = resolveIn(value, displayLanguages(ctx.i18n.locale, useDocumentLanguages(), config?.fallback));
      return (
        <span style={multiline ? { whiteSpace: "pre-wrap" } : undefined}>
          {r.text}
          {r.isFallback && r.language ? <span style={tagStyle}>{r.language}</span> : null}
        </span>
      );
    };

    const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }: ValueEditorProps<LocalizedMap, LocalizedConfig>) => {
      const t = useText();
      const documentLanguages = useDocumentLanguages();
      const [all, setAll] = useState(false);
      const [adding, setAdding] = useState("");
      const [error, setError] = useState<string | null>(null);
      const map = asLocalized(value);
      const order = displayLanguages(ctx.i18n.locale, documentLanguages, config?.fallback);
      const language = order[0];
      const languages = editorLanguages(language, documentLanguages, map, config?.fallback);
      const others = otherLanguages(documentLanguages, map);
      const placeholder = resolveIn(map, order);
      const source = documentLanguages[0];
      const docId = activeDocId();
      const canAdd = documentLanguages.length > 0 && !disabled && docId !== null && !runtime.isReadOnly(docId);

      const commit = (next: LocalizedMap) => {
        onChange(next);
        onCommit?.(next);
      };
      const add = (languages: readonly string[]) =>
        void addLanguages(languages).then(
          () => {
            setAdding("");
            setError(null);
          },
          (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
        );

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
      const tag = (lang: string) => (
        <span style={{ ...tagStyle, marginLeft: 0, minWidth: 22, fontWeight: lang === source ? 700 : undefined }} title={lang === source ? t("source") : undefined}>
          {lang}
        </span>
      );
      const row = { display: "flex", alignItems: multiline ? "flex-start" : "center", gap: 4 } as const;

      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}>
          {(all ? languages : [language]).map((lang, i) => (
            <div key={lang} style={row}>
              {tag(lang)}
              {field(lang, Boolean(autoFocus) && i === 0)}
              {i === 0 ? (
                <button type="button" onClick={() => setAll(!all)} title={t("languages")} style={buttonStyle}>
                  {all ? "−" : "+"}
                </button>
              ) : null}
            </div>
          ))}
          {all && others.length > 0 ? (
            <>
              <span style={{ ...tagStyle, marginLeft: 0, textTransform: undefined }}>{t("others")}</span>
              {others.map((lang) => (
                <div key={lang} style={row}>
                  {tag(lang)}
                  <span style={{ flex: 1, opacity: 0.6, whiteSpace: multiline ? "pre-wrap" : undefined }}>{map[lang]}</span>
                  {canAdd ? (
                    <button type="button" onClick={() => add([lang])} title={t("addOther", { language: lang })} style={buttonStyle}>
                      +
                    </button>
                  ) : null}
                  {!disabled ? (
                    <button type="button" onClick={() => commit(setLocalized(map, lang, ""))} title={t("remove", { language: lang })} style={buttonStyle}>
                      ×
                    </button>
                  ) : null}
                </div>
              ))}
            </>
          ) : null}
          {all && canAdd ? (
            <div style={row}>
              <input
                aria-label={t("add")}
                placeholder={t("add")}
                value={adding}
                style={{ ...fieldStyle, opacity: 0.8 }}
                onChange={(e) => {
                  setAdding(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  const next = parseLanguageList(adding);
                  if (next.length > 0) add(next);
                }}
              />
            </div>
          ) : null}
          {error ? <span style={{ ...tagStyle, marginLeft: 0, textTransform: undefined, color: "var(--destructive, #c00)", opacity: 1 }}>{error}</span> : null}
        </div>
      );
    };

    ctx.registerValueType<LocalizedMap, LocalizedConfig>({
      id,
      name: multiline ? "Localized markdown" : "Localized text",
      defaultValue: {},
      format: (value, c) => resolveIn(value, displayLanguages(c.locale, snapshot(), c.config?.fallback)).text,
      parse: (raw) => setLocalized({}, displayLanguages(ctx.i18n.locale, snapshot())[0], raw),
      Display,
      Editor,
    });
  };

  make("localized_string", false);
  make("localized_markdown", true);
}
