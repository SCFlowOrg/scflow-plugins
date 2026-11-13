/**
 * `bun run plugin:new <name>` — scaffolds a new TypeScript/JSX plugin that
 * builds immediately with `bun run plugin:build <name>`.
 *
 * The scaffold is a working minimal plugin: a slice, one command, one menu,
 * English/French translations and a ui.json manifest.
 */
import path from "node:path";
import { PROJECT_ROOT } from "./build";

function pascalCase(name: string): string {
  return name
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
}

export async function scaffold(rawName: string): Promise<void> {
  const name = rawName.trim();
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    console.error(
      `Invalid plugin name "${rawName}": use lowercase letters, digits and dashes (e.g. my-plugin).`,
    );
    process.exit(1);
  }

  const dir = path.join(PROJECT_ROOT, "plugins", name);
  if (await Bun.file(path.join(dir, "plugin.json")).exists()) {
    // Directory exists; refuse rather than overwrite someone's work.
    console.error(`plugins/${name} already exists.`);
    process.exit(1);
  }

  const label = pascalCase(name);
  const eventPrefix = name;

  const files: Record<string, string> = {
    "src/index.tsx": `/**
 * ${label} — scaffolded by \`bun run plugin:new ${name}\`.
 *
 * The interface (commands, menus, translations) is declared in ui.json; this
 * file holds the logic: the slice, event handlers and dynamic bindings.
 *
 * Build:   bun run plugin:build ${name}
 * Install: Plugins panel → /plugins/${name}/index.js
 */
import type { PluginDefinition, PluginContext } from "@app/kernel/plugin-api";
import { setReact } from "../../_runtime/react";
import { setHost, emitUi } from "./host";
import type { State } from "./types";

const plugin: PluginDefinition = {
  id: "${name}",
  name: "${label}",
  version: "0.1.0",
  description: "A scaffolded ${name} plugin.",

  async setup(ctx: PluginContext) {
    // Hand the host's React to the bundle's react bridge (automatic in the
    // JSX transform, explicit here because setup() is plain TypeScript).
    setReact(ctx.react);

    const slice = ctx.slice<State>({ count: 0 });
    setHost({ ctx, slice });

    // The only handler the manifest refers to. All state changes go through
    // events, never directly from the UI.
    ctx.registerHandler("${eventPrefix}/increment", () => {
      slice.set((prev) => ({ count: prev.count + 1 }));
      ctx.emit("shell/status.set", {
        text: ctx.i18n.t("status.count", { count: slice.get().count }),
      });
    });

    // Commands, menus and translations come from this one file.
    await ctx.ui.load("ui.json");
  },
};

export default plugin;
`,
    "src/host.ts": `/**
 * The plugin's own little "singleton" module: it keeps the context and the
 * store slice that setup() receives, so components in other files can use
 * them with plain imports instead of prop drilling.
 */
import type { PluginContext } from "@app/kernel/plugin-api";
import type { SliceHandle } from "@app/kernel/store";
import type { State } from "./types";

export interface Host {
  ctx: PluginContext;
  slice: SliceHandle<State>;
}

let host: Host | undefined;

export function setHost(value: Host): void {
  host = value;
}

export function useHost(): Host {
  if (!host) throw new Error("plugin: setup() has not run yet");
  return host;
}

/** Shortcut: emit a user action (opens a transaction in the kernel). */
export function emitUi(name: string, payload?: unknown): void {
  useHost().ctx.emit(name, payload, { origin: "ui" });
}
`,
    "src/types.ts": `export interface State {
  count: number;
}
`,
    "ui.json": `{
  "version": 1,
  "messages": {
    "en": {
      "name": "${label}",
      "menu.main": "${label}",
      "command.increment": "Increment",
      "status.count": "Count: {count}"
    },
    "fr": {
      "name": "${label}",
      "menu.main": "${label}",
      "command.increment": "Incrémenter",
      "status.count": "Compteur : {count}"
    }
  },
  "commands": [
    {
      "id": "increment",
      "title": "command.increment",
      "event": "${eventPrefix}/increment",
      "icon": "plus"
    }
  ],
  "menus": [{ "id": "main", "title": "menu.main", "order": 20 }],
  "placements": [{ "commandId": "increment", "menu": "main", "order": 10 }]
}
`,
    "tsconfig.json": `{
  "include": ["src/**/*.ts", "src/**/*.tsx", "../_runtime/*.ts"],
  "compilerOptions": {
    "target": "ES2022",
    "jsx": "react-jsx",
    "module": "ESNext",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"],
    "moduleResolution": "Bundler",
    "noEmit": true,
    "skipLibCheck": true,
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "paths": {
      // Same repo (framework clone): resolve types straight from the sources.
      // In a separate repository, replace both mappings with the published
      // types package instead (see the topic framework/external-plugin-repos):
      //   "@app/kernel/plugin-api": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"],
      //   "@app/kernel/store": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"]
      "@app/*": ["../../src/*"],
      "@/*": ["../../src/*"]
    }
  }
}
`,
    "README.md": `# ${label} plugin

Scaffolded with \`bun run plugin:new ${name}\`.

- \`src/index.tsx\` — logic: setup(), slice, event handlers.
- \`src/host.ts\` — plugin-local singleton (context + slice).
- \`ui.json\` — the declarative interface: commands, menus, placements, translations.

\`\`\`bash
bun run plugin:build ${name}    # bundle to public/plugins/${name}/
bun run plugin:watch ${name}    # rebuild on each save
\`\`\`

Install it from the Plugins panel with \`/plugins/${name}/index.js\`.
`,
  };

  for (const [relative, content] of Object.entries(files)) {
    await Bun.write(path.join(dir, relative), content);
  }

  console.log(`Scaffolded plugins/${name}/ — build it with: bun run plugin:build ${name}`);
}
