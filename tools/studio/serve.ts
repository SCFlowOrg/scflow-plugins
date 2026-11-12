/**
 * Plugin Studio dev server.
 *
 * Runs the real application (shell/, pre-built) on http://localhost:8080 and:
 *  - builds every plugin in plugins/ into public/plugins/,
 *  - rebuilds a plugin whenever one of its files is saved,
 *  - serves /plugins/studio.json, the list the shell polls to install and
 *    hot-reload the plugins of this workspace.
 *
 * Start with:  bun run dev
 */
import fs from "node:fs";
import path from "node:path";
import { buildPlugin, listPlugins, orphanBundles } from "../plugins/build";

const ROOT = path.resolve(import.meta.dir, "..", "..");
const SHELL_DIR = path.join(ROOT, "shell");
const PLUGINS_SRC = path.join(ROOT, "plugins");
const PLUGINS_OUT = path.join(ROOT, "public", "plugins");
const PORT = Number(process.env["PORT"] ?? 8080);

if (!fs.existsSync(path.join(SHELL_DIR, "index.html"))) {
  console.error(
    "Missing shell/index.html — copy the shell/ folder exported by the app " +
      "framework (`bun run studio:export`) into this workspace.",
  );
  process.exit(1);
}

// ---- plugin builds --------------------------------------------------------

const names = await listPlugins();
if (names.length === 0) console.warn("No plugin found under plugins/.");
for (const name of names) await buildPlugin(name);

// Remove output folders whose source is gone (renamed, deleted, older
// template): public/plugins/ is gitignored, so leftovers are invisible.
if (fs.existsSync(PLUGINS_OUT)) {
  const outputs = fs
    .readdirSync(PLUGINS_OUT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  for (const orphan of orphanBundles(outputs, names)) {
    console.warn(`Removing public/plugins/${orphan}/: no source in plugins/${orphan}/.`);
    fs.rmSync(path.join(PLUGINS_OUT, orphan), { recursive: true, force: true });
  }
}

/**
 * Watch every plugin folder by polling the newest source timestamp: simpler and
 * far more reliable across platforms than recursive filesystem events.
 */
const WATCHED = /\.(ts|tsx|json|css|svg)$/;

function newestChange(dir: string): number {
  let newest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) newest = Math.max(newest, newestChange(full));
    else if (WATCHED.test(entry.name)) newest = Math.max(newest, fs.statSync(full).mtimeMs);
  }
  return newest;
}

const stamps = new Map<string, number>();
for (const name of names) stamps.set(name, newestChange(path.join(PLUGINS_SRC, name)));

let building = false;
setInterval(async () => {
  if (building) return;
  building = true;
  try {
    for (const name of await listPlugins()) {
      const stamp = newestChange(path.join(PLUGINS_SRC, name));
      if (stamps.get(name) === stamp) continue;
      stamps.set(name, stamp);
      await buildPlugin(name);
    }
  } catch (error) {
    console.error("Plugin rebuild failed:", error);
  } finally {
    building = false;
  }
}, 500);

// ---- http -----------------------------------------------------------------

/**
 * What the shell polls: one entry per source plugin in plugins/ that has a
 * bundle, revision = bundle mtime. Output folders without a source are never
 * announced.
 */
async function studioManifest() {
  return (await listPlugins())
    .map((name) => {
      const bundle = path.join(PLUGINS_OUT, name, "index.js");
      if (!fs.existsSync(bundle)) return null;
      return {
        name,
        url: `/plugins/${name}/index.js`,
        revision: String(fs.statSync(bundle).mtimeMs),
      };
    })
    .filter((entry) => entry !== null);
}

const NO_CACHE = { "cache-control": "no-store" };

function fileResponse(file: string): Response | undefined {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return undefined;
  return new Response(Bun.file(file), { headers: NO_CACHE });
}

Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(request) {
    const { pathname } = new URL(request.url);

    if (pathname === "/plugins/studio.json") {
      return Response.json(await studioManifest(), { headers: NO_CACHE });
    }

    if (pathname.startsWith("/plugins/")) {
      const target = path.join(PLUGINS_OUT, pathname.slice("/plugins/".length));
      return (
        fileResponse(target) ?? new Response("Plugin file not found", { status: 404 })
      );
    }

    const asset = path.join(SHELL_DIR, pathname === "/" ? "index.html" : pathname.slice(1));
    // Single-page app: unknown paths fall back to index.html.
    return fileResponse(asset) ?? fileResponse(path.join(SHELL_DIR, "index.html"))!;
  },
});

console.log(`Plugin Studio running on http://localhost:${PORT}`);
console.log(`Watching plugins/ — ${names.length} plugin(s) loaded.`);
