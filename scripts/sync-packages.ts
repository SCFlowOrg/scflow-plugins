/**
 * Copies packages of sibling repositories and the studio harness into this
 * workspace. Lovable reads this repository only, so the copies are committed.
 *
 *  - packages: the published files (as listed by `npm pack`) of the `scflow-core` repository (`core`,
 *    `format-js`, `core-plugin-core` and `scflow-core`, copied into packages/<name>/ without the devDependencies and
 *    scripts of their package.json.
 *  - harness: shell/, plugin-api, documents-core, the React bridge, tools/ and
 *    docs/, copied from templates/plugin-studio of scflow-framework.
 *
 * Copies are never edited by hand: every run replaces them.
 *
 * Usage: bun run sync:packages [--check] [--export] [--parent <dir>]
 *   --check         compare versions only, write nothing, exit 1 on a difference
 *   --export        run `bun run studio:export` in scflow-framework first
 *   --parent <dir>  folder holding the sibling repositories
 *                   (default: the parent folder of this workspace)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");

interface PackageSource {
  /** Sibling repository holding the package. */
  repo: string;
  /** Package folder inside that repository. */
  dir: string;
  /** Destination folder inside this workspace. */
  dest: string;
  /** Published files that must exist, besides dist/. */
  required: string[];
}

const PACKAGES: PackageSource[] = [
  { repo: "scflow-core", dir: "packages/core", dest: "packages/core", required: ["docs/mcl.md"] },
  { repo: "scflow-core", dir: "packages/format-js", dest: "packages/format-js", required: [] },
  {
    repo: "scflow-core",
    dir: "packages/core-plugin-core",
    dest: "packages/core-plugin-core",
    required: ["docs/business-model.md"],
  },
  { repo: "scflow-core", dir: "packages/scflow-core", dest: "packages/scflow-core", required: [] },
];

const HARNESS = {
  repo: "scflow-framework",
  dir: "templates/plugin-studio",
  /** Folders replaced as a whole; `plugins/` and other packages stay untouched. */
  folders: [
    "shell",
    "packages/plugin-api",
    "packages/documents-core",
    "plugins/_runtime",
    "tools",
    "docs",
  ],
  /** The template has no version of its own: plugin-api identifies it. */
  versionFile: "packages/plugin-api/package.json",
};

const KNOWN_OPTIONS = ["--check", "--export", "--parent"];

function fail(message: string): never {
  console.error(`sync-packages: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
for (const arg of args) {
  if (arg.startsWith("--") && !KNOWN_OPTIONS.includes(arg)) fail(`unknown option ${arg}`);
}
const check = args.includes("--check");
const runExport = args.includes("--export");
const parentIndex = args.indexOf("--parent");
const parent = path.resolve(
  parentIndex >= 0 ? (args[parentIndex + 1] ?? fail("--parent needs a folder")) : path.join(ROOT, ".."),
);

function readVersion(file: string): string | null {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")).version ?? null;
}

function run(command: string, commandArgs: string[], cwd: string, inherit = false): string {
  const result = spawnSync(command, commandArgs, {
    cwd,
    encoding: "utf8",
    shell: true,
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    fail(`\`${command} ${commandArgs.join(" ")}\` failed in ${cwd}\n${result.stderr ?? ""}`);
  }
  return result.stdout ?? "";
}

/** Guards every removal: only paths inside this workspace are ever deleted. */
function assertInsideRoot(target: string): void {
  const relative = path.relative(ROOT, target);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
    fail(`refusing to write outside the workspace: ${target}`);
  }
}

/**
 * Lists the files `bun pm pack` would publish (lines `packed <size> <path>`).
 * When bun's output cannot be parsed, the list is computed from package.json
 * `files` or the ignore files instead.
 */
