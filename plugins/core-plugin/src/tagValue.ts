/** Pure helpers of the `core-plugin:tag_set` value type (no React, unit-tested). */

/** Normalise a tag: trimmed, inner whitespace collapsed to "-", leading "#" dropped. */
export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, "-");
}

export function tagList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

/** Add tags (comma separated allowed), skipping empties and duplicates; keeps order. */
export function addTags(current: unknown, raw: string): string[] {
  const out = tagList(current);
  for (const part of raw.split(",")) {
    const tag = normalizeTag(part);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

export function removeTag(current: unknown, tag: string): string[] {
  return tagList(current).filter((t) => t !== tag);
}

/** Suggestions: known tags containing the draft (case-insensitive), not already chosen, sorted. */
export function suggestTags(known: Iterable<string>, chosen: unknown, draft: string, limit = 8): string[] {
  const taken = new Set(tagList(chosen));
  const q = normalizeTag(draft).toLowerCase();
  return [...new Set(known)]
    .filter((t) => t && !taken.has(t) && t.toLowerCase().includes(q))
    .sort((a, b) => {
      const pa = a.toLowerCase().startsWith(q) ? 0 : 1;
      const pb = b.toLowerCase().startsWith(q) ? 0 : 1;
      return pa - pb || a.localeCompare(b);
    })
    .slice(0, limit);
}
