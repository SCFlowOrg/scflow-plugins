/**
 * What the studio server watches. A plugin's stamp is the newest source time of
 * its own folder and of `packages/`, the code plugins import: a bundle built
 * before a change there is stale.
 */
import fs from "node:fs";
import path from "node:path";

const WATCHED = /\.(ts|tsx|json|css|svg)$/;

function newestChange(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let newest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) newest = Math.max(newest, newestChange(full));
    else if (WATCHED.test(entry.name)) newest = Math.max(newest, fs.statSync(full).mtimeMs);
  }
  return newest;
}

export function pluginStamp(root: string, name: string): number {
  return Math.max(
    newestChange(path.join(root, "plugins", name)),
    newestChange(path.join(root, "packages")),
  );
}