function listPublishedFiles(sourceDir: string): string[] {
  const result = spawnSync("bun", ["pm", "pack", "--dry-run", "--ignore-scripts"], {
    cwd: sourceDir,
    encoding: "utf8",
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const output = result.stdout ?? "";
  if (result.status === 0) {
    const files = output
      .split(/\r?\n/)
      .map((line) => /^\s*packed\s+\S+\s+(.+?)\s*$/.exec(line)?.[1])
      .filter((file): file is string => !!file);
    if (files.length > 0) return files;
  }
  console.warn(
    `sync-packages: bun pm pack --dry-run unusable in ${sourceDir} (exit ${result.status}); ` +
      `listing files from package.json.\n  stdout: ${output.slice(0, 300).trim()}\n  stderr: ${(result.stderr ?? "").slice(0, 300).trim()}`,
  );
  return listFilesWithoutNpm(sourceDir);
}

/** Extracts the file list from `npm pack --json`, tolerating text around the JSON. */
function parsePackOutput(output: string): string[] | null {
  for (let start = output.indexOf("["); start !== -1; start = output.indexOf("[", start + 1)) {
    for (let end = output.lastIndexOf("]"); end > start; end = output.lastIndexOf("]", end - 1)) {
      try {
        const data = JSON.parse(output.slice(start, end + 1));
        const files = Array.isArray(data) ? data[0]?.files : undefined;
        if (Array.isArray(files)) return files.map((file: { path: string }) => file.path);
      } catch {
        // Try a shorter slice.
      }
    }
  }
  return null;
}

/** Recursively lists every file under `dir`, relative to `base`, with `/` separators. */
function walk(base: string, dir: string, skip: (relative: string, isDir: boolean) => boolean): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const relative = path.relative(base, full).split(path.sep).join("/");
    if (skip(relative, entry.isDirectory())) continue;
    if (entry.isDirectory()) out.push(...walk(base, full, skip));
    else if (entry.isFile()) out.push(relative);
  }
  return out;
}

/** Converts a simple ignore pattern (as in .npmignore/.gitignore) into a matcher. */
function ignoreMatcher(pattern: string): (relative: string, isDir: boolean) => boolean {
  const dirOnly = pattern.endsWith("/");
  let body = dirOnly ? pattern.slice(0, -1) : pattern;
  const anchored = body.startsWith("/") || body.includes("/");
  body = body.replace(/^\//, "");
  const source = body
    .split("")
    .map((char) => (char === "*" ? "[^/]*" : char === "?" ? "[^/]" : char.replace(/[.+^${}()|[\]\\]/g, "\\$&")))
    .join("");
  const regex = new RegExp(anchored ? `^${source}$` : `(^|/)${source}$`);
  return (relative, isDir) => (!dirOnly || isDir) && regex.test(relative);
}

/** Approximates npm's file selection: `files` when declared, ignore files otherwise. */
function listFilesWithoutNpm(sourceDir: string): string[] {
  const always = new Set(["node_modules", ".git"]);
  const pkg = JSON.parse(fs.readFileSync(path.join(sourceDir, "package.json"), "utf8"));
  const extras = fs
    .readdirSync(sourceDir)
    .filter((name) => /^(package\.json|readme|license|licence|changelog)(\..*)?$/i.test(name));
  if (Array.isArray(pkg.files)) {
    const files = new Set<string>(extras);
    for (const entry of pkg.files as string[]) {
      const target = path.join(sourceDir, entry);
      if (!fs.existsSync(target)) continue;
      if (fs.statSync(target).isDirectory()) {
        for (const file of walk(sourceDir, target, (rel) => always.has(path.posix.basename(rel)))) files.add(file);
      } else files.add(entry.split(path.sep).join("/"));
    }
    return [...files].sort();
  }
  const ignoreFile = [".npmignore", ".gitignore"]
    .map((name) => path.join(sourceDir, name))
    .find((file) => fs.existsSync(file));
  const matchers = (ignoreFile ? fs.readFileSync(ignoreFile, "utf8").split(/\r?\n/) : [])
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("!"))
    .map(ignoreMatcher);
  return walk(sourceDir, sourceDir, (relative, isDir) => {
    const name = path.posix.basename(relative);
    if (always.has(name) || /^\.(DS_Store|npmrc)$/.test(name) || name.endsWith(".tgz")) return true;
    // dist/ is what the package exists for: never drop it because of a .gitignore.
    if (relative === "dist" || relative.startsWith("dist/")) return false;
    return matchers.some((match) => match(relative, isDir));
  }).sort();
}

