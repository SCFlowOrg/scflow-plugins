/** SCFLOW user settings (shown in the shell settings dialog). */
import type { PluginContext, SettingsHandle } from "@app/kernel/plugin-api";
import type { FlowDirection } from "scflow-graph-core";

type ScflowSettings = { defaultOrientation: string };
let handle: SettingsHandle<ScflowSettings> | null = null;

export function defineScflowSettings(ctx: PluginContext): void {
  handle = ctx.defineSettings<ScflowSettings>({
    title: ctx.i18n.key("settings.title"),
    settings: [{
      key: "defaultOrientation",
      type: "enum",
      label: ctx.i18n.key("settings.defaultOrientation"),
      default: "left-to-right",
      options: [
        { value: "left-to-right", label: ctx.i18n.key("settings.ltr") },
        { value: "right-to-left", label: ctx.i18n.key("settings.rtl") },
      ],
    }],
  });
}

/** Orientation given to a graph when it is created; existing graphs keep theirs. */
export function defaultOrientation(): FlowDirection {
  return handle?.get().defaultOrientation === "right-to-left" ? "right-to-left" : "left-to-right";
}
