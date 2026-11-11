/**
 * `scflow:override` value type: a sparse override of another value type.
 * A checkbox tells whether the field overrides the underlying look; when it
 * is unchecked the value is "" (inherit) and the inner editor is disabled.
 * Used by tag style forms so a tag can change e.g. the color but keep the icon.
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";

export interface OverrideConfig {
  /** Inner value type id ("color", "icon", "enum"...). */
  type: string;
  /** Config handed to the inner type. */
  config?: unknown;
  /** Value committed when the checkbox gets checked. */
  default?: string;
}

/** True when the stored value overrides the underlying look. */
export function isOverridden(value: unknown): boolean {
  return typeof value === "string" ? value !== "" : value != null;
}

export function registerOverrideType(ctx: PluginContext): () => void {
  const Display = ({ value }: ValueDisplayProps<string, OverrideConfig>) => (
    <span>{isOverridden(value) ? String(value) : "—"}</span>
  );

  const Editor = ({ value, config, onChange, onCommit, disabled, label }: ValueEditorProps<string, OverrideConfig>) => {
    const on = isOverridden(value);
    const commit = (next: string) => {
      onChange(next);
      onCommit?.(next);
    };
    const inner = config?.type ?? "text";
    return (
      <div className="scflow-override" style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minWidth: 0 }}>
        <style>{`
          .scflow-override .editor-form { padding: 0; overflow: visible; background: transparent; }
          .scflow-override .editor-form-row { display: block; }
          .scflow-override .editor-form-label { display: none; }
          .scflow-override .editor-form-control { min-width: 0; }
          .scflow-override .editor-form-control > span { max-width: 100%; }
          .scflow-override select { min-width: 0; max-width: 100%; }
        `}</style>
        <input
          type="checkbox"
          aria-label={label ? `${label} override` : "override"}
          title={ctx.i18n.t("tagStyle.override")}
          checked={on}
          disabled={disabled}
          onChange={() => commit(on ? "" : config?.default ?? "")}
        />
        <div style={{ flex: 1, minWidth: 0, opacity: on ? 1 : 0.5 }}>
          <ctx.ui.Form
            fields={[{ key: "v", type: inner, label: label ?? "", config: config?.config }]}
            values={{ v: on ? value : config?.default ?? "" }}
            disabled={disabled || !on}
            commitOn="change"
            onCommit={(_k, v) => {
              if (!on || disabled) return;
              commit(typeof v === "string" ? v : String(v ?? ""));
            }}
          />
        </div>
      </div>
    );
  };

  return ctx.registerValueType<string, OverrideConfig>({
    id: "override",
    name: "Optional override",
    defaultValue: "",
    format: (value) => (isOverridden(value) ? String(value) : ""),
    Display,
    Editor,
  });
}
