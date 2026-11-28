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
 * The order in which a localized text is read, shared by the localized editors
 * and the names shown by relations. When the document states its languages:
 * the interface language if the list holds it (or its base language, `fr` for
 * `fr-ch`), then the document languages from the source one. Without a list:
 * the interface language, then `fallback` (default `en`). Any other language
 * present in a text comes after these (see `resolveIn`).
 */
export function displayLanguages(interfaceLanguage: string, documentLanguages: readonly string[], fallback = "en"): [string, ...string[]] {
  if (documentLanguages.length === 0) return Array.from(new Set([interfaceLanguage, fallback])) as [string, ...string[]];
  const base = interfaceLanguage.split("-")[0] ?? interfaceLanguage;
  const preferred = documentLanguages.includes(interfaceLanguage) ? interfaceLanguage : documentLanguages.includes(base) ? base : undefined;
  return Array.from(new Set([...(preferred ? [preferred] : []), ...documentLanguages])) as [string, ...string[]];
}

/**
 * Text of `value` in the first language of `order` that has one, else in any
 * language present; `isFallback` when it is not the first language of `order`.
 */
export function resolveIn(value: unknown, order: readonly string[]): Resolved {
  const map = asLocalized(value);
  const language = order.find((l) => map[l]) ?? Object.keys(map).find((l) => map[l]);
  return language ? { text: map[language] ?? "", language, isFallback: language !== order[0] } : { text: "", language: null, isFallback: false };
}

/**
 * Languages an unfolded editor gives a field to: the document languages in
 * their declared order when the document states them; else the interface
 * language, the fallback and any language already present in the value.
 */
export function editorLanguages(current: string, documentLanguages: readonly string[], value: unknown, fallback = "en"): string[] {
  if (documentLanguages.length > 0) return [...documentLanguages];
  return Array.from(new Set([current, fallback, ...Object.keys(asLocalized(value))]));
}

/** Languages that hold a text in `value` but are not document languages (none when the document states no list). */
export function otherLanguages(documentLanguages: readonly string[], value: unknown): string[] {
  if (documentLanguages.length === 0) return [];
  const map = asLocalized(value);
  return Object.keys(map).filter((l) => map[l] && !documentLanguages.includes(l));
}
