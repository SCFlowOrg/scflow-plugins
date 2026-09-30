/**
 * Plugin tooling CLI:
 *
 *   bun run plugin:build [name]   bundle one plugin (or all) to public/plugins/
 *   bun run plugin:watch [name]   rebuild on each save
 *   bun run plugin:new <name>     scaffold a new plugin
 */
import fs from "node:fs";
import path from "node:path";
import { buildPlugin, listPlugins, pluginDir, PROJECT_ROOT } from "./build";
import { scaffold } from "./scaffold";

function printUsage(): never {
  console.log(`Usage:
  bun run plugin:build [name] [--minify]   bundle a plugin (all plugins if no name)
  bun run plugin:watch <name>              rebuild on each save
  bun run plugin:new <name>                scaffold a new plugin`);
  process.exit(command === undefined ? 0 : 1);
}

const [command, name, flag] = process.argv.slice(2);

if (command === "new") {
  if (!name) printUsage();
  await scaffold(name);
  process.exit(0);
}

if (command === "build") {
  const minify = flag === "--minify" || name === "--minify";
  const target = flag === "--minify" || name === "--minify" ? undefined : name;
  const names = target ? [target] : await listPlugins();
  if (names.length === 0) {
    console.error("No TypeScript plugin found under plugins/.");
    process.exit(1);
  }
  let failed = false;
  for (const pluginName of names) {
    failed = !(await buildPlugin(pluginName, { minify })) || failed;
  }
  process.exit(failed ? 1 : 0);
}

if (command === "watch") {
  if (!name || name.startsWith("-")) printUsage();
  const dir = pluginDir(name);
  const entry = path.join(dir, "src", "index.tsx");
  if (!fs.existsSync(entry)) {
    console.error(`No plugin sources at plugins/${name}/src/index.tsx`);
    process.exit(1);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let building = false;
  let dirtyAgain = false;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      if (building) {
        dirtyAgain = true;
        return;
      }
      building = true;
      await buildPlugin(name);
      building = false;
      if (dirtyAgain) {
        dirtyAgain = false;
        schedule();
      }
    }, 150);
  };

  await buildPlugin(name);
  fs.watch(path.join(dir, "src"), { recursive: true }, schedule);
  // ui.json travels with the bundle: copy it again when it changes.
  fs.watch(path.join(dir, "ui.json"), schedule);
  console.log(`Watching plugins/${name}/ — press Ctrl+C to stop.`);
} else {
  printUsage();
}
