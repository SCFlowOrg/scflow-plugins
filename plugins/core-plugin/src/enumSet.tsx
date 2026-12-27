/**
 * `core-plugin:enum_set` value type: a set of enum values (no duplicates, order
 * irrelevant). Display lists the chosen labels; the editor shows one checkbox per option.
 * Used for enum properties with `is_set` (or `is_array` until core has `is_set`).
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";

export interface EnumSetConfig {
  /** `iconPath`: an SVG path on a 24 × 24 grid, drawn before the label. */
  options?: { value: string; label?: string; iconPath?: string }[];
}

/** Toggle `value` in the set, keeping the options' order. */
export function toggleInSet(current: unknown, value: string, options: string[]): string[] {
  const set = new Set(Array.isArray(current) ? current.map(String) : []);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  const ordered = options.filter((o) => set.has(o));
  return [...ordered, ...[...set].filter((v) => !options.includes(v))];
}

const chip = { display: "inline-block", padding: "0 6px", marginRight: 4, borderRadius: 8, border: "1px solid currentColor", opacity: 0.8, fontSize: "0.85em" } as const;

export function registerEnumSetType(ctx: PluginContext): void {
  const useLabel = () => {
    const t = ctx.hooks.useT() as unknown as (k: string) => string;
    return (o: { value: string; label?: string }) => (o.label ? (typeof t === "function" ? t(o.label) : o.label) : o.value);
  };
  const values = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

  const Display = ({ value, config }: ValueDisplayProps<string[], EnumSetConfig>) => {
    const label = useLabel();
    const opts = config?.options ?? [];
    return (
      <span>
        {values(value).map((v) => (
          <span key={v} style={chip}>{label(opts.find((o) => o.value === v) ?? { value: v })}</span>
        ))}
      </span>
    );
  };

  const Editor = ({ value, config, onChange, onCommit, disabled }: ValueEditorProps<string[], EnumSetConfig>) => {
    const label = useLabel();
    const opts = config?.options ?? [];
    const chosen = new Set(values(value));
    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {opts.map((o) => (
          <label key={o.value} style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={chosen.has(o.value)}
              disabled={disabled}
              onChange={() => {
                const next = toggleInSet(value, o.value, opts.map((x) => x.value));
                onChange(next);
                onCommit?.(next);
              }}
            />
            {o.iconPath ? (
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={o.iconPath} />
              </svg>
            ) : null}
            {label(o)}
          </label>
        ))}
      </div>
    );
  };

  ctx.registerValueType<string[], EnumSetConfig>({
    id: "enum_set",
    name: "Set of choices",
    defaultValue: [],
    format: (value) => values(value).join(", "),
    parse: (raw) => Array.from(new Set(String(raw).split(",").map((s) => s.trim()).filter(Boolean))),
    Display,
    Editor,
  });
}
