/**
 * `core-plugin:relation` value type: a single-valued MCL relation.
 *
 * The stored value is the key of the target instance: its `id`, a technical
 * key no one sees. Display and editor show its reference: its name, as short
 * as it stays unambiguous (`Line 1`, or `Lyon / Line 1` when two share it); the
 * editor lists the target schema's instances of the active document.
 */
import { useEffect, useState } from "react";
import type { PluginContext, ValueDisplayProps, ValueEditorProps } from "@app/kernel/plugin-api";
import type { DocumentRuntime } from "document-runtime-core";
import { namedReferences, nameScopesOf } from "names-core";
import { resolveLocalized } from "./localizedValue";

export interface RelationConfig {
  targetSchema: string;
  /** Key property of the target (default `id`). */
  keyField?: string;
  /** Allow an empty value (non-mandatory relation). */
  optional?: boolean;
}

interface Option {
  key: string;
  /** Raw name: a string or a localized map, resolved at render time. */
  label: unknown;
}

type Runtime = DocumentRuntime;

export function registerRelationType(ctx: PluginContext, runtime: Runtime, activeDocId: () => string | null): void {
  const load = async (config: RelationConfig | undefined): Promise<Option[]> => {
    const docId = activeDocId();
    if (!config?.targetSchema || !docId || !runtime.isOpen(docId)) return [];
    const locator = runtime.locatorOf(docId);
    const result = await runtime.mcl.runCommand(locator, { kind: "query", schema: config.targetSchema } as never);
    // A schema with a name scope shows the qualified name when the short one is shared.
    const scopes = nameScopesOf((await runtime.installedManifests()) as never);
    const named = Object.keys(scopes).some((schema) => schema === config.targetSchema || schema.endsWith(`.${config.targetSchema}`));
    const references = named ? await namedReferences(runtime.mcl, locator, scopes) : new Map<string, { reference: string }>();
    return [...(result.after as Record<string, unknown>[])].map((row) => {
      const key = String(row[config.keyField ?? "id"] ?? row.id ?? "");
      return { key, label: references.get(String(row.id))?.reference ?? row.name };
    });
  };

  /** Option label in the current language (name may be localized), never the key (an id is not shown). */
  const labelOf = (o: Option): string => {
    const text = typeof o.label === "string" ? o.label : resolveLocalized(o.label, ctx.i18n.locale).text;
    return text;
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
    return <span>{(() => { const o = options.find((x) => x.key === value); return o ? labelOf(o) : ""; })()}</span>;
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
