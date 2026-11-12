/**
 * `scflow:domain_icon` value type: the curated graph icon picker. A domain
 * filter (physical, information, financial, service) narrows the list; the
 * shell icon editor is reused only to preview the chosen icon.
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import { useState } from "react";
import { ICON_DOMAINS, ICONS_BY_DOMAIN, otherIcons, type IconDomain } from "../../../packages/scflow-graph-core/icons";

/** "shoppingCart" -> "Shopping cart". */
export function iconLabel(name: string): string {
  const words = name.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Icons shown for a domain filter, grouped for the select. */
export function iconGroups(domain: IconDomain | "all"): { group: string; icons: readonly string[] }[] {
  if (domain !== "all") return [{ group: domain, icons: ICONS_BY_DOMAIN[domain] }];
  return [...ICON_DOMAINS.map((d) => ({ group: d, icons: ICONS_BY_DOMAIN[d] })), { group: "other", icons: otherIcons() }];
}

export function registerDomainIconType(ctx: PluginContext): () => void {
  const t = (key: string) => ctx.i18n.t(key);
  const Display = ({ value }: ValueDisplayProps<string>) => <span>{value ? iconLabel(String(value)) : "—"}</span>;

  const Editor = ({ value, onChange, onCommit, disabled, label }: ValueEditorProps<string>) => {
    const current = String(value ?? "");
    const initial = ICON_DOMAINS.find((d) => ICONS_BY_DOMAIN[d].includes(current)) ?? "all";
    const [domain, setDomain] = useState<IconDomain | "all">(current ? initial : "all");
    const commit = (next: string) => { onChange(next); onCommit?.(next); };
    const groups = iconGroups(domain);
    const listed = groups.some((g) => g.icons.includes(current));
    return (
      <div className="scflow-domain-icon" style={{ display: "flex", alignItems: "center", gap: 4, width: "100%", minWidth: 0, flexWrap: "wrap" }}>
        <style>{`
          .scflow-domain-icon .editor-form { padding: 0; background: transparent; overflow: visible; }
          .scflow-domain-icon .editor-form-row { display: block; }
          .scflow-domain-icon .editor-form-label, .scflow-domain-icon .scflow-icon-preview select { display: none; }
          .scflow-domain-icon select { min-width: 0; max-width: 100%; }
        `}</style>
        <span className="scflow-icon-preview" style={{ width: 16, display: "inline-flex" }}>
          {current ? <ctx.ui.Form fields={[{ key: "v", type: "icon", label: "" }]} values={{ v: current }} disabled /> : null}
        </span>
        <select aria-label={t("iconDomain.filter")} value={domain} disabled={disabled} onChange={(e) => setDomain(e.target.value as IconDomain | "all")}>
          <option value="all">{t("iconDomain.all")}</option>
          {ICON_DOMAINS.map((d) => <option key={d} value={d}>{t(`iconDomain.${d}`)}</option>)}
        </select>
        <select aria-label={label} value={current} disabled={disabled} onChange={(e) => commit(e.target.value)} style={{ flex: 1 }}>
          <option value="">—</option>
          {current && !listed ? <option value={current}>{iconLabel(current)}</option> : null}
          {groups.map((g) => (
            <optgroup key={g.group} label={t(`iconDomain.${g.group}`)}>
              {g.icons.map((icon) => <option key={icon} value={icon}>{iconLabel(icon)}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
    );
  };

  return ctx.registerValueType<string, unknown>({ id: "domain_icon", name: "Icon", defaultValue: "", format: (v) => (v ? iconLabel(String(v)) : ""), Display, Editor });
}

/** A copy of a UI manifest where every icon cell of a graph style uses the domain picker. */
export function useDomainIconCells<T>(ui: T): T {
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) out[k] = visit(v);
    const key = typeof out.key === "string" ? out.key : "";
    if (out.type === "icon" && (key === "icon" || key.endsWith(".icon"))) { out.type = "scflow:domain_icon"; delete out.config; }
    if (out.type === "scflow:override" && key === "icon") {
      const config = out.config as Record<string, unknown> | undefined;
      if (config?.type === "icon") out.config = { ...config, type: "scflow:domain_icon", config: undefined };
    }
    return out;
  };
  return visit(ui) as T;
}
