/**
 * `scflow:product_view` value type: the upstream / downstream list of the toolbar of the graph of a product. It
 * renders nothing while its value is empty, which is any other graph: a toolbar widget cannot be hidden.
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import type { LineageView } from "scflow-graph-core";

const VIEWS: readonly LineageView[] = ["both", "upstream", "downstream"];

export function registerProductViewType(ctx: PluginContext) {
  const Display = ({ value }: ValueDisplayProps<string>) => (value ? <span>{ctx.i18n.t(`graph.productView.${value}`)}</span> : null);
  const Editor = ({ value, onCommit }: ValueEditorProps<string>) => {
    ctx.hooks.useT(); // Redraws when the locale changes.
    if (!value) return null;
    return (
      <select
        aria-label={ctx.i18n.t("graph.productView")}
        value={value}
        onChange={(event) => onCommit?.(event.target.value)}
        className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-foreground"
      >
        {VIEWS.map((view) => <option key={view} value={view}>{ctx.i18n.t(`graph.productView.${view}`)}</option>)}
      </select>
    );
  };
  return ctx.registerValueType<string, unknown>({
    id: "product_view",
    name: "Product view",
    defaultValue: "",
    format: (value) => value ?? "",
    Display,
    Editor,
  });
}
