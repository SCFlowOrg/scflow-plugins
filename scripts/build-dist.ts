/**
 * Assembles the deployable static site in dist/: the pre-built shell, the
 * built plugins, and the /plugins/studio.json manifest the shell polls.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const DIST = path.join(ROOT, "dist");
const PLUGINS_OUT = path.join(ROOT, "public", "plugins");

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "shell"), DIST, { recursive: true });
fs.cpSync(PLUGINS_OUT, path.join(DIST, "plugins"), { recursive: true });

const manifest = fs
  .readdirSync(PLUGINS_OUT, { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(path.join(PLUGINS_OUT, e.name, "index.js")))
  .map((e) => ({
    name: e.name,
    url: `/plugins/${e.name}/index.js`,
    revision: String(fs.statSync(path.join(PLUGINS_OUT, e.name, "index.js")).mtimeMs),
  }));
fs.writeFileSync(path.join(DIST, "plugins", "studio.json"), JSON.stringify(manifest));
console.log(`dist/ ready with ${manifest.length} plugin(s)`);
