/**
 * Copies packages of sibling repositories and the studio harness into this
 * workspace. Lovable reads this repository only, so the copies are committed.
 *
 *  - packages: the published files (as listed by `npm pack`) of `core`,
 *    `format-js`, `core-plugin-core` and `scflow-core`, copied into packages/<name>/ without the devDependencies and
 *    scripts of their package.json.
 *  - harness: shell/, plugin-api, documents-core, the React bridge, tools/ and
 *    docs/, copied from templates/plugin-studio of scflow-app-framework.
 *
 * Copies are never edited by hand: every run replaces them.
 *
 * Usage: bun run sync:packages [--check] [--export] [--parent <dir>]
 *   --check         compare versions only, write nothing, exit 1 on a difference
 *   --export        run `bun run studio:export` in scflow-app-framework first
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
  { repo: "core", dir: "packages/core", dest: "packages/core", required: ["docs/mcl.md"] },
  { repo: "core", dir: "packages/format-js", dest: "packages/format-js", required: [] },
  {
    repo: "core",
    dir: "packages/core-plugin-core",
    dest: "packages/core-plugin-core",
    required: ["docs/business-model.md"],
  },
  { repo: "core", dir: "packages/scflow-core", dest: "packages/scflow-core", required: [] },
];

const HARNESS = {
  repo: "scflow-app-framework",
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

function listPublishedFiles(sourceDir: string): string[] {
  const output = run("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], sourceDir);
  const start = output.indexOf("[");
  if (start === -1) {
    fail(`npm pack --dry-run produced no JSON in ${sourceDir}:\n${output}`);
  }
  const end = output.lastIndexOf("]");
  if (end <= start) {
    fail(`unexpected npm pack --dry-run output in ${sourceDir}:\n${output}`);
  }
  const [entry] = JSON.parse(output.slice(start, end + 1));
  return entry.files.map((file: { path: string }) => file.path);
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
