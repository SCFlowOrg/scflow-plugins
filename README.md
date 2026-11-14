# Plugin workspace

A workspace for developing plugins of the app framework, with the real
application included as a pre-built shell.

```
shell/                 the application, pre-built (do not edit)
packages/plugin-api/   the public type declarations (do not edit)
plugins/_runtime/      React bridge used by plugin bundles (do not edit)
tools/                 plugin builder + studio dev server (do not edit)
docs/plugins.md        the plugin reference
packages/              your own pure domain packages (the `@scfloworg/*` packages come from npm)
```

## Getting started

```bash
bun install
bun run dev        # http://localhost:8080
```

`bun run dev` builds every plugin under `plugins/`, serves the application, and
rebuilds + hot-reloads a plugin whenever you save one of its files.

## Everyday commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Run the application with your plugins, watch mode |
| `bun run build` | Bundle every plugin into `public/plugins/` |
| `bun run plugin:new <name>` | Scaffold a new plugin |
| `bun run check` | Typecheck plugins and packages |
| `bun run test` | Run unit tests (`tests/`) |

## Writing a plugin

Read `docs/plugins.md`, then copy an existing plugin such as `plugins/map-sample/`. The rules that matter:

- Import contracts only from `@app/kernel/plugin-api`.
- Declare the interface in `ui.json`; write React only when necessary.
- Event → handler → slice → UI: state changes only inside handlers.
- Put pure domain logic in `packages/<name>-core/` and unit-test it.

## Updating the shell

When the framework evolves, run `bun run studio:export` in the framework
repository and copy the refreshed `shell/`, `packages/plugin-api/`,
`plugins/_runtime/`, `tools/` and `docs/` folders over this workspace. Your
`plugins/` and `packages/` stay untouched. The `@scfloworg/*` packages are
not copied: upgrade them in `package.json`.

## Publishing a plugin

`bun run build` produces `public/plugins/<name>/index.js` plus its `ui.json`
and resources. Serve that folder anywhere over HTTPS: users install the plugin
by pasting the bundle URL into the application's Plugins panel.
