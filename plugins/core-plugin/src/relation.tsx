/**
 * `core-plugin:relation` value type: a single-valued MCL relation.
 *
 * The stored value is the key of the target instance (`name` for schemas
 * shared by name, else `id`). Display shows the target's `display_name`;
 * the editor lists the target schema's instances of the active document.
 */
import { useEffect, useState } from "react";
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import type { createCoreRuntime } from "@scfloworg/core-plugin-core";
import { resolveLocalized } from "./localizedValue";

export interface RelationConfig {
  targetSchema: string;
  /** Key property of the target (default `name`, falling back to `id`). */
  keyField?: string;
  /** Allow an empty value (non-mandatory relation). */
  optional?: boolean;
}

interface Option {
  key: string;
  /** Raw display_name: a string or a localized map, resolved at render time. */
  label: unknown;
}

type Runtime = ReturnType<typeof createCoreRuntime>;

export function registerRelationType(ctx: PluginContext, runtime: Runtime, activeDocId: () => string | null): void {
  const load = async (config: RelationConfig | undefined): Promise<Option[]> => {
    const docId = activeDocId();
    if (!config?.targetSchema || !docId || !runtime.isOpen(docId)) return [];
    const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: config.targetSchema } as never);
    return [...(result.after as Record<string, unknown>[])].map((row) => {
      const key = String(row[config.keyField ?? "name"] ?? row.id ?? "");
      return { key, label: row.display_name };
    });
  };

  /** Option label in the current language (display_name may be localized), falling back to the key. */
  const labelOf = (o: Option): string => {
    const text = typeof o.label === "string" ? o.label : resolveLocalized(o.label, ctx.i18n.locale).text;
    return text || o.key;
  };

  const useOptions = (config: RelationConfig | undefined): Option[] => {
    ctx.hooks.useT();
    const [options, setOptions] = useState<Option[]>([]);
    useEffect(() => {
      let alive = true;
      // Reads are refused while a shell transaction is prepared: retry shortly.
      const refresh = (attempt = 0): void =>
        void load(config).then(
          (o) => alive && setOptions(o),
          () => alive && attempt < 10 && setTimeout(() => refresh(attempt + 1), 50 * (attempt + 1)),
        );
      refresh();
      const off = runtime.onChange(null, () => refresh());
      return () => {
        alive = false;
        off();
      };
    }, [config?.targetSchema, config?.keyField]);
    return options;
  };

  const Display = ({ value, config }: ValueDisplayProps<string | null, RelationConfig>) => {
    const options = useOptions(config);
    if (value === null || value === undefined || value === "") return <span />;
    return <span>{(() => { const o = options.find((x) => x.key === value); return o ? labelOf(o) : String(value); })()}</span>;
  };

  const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }: ValueEditorProps<string | null, RelationConfig>) => {
    const options = useOptions(config);
    return (
      <select
        aria-label={label}
        value={value ?? ""}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(e) => {
          const next = e.target.value === "" ? null : e.target.value;
          onChange(next);
          onCommit?.(next);
        }}
        style={{ width: "100%", background: "transparent", color: "inherit", font: "inherit", border: "none" }}
      >
        <option value="">{config?.optional === false ? "—" : ""}</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {labelOf(o)}
          </option>
        ))}
      </select>
    );
  };

  ctx.registerValueType<string | null, RelationConfig>({
    id: "relation",
    name: "Relation",
    defaultValue: null,
    format: (value) => (value === null || value === undefined ? "" : String(value)),
    parse: (raw) => (raw === "" ? null : raw),
    Display,
    Editor,
  });
}
