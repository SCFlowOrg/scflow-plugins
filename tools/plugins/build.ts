/**
 * The shell's shared plugin builder.
 *
 * Every TypeScript/JSX plugin is bundled the same way:
 *  - entry point  plugins/<name>/src/index.tsx
 *  - output       public/plugins/<name>/index.js (+ ui.json copied next to it)
 *  - React is NEVER bundled: every `react` / `react/jsx-runtime` import —
 *    including inside dependencies like lucide-react — is redirected to the
 *    shared bridge in plugins/_runtime, so the bundle reuses the shell's
 *    React instance. Plugin authors never think about it.
 */
import path from "node:path";
import type { BunPlugin } from "bun";

export const PROJECT_ROOT = path.resolve(import.meta.dir, "..", "..");
const RUNTIME_DIR = path.join(PROJECT_ROOT, "plugins", "_runtime");

/**
 * Bun's bundler treats backslash-separated Windows paths as opaque strings
 * and derives the wrong root directory from them (paths like
 * `…\src\index.tsx\src`). Always hand it forward-slash paths.
 */
function toBunPath(p: string): string {
  return p.replace(/\\/g, "/");
}

/**
 * Redirect React imports to the host bridge (plugins/_runtime).
 *
 * The paths stay native: a relative import of the bridge resolves to a native
 * path, and Bun keys its modules by the path string, so a forward-slash path
 * on Windows would bundle the bridge twice.
 */
const hostReact: BunPlugin = {
  name: "host-react",
  setup(build) {
    build.onResolve({ filter: /^react$/ }, () => ({
      path: path.join(RUNTIME_DIR, "react.ts"),
    }));
    build.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, () => ({
      path: path.join(RUNTIME_DIR, "jsx-runtime.ts"),
    }));
  },
};

export function pluginDir(name: string): string {
  return path.join(PROJECT_ROOT, "plugins", name);
}

// ---- shared packages ------------------------------------------------------

/** Optional plugin configuration, read from plugins/<name>/plugin.json. */
export interface PluginConfig {
  /**
   * Packages this plugin must NOT bundle: their imports (including imports
   * made inside other bundled packages) are rewritten to a lazy bridge that
   * reads the instance registered by the owner plugin's
   * `ctx.providePackage(name, …)`.
   */
  shared?: string[];
}

