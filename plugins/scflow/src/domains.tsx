/**
 * The flow domains as they read everywhere: the icon of the toolbar button, then the name. `scflow:domain` shows and
 * picks the one domain of a type or an item; the check boxes of a set of domains get the same icons.
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import { useId } from "react";
import { FLOW_DOMAINS } from "scflow-graph-core";

/** The paths of the shell icons of the domain buttons (`package`, `fileText`, `banknote`, `wrench`, from Lucide). */
const ICON_PATHS: Record<string, string> = {
  physical: "M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zM12 22V12M3.3 7l8.7 5 8.7-5M7.5 4.27l9 5.15",
  information: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8",
  financial: "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 12h.01M18 12h.01",
  service: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
};

export function registerDomainType(ctx: PluginContext): () => void {
  const Domain = ({ value }: { value: string }) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICON_PATHS[value] ?? ""} />
      </svg>
      {ctx.i18n.t(`flow_domain.${value}`)}
    </span>
  );
  const Display = ({ value }: ValueDisplayProps<string>) => {
    ctx.hooks.useT(); // Redraws when the locale changes.
    return value ? <Domain value={String(value)} /> : <span>—</span>;
  };
  const Editor = ({ value, onChange, onCommit, disabled }: ValueEditorProps<string>) => {
    ctx.hooks.useT();
    const name = useId();
    if (disabled) return value ? <Domain value={String(value)} /> : <span>—</span>;
    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {FLOW_DOMAINS.map((domain) => (
          <label key={domain} style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="radio" name={name} checked={value === domain} onChange={() => { onChange(domain); onCommit?.(domain); }} />
            <Domain value={domain} />
          </label>
        ))}
      </div>
    );
  };
  return ctx.registerValueType<string, unknown>({ id: "domain", name: "Flow domain", defaultValue: "", format: (value) => (value ? ctx.i18n.t(`flow_domain.${value}`) : ""), Display, Editor });
}

type Node = Record<string, unknown>;

/**
 * A copy of a UI manifest where every domain cell shows its icon: one domain takes `scflow:domain`, a set gets the icon
 * of each of its options. The domain of an item type is set at its creation only, and an item reads it from its type.
 */
export function useDomainCells<T>(ui: T): T {
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== "object") return node;
    const out: Node = {};
    for (const [k, v] of Object.entries(node)) out[k] = visit(v);
    const options = (out["config"] as { options?: Array<{ value: string; label?: string }> } | undefined)?.options;
    if (options?.every((option) => option.label?.startsWith("flow_domain."))) {
      if (out["type"] === "enum") { out["type"] = "scflow:domain"; delete out["config"]; }
      else if (out["type"] === "core-plugin:enum_set") out["config"] = { options: options.map((option) => ({ ...option, iconPath: ICON_PATHS[option.value] })) };
    }
    return out;
  };
  const manifest = visit(ui) as { propertyForms?: Array<{ id: string; fields: Node[] }> };
  for (const form of manifest.propertyForms ?? []) {
    if (form.id === "item_type") form.fields = form.fields.map((field) => (field["key"] === "domain" ? { ...field, readonly: true } : field));
    if (form.id === "item") {
      form.fields = [...form.fields, { key: "domain", type: "scflow:domain", label: "item_type.domain", order: 35, readonly: true }];
      // Its rows carry the domain (`itemRows`, graph.ts).
      (form as Node)["values"] = { ref: "itemRows" };
    }
  }
  return manifest as T;
}
