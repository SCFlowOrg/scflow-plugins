# @scfloworg/plugin-api

TypeScript **type declarations** for plugins of the scaffold app framework
(`PluginContext`, `PluginDefinition`, `SliceHandle`, `Services`, menus,
toolbars, settings, value types, tables, lists, manifests, transactions…).

Types only — this package contains **no runtime code**. The `.d.ts` bundle is
regenerated from the framework sources (`src/kernel/plugin-api.ts` and its
transitive type dependencies) with:

```bash
bun run plugin-types:build
```

Never hand-edit `dist/` — it is an artifact.

> The npm scope is a placeholder: rename it freely when publishing
> (`npm publish --access public`). Nothing in the plugin code changes — the
> `@app/...` imports are tsconfig aliases, independent of the package name.

## Consuming from a separate plugin repository

Install it (npm, or `npm pack` locally to iterate without publishing):

```bash
npm install -D @scfloworg/plugin-api
# or, from the framework repo after `bun run plugin-types:build`:
npm install -D /path/to/scaffold/packages/plugin-api/scaffold-plugin-api-0.1.0.tgz
# or, from a Git repository that commits dist/:
npm install -D github:<org>/<repo>#<branch>
```

Then map the framework aliases in the plugin's `tsconfig.json`:

```jsonc
{
  "compilerOptions": {
    "paths": {
      // only the public surface is available — kernel internals stay hidden
      "@app/kernel/plugin-api": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"],
      "@app/kernel/store": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"]
    }
  }
}
```

Plugin code keeps the exact same imports as in-repo plugins
(`import type { PluginContext } from "@app/kernel/plugin-api"`), so a plugin
can move between the framework repo and an external repo without touching its
imports.
