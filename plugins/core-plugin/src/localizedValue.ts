/**
 * Pure helpers for core's map types `localized_string` / `localized_markdown`
 * (values are `{ [language]: text }`, see packages/core/docs/multilingual.md).
 * The engine has no current language: the reader picks it and its fallback.
 */
export type LocalizedMap = Record<string, string>;

export interface Resolved {
  text: string;
  /** Language actually shown, or null when the map is empty. */
  language: string | null;
  /** True when the shown text is not in the requested language. */
  isFallback: boolean;
}

export function asLocalized(value: unknown): LocalizedMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: LocalizedMap = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
  return out;
}

/** Text in `language`, else `fallback`, else the first non-empty entry. */
export function resolveLocalized(value: unknown, language: string, fallback = "en"): Resolved {
  const map = asLocalized(value);
  if (map[language]) return { text: map[language], language, isFallback: false };
  if (map[fallback]) return { text: map[fallback], language: fallback, isFallback: fallback !== language };
  const first = Object.entries(map).find(([, v]) => v !== "");
  return first ? { text: first[1], language: first[0], isFallback: true } : { text: "", language: null, isFallback: false };
}

/** New map with `language` set to `text` (removed when empty); other languages kept. */
export function setLocalized(value: unknown, language: string, text: string): LocalizedMap {
  const map = { ...asLocalized(value) };
  if (text === "") delete map[language];
  else map[language] = text;
  return map;
}

/**
 * Fallback for `language` given the document languages: the source language
 * (first document language) when stated, else `fallback` (default `en`).
 */
export function fallbackLanguage(documentLanguages: readonly string[], fallback = "en"): string {
  return documentLanguages[0] ?? fallback;
}

/**
 * Languages an unfolded editor shows: the current one first, then the
 * document languages in their declared order, then any other language
 * already present in the value. Without document languages, the fallback
 * stands in for them.
 */
export function editorLanguages(current: string, documentLanguages: readonly string[], value: unknown, fallback = "en"): string[] {
  const declared = documentLanguages.length > 0 ? documentLanguages : [fallback];
  return Array.from(new Set([current, ...declared, ...Object.keys(asLocalized(value))]));
}
