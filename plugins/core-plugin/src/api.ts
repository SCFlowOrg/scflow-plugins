/** Types `ctx.useApi("core-plugin")` for every plugin of the workspace. */
import type { CorePluginApi } from "@scfloworg/core-plugin-core";

declare module "@app/kernel/plugin-api" {
  interface PluginApis {
    "core-plugin": CorePluginApi;
  }
}

export {};
