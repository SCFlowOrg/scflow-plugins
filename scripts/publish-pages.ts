/**
 * Adds one release of the plugins to the GitHub Pages site of this repository.
 *
 *   bun run scripts/publish-pages.ts --version 0.1.3 --site <gh-pages checkout>
 *
 * Run after `bun run build`. It copies public/plugins/<id>/ of every plugin of
 * registry.yaml into <site>/v<version>/<id>/, then rewrites <site>/index.json
 * (the registry format of the framework's plugin manager), CNAME and .nojekyll.
 * A published folder is never changed: the run fails if v<version>/ exists.
 *
 * Each v<version>/<id>/ also gets files.json, the sorted list of its files
 * relative to that folder, so a desktop build can copy the whole plugin.
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as yaml from "js-yaml";

const ROOT = path.resolve(import.meta.dir, "..");
export const DOMAIN = "plugins.supplychainflow.org";
const HOMEPAGE = "https://github.com/SCFlowOrg/scflow-plugins";
const AUTHOR = "SCFlowOrg";

type Text = string | Record<string, string>;
export type RegistrySource = {
  name?: Text;
  plugins: { id: string; name?: Text; description?: Text }[];
};

/** The lowest version a dependency range accepts: `^0.2.18` → `0.2.18`. */
export function minimumVersion(range: string): string {
  const match = range.match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/);
  if (!match) throw new Error(`No version in dependency range "${range}"`);
  return match[0];
}

/** The `version` field of a plugin's PluginDefinition. */
export function sourceVersion(indexSource: string): string | undefined {
  return indexSource.match(/^\s*version:\s*"([^"]+)"/m)?.[1];
}

/** The registry file for one release, with entries relative to it. */
export function buildRegistry(source: RegistrySource, version: string, minPluginApi: string) {
  return {
    version: 1,
    ...(source.name ? { name: source.name } : {}),
    plugins: source.plugins.map((plugin) => ({
      id: plugin.id,
      ...(plugin.name ? { name: plugin.name } : {}),
      ...(plugin.description ? { description: plugin.description } : {}),
      author: AUTHOR,
      version,
      minPluginApi,
      entry: `v${version}/${plugin.id}/index.js`,
      homepage: HOMEPAGE,
    })),
  };
}

export const FILE_LIST = "files.json";

/** Every file under `dir`, as sorted POSIX paths relative to it, files.json excluded. */
export function listFiles(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true, withFileTypes: true }) as fs.Dirent[])
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((file) => file !== FILE_LIST)
    .sort();
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function main(): void {
  const { values } = parseArgs({ options: { version: { type: "string" }, site: { type: "string" } } });
  const version = values.version?.replace(/^plugins-v/, "");
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) fail("--version x.y.z is required");
  if (!values.site) fail("--site <dir> is required");
  const site = path.resolve(values.site);

  const source = yaml.load(fs.readFileSync(path.join(ROOT, "registry.yaml"), "utf8")) as RegistrySource;
  if (!Array.isArray(source?.plugins) || source.plugins.length === 0) fail("registry.yaml lists no plugins");

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const minPluginApi = minimumVersion(pkg.dependencies["@scfloworg/plugin-api"]);

  for (const { id } of source.plugins) {
    const declared = sourceVersion(fs.readFileSync(path.join(ROOT, "plugins", id, "src", "index.tsx"), "utf8"));
    if (declared !== version) fail(`Plugin ${id} declares version ${declared}, the tag says ${version}`);
    if (!fs.existsSync(path.join(ROOT, "public", "plugins", id, "index.js"))) {
      fail(`public/plugins/${id}/index.js is missing: run bun run build first`);
    }
  }

  const release = path.join(site, `v${version}`);
  if (fs.existsSync(release)) fail(`v${version}/ is already published and is never changed`);

  for (const { id } of source.plugins) {
    const target = path.join(release, id);
    fs.cpSync(path.join(ROOT, "public", "plugins", id), target, { recursive: true });
    fs.writeFileSync(path.join(target, FILE_LIST), JSON.stringify(listFiles(target), null, 2) + "\n");
  }
  const registry = buildRegistry(source, version, minPluginApi);
  fs.writeFileSync(path.join(site, "index.json"), JSON.stringify(registry, null, 2) + "\n");
  fs.writeFileSync(path.join(site, "CNAME"), DOMAIN + "\n");
  fs.writeFileSync(path.join(site, ".nojekyll"), "");
  console.log(`Published ${source.plugins.map((p) => p.id).join(", ")} to v${version}/`);
}

if (import.meta.main) main();
