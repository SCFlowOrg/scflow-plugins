/**
 * `scflow:declaration_button` value type: the button of a held item that adds a source or a demand. Its
 * value is the number already declared; pressing it commits "add".
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";

export function registerDeclarationButtonType(ctx: PluginContext) {
  const label = (value: string) => Number(value) > 0 ? `${ctx.i18n.t("declaration.add")} (${value})` : ctx.i18n.t("declaration.add");
  const Display = ({ value }: ValueDisplayProps<string>) => <span>{value}</span>;
  const Editor = ({ value, onCommit, disabled }: ValueEditorProps<string>) => {
    ctx.hooks.useT(); // Redraws when the locale changes.
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onCommit?.("add")}
        className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-foreground"
      >
        {label(value)}
      </button>
    );
  };
  return ctx.registerValueType<string, unknown>({
    id: "declaration_button",
    name: "Declaration button",
    defaultValue: "0",
    format: (value) => value ?? "",
    Display,
    Editor,
  });
}
