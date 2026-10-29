/**
 * `scflow:graph_context` value type: a read-only chip shown in the graph
 * toolbar telling whether the graph covers the whole model or one actor.
 * Clicking a scoped chip commits its value, so the toolbar widget emits its
 * event and the handler selects the context actor.
 */
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";

export interface GraphContextValue {
  /** Already translated chip text. */
  label: string;
  /** True when the graph is restricted to an actor. */
  scoped: boolean;
}

const EMPTY: GraphContextValue = { label: "", scoped: false };

export function registerContextBadgeType(ctx: PluginContext) {
  const Chip = ({ value, onClick }: { value: GraphContextValue; onClick?: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!value.scoped}
      title={value.label}
      className={
        "max-w-64 truncate rounded-full border px-2 py-0.5 text-xs " +
        (value.scoped
          ? "border-primary bg-primary/10 font-medium text-foreground hover:bg-primary/20"
          : "border-border bg-muted text-muted-foreground")
      }
    >
      {value.label}
    </button>
  );
  const Display = ({ value }: ValueDisplayProps<GraphContextValue>) => <Chip value={value ?? EMPTY} />;
  const Editor = ({ value, onCommit }: ValueEditorProps<GraphContextValue>) => {
    const current = value ?? EMPTY;
    return <Chip value={current} onClick={() => onCommit?.(current)} />;
  };
  return ctx.registerValueType<GraphContextValue, unknown>({
    id: "graph_context",
    name: "Graph context",
    defaultValue: EMPTY,
    format: (value) => value?.label ?? "",
    Display,
    Editor,
  });
}
