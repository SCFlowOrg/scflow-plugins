/**
 * `core-plugin:tag_set` value type: free tags (array of strings) for properties typed
 * with a scalar extending `tag`. Chips + inline input; suggestions come from every
 * tag already used in the active document (config `sources`, filled by gen:tables).
 */
import { useEffect, useState } from "react";
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import type { DocumentRuntime } from "document-runtime-core";
import { addTags, removeTag, suggestTags, tagList } from "./tagValue";

export interface TagSetConfig {
  /** Schema/property pairs whose values feed the suggestions. */
  sources?: { schema: string; key: string }[];
  /** One tag stored as a plain string (e.g. the key of a tag style); "" = none. */
  single?: boolean;
}

/** Tags of a value in either mode: a string (single) or a string array. */
const tagsOf = (value: unknown): string[] => (typeof value === "string" ? (value ? [value] : []) : tagList(value));

type Runtime = DocumentRuntime;

const chip = { display: "inline-flex", alignItems: "center", gap: 2, padding: "0 6px", marginRight: 4, borderRadius: 8, border: "1px solid currentColor", fontSize: "0.85em", opacity: 0.85 } as const;

export function registerTagSetType(ctx: PluginContext, runtime: Runtime, activeDocId: () => string | null): void {
  const load = async (config: TagSetConfig | undefined): Promise<string[]> => {
    const docId = activeDocId();
    if (!docId || !runtime.isOpen(docId)) return [];
    const out = new Set<string>();
    for (const s of config?.sources ?? []) {
      try {
        const r = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: s.schema } as never);
        for (const row of r.after as Record<string, unknown>[]) for (const t of tagsOf(row[s.key])) out.add(t);
      } catch (error) {
        // A document without the module of a source, such as the tag styles of a graph, still suggests the rest.
        if ((error as { code?: unknown } | null)?.code !== "unknown_schema") throw error;
      }
    }
    return [...out];
  };

  const useKnown = (config: TagSetConfig | undefined): string[] => {
    const [known, setKnown] = useState<string[]>([]);
    useEffect(() => {
      let alive = true;
      // Reads are refused while a shell transaction is prepared: retry shortly.
      const refresh = (attempt = 0): void =>
        void load(config).then(
          (k) => alive && setKnown(k),
          () => alive && attempt < 10 && setTimeout(() => refresh(attempt + 1), 50 * (attempt + 1)),
        );
      refresh();
      const off = runtime.onChange(null, () => refresh());
      return () => {
        alive = false;
        off();
      };
    }, [JSON.stringify(config?.sources ?? [])]);
    return known;
  };

  const Display = ({ value }: ValueDisplayProps<string[], TagSetConfig>) => (
    <span>
      {tagsOf(value).map((t) => (
        <span key={t} style={chip}>#{t}</span>
      ))}
    </span>
  );

  const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }: ValueEditorProps<string[], TagSetConfig>) => {
    const known = useKnown(config);
    const [draft, setDraft] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const single = !!config?.single;
    const tags = tagsOf(value);
    const suggestions = open ? suggestTags(known, tags, draft) : [];
    const commit = (list: string[]) => {
      // Single mode keeps the last entered tag, stored as a string.
      const next = (single ? (list[list.length - 1] ?? "") : list) as string[];
      onChange(next);
      onCommit?.(next);
    };
    const add = (raw: string) => {
      const next = addTags(single ? [] : tags, raw);
      setDraft("");
      setActive(0);
      if (single ? next.length > 0 && next[next.length - 1] !== tags[0] : next.length !== tags.length) commit(next);
    };
    return (
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, border: "1px solid currentColor", borderRadius: 6, padding: "2px 4px", opacity: disabled ? 0.6 : 1 }}>
          {tags.map((t) => (
            <span key={t} style={chip}>
              #{t}
              {!disabled && (
                <button type="button" aria-label={`Remove ${t}`} onClick={() => commit(removeTag(tags, t))} style={{ border: 0, background: "none", color: "inherit", cursor: "pointer", padding: 0 }}>
                  ×
                </button>
              )}
            </span>
          ))}
          <input
            aria-label={label}
            value={draft}
            disabled={disabled}
            autoFocus={autoFocus}
            placeholder={tags.length ? "" : "#tag"}
            style={{ flex: 1, minWidth: 60, border: 0, outline: "none", background: "transparent", color: "inherit" }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onChange={(e) => {
              const v = e.target.value;
              if (v.includes(",")) add(v);
              else {
                setDraft(v);
                setActive(0);
                setOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const pick = suggestions[active];
                if (pick && draft) add(pick);
                else if (draft.trim()) add(draft);
              } else if (e.key === "Tab" && draft && suggestions[active]) {
                e.preventDefault();
                add(suggestions[active]);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, suggestions.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Backspace" && !draft && tags.length) {
                commit(tags.slice(0, -1));
              } else if (e.key === "Escape") setOpen(false);
            }}
          />
        </div>
        {suggestions.length > 0 && (
          <div role="listbox" style={{ position: "absolute", zIndex: 50, left: 0, right: 0, marginTop: 2, background: "var(--popover, Canvas)", color: "var(--popover-foreground, CanvasText)", border: "1px solid currentColor", borderRadius: 6, maxHeight: 180, overflowY: "auto" }}>
            {suggestions.map((s, i) => (
              <div
                key={s}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(s);
                }}
                style={{ padding: "2px 8px", cursor: "pointer", opacity: i === active ? 1 : 0.75, fontWeight: i === active ? 600 : 400 }}
              >
                #{s}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  ctx.registerValueType<string[], TagSetConfig>({
    id: "tag_set",
    name: "Tags",
    defaultValue: [],
    format: (value) => tagsOf(value).join(", "),
    parse: (raw) => addTags([], String(raw)),
    Display,
    Editor,
  });
}
