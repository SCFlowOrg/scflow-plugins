/**
 * Demo board — the reference shape of a plugin in this workspace.
 *
 * Everything visible (menu, commands, toolbars, the central table, the
 * properties form, the status-bar counter and both translations) is *declared*
 * in ui.json. This file only wires the plugin up:
 *
 *  - env.ts               the toolkit, the slice and shared helpers
 *  - bindings.ts          the reactive bindings ui.json references by name
 *  - handlers/items.ts    the only place the state changes
 *
 * Build:  bun run plugin:build demo   (or just `bun run dev`)
 */
import type { PluginContext, PluginDefinition } from "@app/kernel/plugin-api";
import { defineBindings } from "./bindings";
import { registerItemHandlers } from "./handlers/items";
import type { DemoEnv } from "./env";
import { initialDemoState, type DemoState } from "./types";

const plugin: PluginDefinition = {
  id: "demo",
  name: "Demo board",
  version: "1.0.0",
  description: "A declarative board: table view, properties panel and counter.",

  async setup(ctx: PluginContext) {
    const slice = ctx.slice<DemoState>({ ...initialDemoState });
    const env: DemoEnv = { ctx, slice };

    defineBindings(env);
    await ctx.ui.load("ui.json");
    registerItemHandlers(env);

    // A small public API, so another plugin can depend on this one.
    ctx.provideApi({
      getItems: () => slice.get().items,
      addItem: (label: string) => ctx.emit("demo/item.add", { label }),
    });
  },
};

export default plugin;