export async function readPluginConfig(name: string): Promise<PluginConfig> {
  const file = Bun.file(path.join(pluginDir(name), "plugin.json"));
  if (!(await file.exists())) return {};
  return (await file.json()) as PluginConfig;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Directory holding a package's sources: packages/<name>/ (scope stripped). */
function packageDir(packageName: string): string {
  const bare = packageName.replace(/^@[^/]+\//, "");
  return path.join(PROJECT_ROOT, "packages", bare);
}

/** Exported names of a package entry point (functions, types, classes). */
async function packageExports(packageName: string): Promise<string[]> {
  const entry = Bun.file(path.join(packageDir(packageName), "index.ts"));
  if (!(await entry.exists())) {
    throw new Error(`Shared package "${packageName}" not found in packages/`);
  }
  const scan = new Bun.Transpiler({ loader: "ts" }).scan(await entry.text());
  return scan.exports ?? [];
}

/**
 * Generate the bridge module that replaces a shared package in the bundle:
 * each export becomes a lazy forward to the instance the owner plugin
 * registered with ctx.providePackage. Convention: shared packages export
 * functions and types only (values would be captured too early).
 */
async function sharedBridgeSource(packageName: string): Promise<string> {
  const exports = await packageExports(packageName);
  const runtime = toBunPath(path.join(RUNTIME_DIR, "shared.ts"));
  const lines = [
    `import { getSharedPackage } from ${JSON.stringify(runtime)};`,
    `const impl = () => getSharedPackage(${JSON.stringify(packageName)}) as any;`,
  ];
  for (const name of exports) {
    if (name === "default") {
      throw new Error(
        `Shared package "${packageName}" must not have a default export`,
      );
    }
    lines.push(
      `export const ${name} = (...args: unknown[]) => impl().${name}(...args);`,
    );
  }
  return lines.join("\n");
}

/** Rewrite imports of shared packages to their lazy bridge. */
function sharedPackages(shared: string[]): BunPlugin {
  const filter = new RegExp(`^(${shared.map(escapeRegExp).join("|")})$`);
  return {
    name: "shared-packages",
    setup(build) {
      build.onResolve({ filter }, (args) => ({
        path: args.path,
        namespace: "shared-package",
      }));
      build.onLoad({ filter: /.*/, namespace: "shared-package" }, (args) =>
        sharedBridgeSource(args.path).then((contents) => ({
          contents,
          loader: "ts" as const,
        })),
      );
    },
  };
}

/** Every plugin directory (excluding shared helpers like _runtime). */
export async function listPlugins(): Promise<string[]> {
  const names: string[] = [];
  const glob = new Bun.Glob("*/src/index.tsx");
  for await (const match of glob.scan({
    cwd: path.join(PROJECT_ROOT, "plugins"),
    onlyFiles: true,
  })) {
    // Bun.Glob returns platform-native separators on Windows. Splitting only
    // on "/" made the whole "demo-shared-a\src\index.tsx" match become the
    // plugin name, which then produced an impossible "index.tsx\src" path.
    const [name] = match.split(/[\\/]/);
    if (name) names.push(name);
  }
  return names.sort();
}

export interface BuildOptions {
  minify?: boolean;
}

/** Copy plugin-authored Markdown files with their plugin-relative paths intact. */
export async function copyPluginSkills(dir: string, outdir: string): Promise<void> {
  for await (const match of new Bun.Glob("skills/**/*.md").scan({ cwd: dir, onlyFiles: true })) {
    const segments = match.split(/[\\/]/);
    await Bun.write(path.join(outdir, ...segments), Bun.file(path.join(dir, ...segments)));
  }
}

/** Build one plugin; returns false when the build failed (errors are logged). */
export async function buildPlugin(name: string, options: BuildOptions = {}): Promise<boolean> {
  const dir = pluginDir(name);
  const sourceDir = path.join(dir, "src");
  const outdir = path.join(PROJECT_ROOT, "public", "plugins", name);

  const config = await readPluginConfig(name);
  const shared = config.shared ?? [];

  // Bun 1.4.2 on Windows incorrectly combines `root` with entrypoint paths,
  // producing paths such as `…/index.tsx/src/index.tsx`. Run the build from
  // the plugin's source directory instead: the short `./index.tsx` entrypoint
  // leaves no drive letter or directory prefix for Bun to combine twice.
  const previousCwd = process.cwd();
  let result: Awaited<ReturnType<typeof Bun.build>>;
  try {
    process.chdir(sourceDir);
    result = await Bun.build({
      entrypoints: ["./index.tsx"],
      outdir: toBunPath(outdir),
      naming: "index.js",
      target: "browser",
      format: "esm",
      minify: options.minify ?? false,
      plugins: [hostReact, ...(shared.length ? [sharedPackages(shared)] : [])],
    });
  } finally {
    process.chdir(previousCwd);
  }

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    return false;
  }

  // The declarative interface travels next to the bundle: the plugin loads it
  // at startup with ctx.ui.load("ui.json"). Optional.
  const manifest = Bun.file(path.join(dir, "ui.json"));
  if (await manifest.exists()) {
    await Bun.write(path.join(outdir, "ui.json"), await manifest.text());
  }

  // Anything in plugins/<name>/resources/ is copied next to the bundle, so
  // ctx.resources.load*("data.json") finds it at runtime.
  const resources = new Bun.Glob("resources/**/*");
  for await (const match of resources.scan({ cwd: dir, onlyFiles: true })) {
    // Bun.Glob yields native separators on Windows; keep POSIX segments.
    const segments = match.split(/[\\/]/).slice(1);
    await Bun.write(
      path.join(outdir, ...segments),
      Bun.file(path.join(dir, "resources", ...segments)),
    );
  }

  // Skills keep their own authoring folder and are requested lazily by AI.
  await copyPluginSkills(dir, outdir);

  console.log(`Built public/plugins/${name}/index.js${options.minify ? " (minified)" : ""}`);
  return true;
}

/**
 * Output folders of public/plugins/ that no longer have a source plugin.
 * The build never deletes output, so a renamed or removed plugin would
 * otherwise keep being served and announced to the shell.
 */
export function orphanBundles(outputNames: readonly string[], sourceNames: readonly string[]): string[] {
  const sources = new Set(sourceNames);
  return outputNames.filter((name) => !sources.has(name)).sort();
}