function report(label: string, before: string | null, after: string | null): boolean {
  const differs = before !== after;
  if (before === null) console.log(`${label}: new (${after})`);
  else if (differs) console.log(`${label}: ${before} -> ${after}`);
  else console.log(`${label}: version unchanged (${after}) — files are still recopied`);
  return differs;
}

/**
 * A workspace member would install its devDependencies and could run its scripts for nothing.
 * Local `file:`/`link:` specs point into the source repo layout and break `bun install` here:
 * they become `workspace:*` (the synced copy).
 */
function stripDevelopmentFields(packageJson: string): void {
  const content = JSON.parse(fs.readFileSync(packageJson, "utf8"));
  delete content.devDependencies;
  delete content.scripts;
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    const deps = content[field] as Record<string, string> | undefined;
    if (!deps) continue;
    for (const [name, spec] of Object.entries(deps)) {
      if (/^(file|link):/.test(spec)) deps[name] = "workspace:*";
    }
  }
  fs.writeFileSync(packageJson, `${JSON.stringify(content, null, 2)}\n`);
}

function syncPackage(source: PackageSource): boolean {
  const sourceDir = path.join(parent, source.repo, source.dir);
  const destDir = path.join(ROOT, source.dest);
  assertInsideRoot(destDir);
  if (!fs.existsSync(path.join(sourceDir, "package.json"))) fail(`${sourceDir} is not a package`);
  if (!fs.existsSync(path.join(sourceDir, "dist"))) {
    fail(`${source.dir} has no dist/: build it in ${source.repo} first`);
  }

  const differs = report(
    source.dest,
    readVersion(path.join(destDir, "package.json")),
    readVersion(path.join(sourceDir, "package.json")),
  );
  if (check) return differs;

  const files = listPublishedFiles(sourceDir);
  if (!files.some((file) => file.startsWith("dist/"))) fail(`${source.dir} publishes no dist/ file`);
  for (const required of source.required) {
    if (!files.includes(required)) fail(`${source.dir} does not publish ${required}`);
  }
  for (const file of files) {
    if (!fs.existsSync(path.join(sourceDir, file))) fail(`${source.dir}: listed file ${file} is missing`);
  }

  // Always copy, even when the version is unchanged: the source may have been
  // rebuilt without a version bump.
  fs.rmSync(destDir, { recursive: true, force: true });
  for (const file of files) {
    const to = path.join(destDir, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(sourceDir, file), to);
  }
  stripDevelopmentFields(path.join(destDir, "package.json"));
  console.log(`${source.dest}: copied ${files.length} files`);
  return differs;
}

function syncHarness(): boolean {
  const frameworkDir = path.join(parent, HARNESS.repo);
  if (runExport && !check) run("bun", ["run", "studio:export"], frameworkDir, true);

  const templateDir = path.join(frameworkDir, HARNESS.dir);
  for (const folder of HARNESS.folders) {
    if (!fs.existsSync(path.join(templateDir, folder))) {
      fail(`${HARNESS.dir}/${folder} not found: run with --export first`);
    }
  }

  const differs = report(
    "harness (plugin-api)",
    readVersion(path.join(ROOT, HARNESS.versionFile)),
    readVersion(path.join(templateDir, HARNESS.versionFile)),
  );
  if (check) return differs;

  for (const folder of HARNESS.folders) {
    const destDir = path.join(ROOT, folder);
    assertInsideRoot(destDir);
    fs.rmSync(destDir, { recursive: true, force: true });
    fs.cpSync(path.join(templateDir, folder), destDir, {
      recursive: true,
      filter: (source) => path.basename(source) !== "node_modules",
    });
  }
  return differs;
}

let differs = false;
for (const source of PACKAGES) differs = syncPackage(source) || differs;
differs = syncHarness() || differs;

if (check) {
  if (differs) fail("copies are out of date: run `bun run sync:packages`");
  console.log("all copies are up to date");
} else {
  console.log("done: run `bun install` when dependencies changed");
}
