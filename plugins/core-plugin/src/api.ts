/** Types `ctx.useApi("core-plugin")` for every plugin of the workspace. */
import type { CorePluginApi, SchemaPackage } from "@scfloworg/core-plugin-core";

declare module "@app/kernel/plugin-api" {
  interface PluginApis {
    "core-plugin": CorePluginApi;
  }
}

declare module "@scfloworg/core-plugin-core" {
  interface CorePluginApi {
    /**
     * Extension of `registerSchemas`: `options.crudHidden` lists schemas whose
     * synthesized CRUD actions stay internal (not offered to UIs and the AI).
     */
    registerSchemas(pluginId: string, schemas: SchemaPackage | Record<string, unknown>[], options?: { crudHidden?: string[] }): Promise<void>;
  }
}

export {};
