/**
 * Documents of `core-plugin` over an environment and a browser workspace: one
 * dataset per document, the phases of the framework transaction, and a filtered
 * `MclAccess`. No kernel, no React.
 *
 * The framework owns undo and needs the delta of each transaction, so the phases
 * run on the dataset of the document, which gives it. The workspace creates,
 * opens and saves the documents.
 */
import { languagesOf, moduleDigest, type MclAccess, type ModuleManifest, type TextSearch, type TextSearchResult } from "@scfloworg/core";
import { flattenFacets } from "./facets";
import { explainRefusal, type RunStep } from "./refusals";
import { keepExported, keepSheets } from "./spreadsheetScope";
import type { RoutingManifest } from "./routing";
import type { DocsCatalogue } from "@scfloworg/docs";
import { exportSheets, importSheets, type ExportOptions, type ExportResult, type ImportReport, type Sheet } from "@scfloworg/spreadsheet";
import { createEnvironment } from "@scfloworg/environment/browser";
import { createSectionsFormat } from "@scfloworg/format-file/browser";
import { createSectionsWorkspace } from "@scfloworg/workspace/browser";

type Workspace = ReturnType<typeof createSectionsWorkspace>;
type Doc = Awaited<ReturnType<Workspace["open"]>>;
type Environment = ReturnType<typeof createEnvironment>;
export type ModuleDefinition = Parameters<Environment["modules"]["install"]>[0];
type Command = Parameters<MclAccess["runCommand"]>[1];
type CommandResult = Awaited<ReturnType<MclAccess["runCommand"]>>;

export class DocumentRuntimeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export interface DocumentEnvelope {
  type: string;
  title: string;
  /** Ordered languages of a new document, the first being the source language. */
  languages?: readonly string[];
}

/** A model action of the host, until the module that owns it declares it. */
export interface HostAction {
  id: string;
  title: string;
  kind?: "read" | "action";
  /** Tables and forms run this action too, instead of the declared one alone (`runDeclaredAction`). */
  followsEdits?: boolean;
  execute(mcl: MclAccess, locator: string, params: Record<string, unknown>, context?: HostActionContext): Promise<unknown> | unknown;
}

/**
 * What a host action may ask of the transaction it runs in. In a transaction of the framework (an event
 * handler, an AI batch), `atEnd` registers work to do once, when the transaction is prepared, so a batch of
 * steps shows its result in one pass instead of one per step.
 */
export interface HostActionContext {
  /** The action runs inside a transaction of the framework, which prepares it before the commit. */
  inFramework: boolean;
  /** An assistant asked for the action (`runStep`). */
  assistant: boolean;
  /**
   * Runs `task` just before the transaction is prepared, or before the next action that is not a host
   * action reads the document. Returns `true` when the key was not registered yet in this transaction, so
   * the caller records what it needs (the state before its first step) exactly once. Always `false`,
   * and `task` never runs, outside a transaction of the framework: the caller does its work at once.
   */
  atEnd(key: string, task: () => Promise<void>): boolean;
}

/**
 * What a plugin adds around an import: it runs `importing` (which writes the rows) and may read the model
 * before and write after, in the same transaction, so one undo takes everything back. It runs only for an
 * import that writes and was asked to (`place`), never for a preview. An error it throws refuses the import.
 */
export type ImportFollowUp = ((
  context: { docId: string; locator: string; mcl: MclAccess },
  importing: () => Promise<ImportReport>,
) => Promise<ImportReport>) & {
  /** Whether the preview of an import should propose this follow-up first; it does when absent. Writes nothing. */
  suggested?: (context: { docId: string; locator: string; mcl: MclAccess }) => Promise<boolean>;
};

/** A module as a conversion needs it, its digest computed ahead. */
export interface InstalledManifest {
  manifest: ModuleManifest;
  digest: string;
}

/** What opening a document found. */
export interface OpeningReport {
  /** Instances that break a declared rule: the document is then read only. */
  violations: { rule: string; schema: string; key: string; message?: string }[];
  /** Why an upgrade was refused, when it was and no rule says so. */
  refusal?: string;
  /** Modules that moved to another major version on open. */
  major: { module: string; from: string; to: string }[];
}

/** The access to documents; a helper reaches the actions of a document through `runAction`. */
export interface DocumentAccess extends MclAccess {
  runAction(locator: string, id: string, params: unknown): Promise<unknown>;
  searchText(locator: string, search: TextSearch): Promise<TextSearchResult>;
}

const VERSION_FIELDS = ["model_major_version", "model_minor_version", "data_major_version", "data_minor_version"] as const;
/** The version a file written before modules is converted to, so that it upgrades, and is checked, on open. */
const BEFORE_MODULES = "0.0.0";
const REFUSED_UPGRADES = new Set(["rule_violation", "incompatible_upgrade"]);
const majorOf = (version: string) => version.split(".")[0];
const OWN_SECTIONS = ["modules", "model", "data"];
const isQuery = (command: Command) => (command as { kind?: unknown }).kind === "query" || "query" in (command as object);

/** An access that takes the short names of views, for the generic tables and forms only. */
export function qualifyingAccess<T extends MclAccess>(mcl: T, qualify: (name: string) => string): T {
  const named = <C>(command: C): C => {
    const schema = (command as { schema?: unknown }).schema;
    return typeof schema === "string" ? { ...command, schema: qualify(schema) } : command;
  };
  return { ...mcl, runCommand: (locator: string, command: Command) => mcl.runCommand(locator, named(command)) };
}

/** A kind of document of a business plugin, stored as one dataset that uses `modules`. */
export interface CoreDocumentType {
  id: string;
  title: string;
  modules: string[];
  extensions?: string[];
  defaultExtension?: () => string;
  defaultViews?: string[];
  /** Converts the content of a file written before modules. */
  convertData?: (data: unknown) => Record<string, unknown>;
  onCreate?: (docId: string, mcl: MclAccess, locator: string) => Promise<void> | void;
}

/** A skill of the installed modules, as the `ai` plugin lists it: never its body. */
export interface ModuleSkill {
  id: string;
  title: string;
  description: string;
  uses: string[];
}

/** What takes a skill catalogue: the `ai` plugin (`AiApi.registerSkillCatalog`), typed without the kernel. */
export interface SkillCatalogHost {
  registerSkillCatalog(pluginId: string, catalog: { skills: ModuleSkill[]; load(id: string): Promise<string> }): () => void;
}

/** What takes a documentation catalogue: the `ai` plugin (`AiApi.registerDocsCatalog`), typed without the kernel. */
export interface DocsCatalogHost {
  registerDocsCatalog(pluginId: string, catalogue: () => Promise<DocsCatalogue>): () => void;
}

/** What takes a state provider of the AI traces: the `ai` plugin (`AiApi.registerStateProvider`), typed without the kernel. */
export interface StateProviderHost<P = never> {
  registerStateProvider?(pluginId: string, provider: P): () => void;
}

/** The contract of `core-plugin`, as a business plugin sees it through `ctx.useApi("core-plugin")`. */
export interface CorePluginApi {
  mcl: DocumentAccess;
  /** The records of `context.selection` (ids, `docId`, `schema`), as the generated property forms read them. */
  selectedRows: { get(context: unknown): Array<Record<string, unknown>>; subscribe(listener: () => void): () => void };
  locatorOf(docId: string): string;
  isOpen(docId: string): boolean;
  isReadOnly(docId: string): boolean;
  /** Refuses every later edit of a property from a table or a panel: its value is set at creation only. */
  freezeProperty(schema: string, key: string, reason: string): void;
  /** The modules of an open document; `undefined` when it is not open. */
  modulesOf(docId: string): readonly string[] | undefined;
  /**
   * The guidelines of the modules of an open document: the rules an assistant follows to model with them, those
   * of a module after those of its dependencies; `[]` when it is not open.
   */
  guidelines(docId: string): Promise<string[]>;
  onChange(docId: string | null, listener: (docId: string) => void): () => void;
  /** Ordered languages of an open document, the first being the source language; `[]` when not stated or not open. */
  languagesOf(docId: string): readonly string[];
  /** Replaces the languages of a document, as one undo step or inside the open transaction. */
  setLanguages(docId: string, languages: readonly string[]): Promise<void>;
  /**
   * Installs modules at start-up; `crudHidden` keeps the generated CRUD of presentation schemas internal;
   * `notExported` lists modules (`scflow:graph`) kept out of spreadsheets: no sheet for their schemas, no
   * column for the properties they add to others.
   */
  installModules(pluginId: string, modules: readonly ModuleDefinition[], options?: { crudHidden?: string[]; notExported?: string[] }): Promise<void>;
  installedManifests(): Promise<readonly InstalledManifest[]>;
  /** The manifests a file from before modules embeds once converted. */
  convertibleManifests(): Promise<readonly InstalledManifest[]>;
  registerDocumentType(type: CoreDocumentType): () => void;
  ensureModule(docId: string, key: string): Promise<string[]>;
  registerModelActions(actions: readonly (HostAction & Record<string, unknown>)[]): void;
  /** The actions the host adds to those of the modules, or wraps. */
  getModelActions(): readonly HostAction[];
  /**
   * Hands the skills of the installed modules and their loader to `host`, the
   * `ai` plugin, under the id `core-plugin`, and again each time modules are
   * installed. The framework depends on no environment, and `core-plugin` does
   * not depend on `ai`: the plugin that holds both connects them. Returns the
   * removal; the deactivation of `core-plugin` removes it too.
   */
  offerSkills(host: SkillCatalogHost): () => void;
  /**
   * Hands `host`, the `ai` plugin, the documentation catalogue of the
   * application under the id `core-plugin`: the topics of the installed modules
   * (never those that come only with a dataset) beside those the framework and
   * the plugins declare. An assistant reads them when it opts in with
   * `useDocs`; the audience it asks for filters them. Returns the removal; the
   * deactivation of `core-plugin` removes it too.
   */
  offerDocs(host: DocsCatalogHost): () => void;
  /**
   * Hands `host`, the `ai` plugin, the state of the open documents, which an AI
   * trace records and a replay puts back. Returns the removal; the
   * deactivation of `core-plugin` removes it too.
   */
  offerState<P>(host: StateProviderHost<P>): () => void;
  /**
   * Lets a business plugin act around a spreadsheet import, such as showing what it created in a graph. The
   * user chooses it in the preview. Returns the removal.
   */
  registerImportFollowUp(followUp: ImportFollowUp): () => void;
  /** Whether a plugin registered an import follow-up, so the preview offers it. */
  hasImportFollowUp(): boolean;
  /** Whether that offer is the one proposed first, for this document. */
  suggestsImportFollowUp(docId: string): Promise<boolean>;
  runModelAction<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>): Promise<T>;
  runOutsideHistory<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>): Promise<T | undefined>;
}

export function createDocumentRuntime() {
  const file = createSectionsFormat();
  const environment = createEnvironment({ formats: [file] });
  const workspace = createSectionsWorkspace({ environment, file });
  const documents = new Map<string, Doc>();
  const byLocator = new Map<string, string>();
  const transactions = new Set<string>();
  const listeners = new Map<string | null, Set<(docId: string) => void>>();
  const hostActions = new Map<string, HostAction>();
  const importFollowUps = new Set<ImportFollowUp>();
  /** Work registered with `atEnd`, by document and key, for the transaction in progress. */
  const endTasks = new Map<string, Map<string, () => Promise<void>>>();
  const qualified = new Map<string, string>();
  const manifests: InstalledManifest[] = [];
  const facetNamespaces = new Set<string>();
  /** Namespaces of the modules kept out of spreadsheets. */
  const notExported = new Set<string>();
  const reports = new Map<string, OpeningReport>();
  /** The steps run for an assistant in the transaction in progress, by document, to say which one is refused. */
  const stepLogs = new Map<string, RunStep[]>();
  /** Languages of each open document, cached for synchronous reads by value editors. */
  const languages = new Map<string, readonly string[]>();

  /** Reads the languages of the dataset again (after a write, an undo or an opening). */
  async function refreshLanguages(docId: string): Promise<void> {
    const doc = documents.get(docId);
    if (!doc) return;
    try {
      const info = (await doc.dataset.info()) as { languages?: unknown };
      languages.set(docId, languagesOf(info));
    } catch {
      // A read refused during a transaction keeps the previous value.
    }
  }

  function notify(docId: string): void {
    for (const key of [docId, null]) {
      for (const listener of listeners.get(key) ?? []) {
        try {
          listener(docId);
        } catch (error) {
          console.error("[core-plugin] change listener failed", error);
        }
      }
    }
  }

  function documentOf(docId: string): Doc {
    const doc = documents.get(docId);
    if (!doc) throw new DocumentRuntimeError("document_not_open", `Document "${docId}" is not open`);
    return doc;
  }

  function docIdAt(locator: string): string {
    const docId = byLocator.get(locator);
    if (docId === undefined) throw new DocumentRuntimeError("locator_refused", `Locator "${locator}" is not an open document`);
    return docId;
  }

  function refuseIfReadOnly(docId: string): void {
    if (documentOf(docId).readOnly) throw new DocumentRuntimeError("read_only_document", "This document is read only");
  }

  function track(docId: string, doc: Doc): string {
    documents.set(docId, doc);
    byLocator.set(doc.locator, docId);
    return doc.locator;
  }

  const mcl: DocumentAccess = {
    async runCommand(locator, command) {
      const docId = docIdAt(locator);
      if (!isQuery(command)) refuseIfReadOnly(docId);
      const result = await documentOf(docId).dataset.query(command);
      if (!isQuery(command) && !transactions.has(docId)) notify(docId);
      return result;
    },
    async runScript() {
      // An open dataset runs actions and commands; no plugin writes with a script.
      throw new DocumentRuntimeError("script_unsupported", "A document does not run scripts: use an action");
    },
    async searchText(locator, search) {
      return documentOf(docIdAt(locator)).dataset.searchText(search);
    },
    async runAction(locator, id, params) {
      return (await documentOf(docIdAt(locator)).dataset.run(id, params)).result;
    },
  };

  /** Runs and clears the work of `atEnd`; a task may register more, which runs too. */
  async function runEndTasks(docId: string): Promise<void> {
    for (let tasks = endTasks.get(docId); tasks && tasks.size > 0; tasks = endTasks.get(docId)) {
      endTasks.delete(docId);
      for (const task of tasks.values()) await task();
    }
  }

  /** The instance of a schema with an id, as the transaction in progress holds it. */
  const readById = (docId: string) => async (schema: string, id: string) =>
    [...((await documentOf(docId).dataset.query({ kind: "query", schema, filters: { id } } as never)).after as Record<string, unknown>[])];

  const history = {
    async begin(docId: string, label?: string): Promise<void> {
      endTasks.delete(docId);
      stepLogs.delete(docId);
      // A gesture on a read-only document writes nothing: its writes are refused one by one.
      if (documentOf(docId).readOnly) return;
      await documentOf(docId).dataset.begin(label);
      transactions.add(docId);
    },
    async prepare(docId: string): Promise<{ changed: boolean; delta: unknown }> {
      if (!transactions.has(docId)) return { changed: false, delta: null };
      try {
        // Their writes belong to the transaction, so the delta (and the undo) holds them.
        await runEndTasks(docId);
        const { changed, delta } = await documentOf(docId).dataset.prepare();
        return { changed, delta: changed ? delta : null };
      } catch (error) {
        const steps = stepLogs.get(docId);
        // The transaction is still open here: the instances the refusal names can be read.
        throw steps?.length ? await explainRefusal(error, steps, readById(docId)) : error;
      }
    },
    async commit(docId: string): Promise<void> {
      if (!transactions.has(docId)) return;
      // A commit a rule refuses leaves the transaction open, for its rollback.
      await documentOf(docId).dataset.commit();
      transactions.delete(docId);
      stepLogs.delete(docId);
      await refreshLanguages(docId);
      notify(docId);
    },
    async rollback(docId: string): Promise<void> {
      endTasks.delete(docId);
      stepLogs.delete(docId);
      if (!transactions.delete(docId)) return;
      // A refused action has already rolled back the transaction it joined.
      await documentOf(docId).dataset.rollback().catch((error: { code?: string }) => {
        if (error.code !== "no_transaction") throw error;
      });
      await refreshLanguages(docId);
      notify(docId);
    },
    /** A revert moves the data version; the stack guarantees the state, so the delta takes the current versions. */
    async revert(docId: string, delta: unknown): Promise<void> {
      const dataset = documentOf(docId).dataset;
      const info = (await dataset.info()) as Record<string, unknown>;
      const versions = { ...(delta as { versions: Record<string, unknown> }).versions };
      for (const field of VERSION_FIELDS) if (typeof info[field] === "number") versions[field] = info[field];
      await dataset.revert({ ...(delta as object), versions } as never);
      await refreshLanguages(docId);
    },
  };

  async function runInTransaction<T>(docId: string, label: string, work: () => Promise<T>): Promise<T> {
    if (transactions.has(docId)) return work();
    await history.begin(docId, label);
    try {
      const result = await work();
      await history.commit(docId);
      return result;
    } catch (error) {
      await history.rollback(docId).catch((rollback) => console.error("[core-plugin] rollback failed", rollback));
      throw error;
    }
  }

  async function runModelAction<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>, assistant = false): Promise<T> {
    const doc = documentOf(docId);
    const host = hostActions.get(actionId);
    // Only a transaction opened by the framework is prepared later, so only it can defer work to its end.
    const inFramework = transactions.has(docId);
    const context: HostActionContext = {
      inFramework,
      assistant,
      atEnd(key, task) {
        if (!inFramework) return false;
        const tasks = endTasks.get(docId) ?? new Map<string, () => Promise<void>>();
        endTasks.set(docId, tasks);
        if (tasks.has(key)) return false;
        tasks.set(key, task);
        return true;
      },
    };
    if (host) {
      if (host.kind === "read") return (await host.execute(mcl, doc.locator, params, context)) as T;
      refuseIfReadOnly(docId);
      return runInTransaction(docId, host.title, async () => (await host.execute(mcl, doc.locator, params, context)) as T);
    }
    const declared = doc.dataset.actions().find((action) => action.id === actionId);
    if (!declared) throw new DocumentRuntimeError("unknown_action", `Model action "${actionId}" is not available in this document`);
    // An action of a module may read what the deferred work writes (a node it moves): it runs first.
    if (inFramework) await runEndTasks(docId);
    if (declared.kind === "read") return (await doc.dataset.run(actionId, params)).result as T;
    return runInTransaction(docId, declared.title ?? actionId, async () => (await doc.dataset.run(actionId, params)).result as T);
  }

  return {
    mcl,
    history,
    environment,
    locatorOf: (docId: string) => documentOf(docId).locator,
    isOpen: (docId: string) => documents.has(docId),
    isReadOnly: (docId: string) => documentOf(docId).readOnly,
    modulesOf: (docId: string): readonly string[] | undefined =>
      documents.get(docId)?.dataset.modules.map((entry) => entry.module),
    /** The Markdown guidelines of the modules of an open document, dependencies first. */
    async guidelines(docId: string): Promise<string[]> {
      const modules = documents.get(docId)?.dataset.modules.map((entry) => entry.module);
      if (!modules) return [];
      return (await environment.guidelines.load(modules)).map((entry) => entry.instructions);
    },
    /** The name of an installed schema, for the short names of views; an unknown name stays as it is. */
    qualify: (name: string) => qualified.get(name) ?? name,
    /** A row with the values of its facets also under `namespace.property`, for the cells of a table. */
    flattenFacets: (row: Record<string, unknown>) => flattenFacets(row, [...facetNamespaces]),
    onChange(docId: string | null, listener: (docId: string) => void): () => void {
      const set = listeners.get(docId) ?? new Set();
      listeners.set(docId, set);
      set.add(listener);
      return () => set.delete(listener);
    },
    languagesOf: (docId: string): readonly string[] => languages.get(docId) ?? [],
    async setLanguages(docId: string, next: readonly string[]): Promise<void> {
      refuseIfReadOnly(docId);
      await runInTransaction(docId, "Set languages", async () => {
        await documentOf(docId).dataset.setLanguages(next);
      });
      await refreshLanguages(docId);
      notify(docId);
    },
    /** Installs modules at start-up and changes no document; another version of an installed module is refused. */
    installModules(modules: readonly ModuleDefinition[]): void {
      for (const module of modules) {
        const installed = environment.modules.install(module);
        if (manifests.some((entry) => entry.manifest.name === installed.manifest.name)) continue;
        manifests.push({ manifest: installed.manifest, digest: "" });
        for (const schema of installed.manifest.schemas) {
          if (schema.facet_of) facetNamespaces.add(String(installed.manifest.namespace));
          qualified.set(schema.name as string, `${installed.manifest.namespace}.${schema.name as string}`);
        }
      }
    },
    /** The installed manifests with their digests, dependencies first as they were installed. */
    async convertibleManifests(): Promise<readonly InstalledManifest[]> {
      return Promise.all(manifests.map(async ({ manifest }) => {
        const before = { ...manifest, version: BEFORE_MODULES } as ModuleManifest;
        return { manifest: before, digest: await moduleDigest(before) };
      }));
    },
    async installedManifests(): Promise<readonly InstalledManifest[]> {
      for (const entry of manifests) entry.digest ||= await moduleDigest(entry.manifest);
      return manifests;
    },
    /** Keeps modules, by name (`scflow:graph`), out of spreadsheets; they must be installed. */
    excludeFromSpreadsheets(names: readonly string[]): void {
      for (const entry of manifests) if (names.includes(entry.manifest.name as string)) notExported.add(String(entry.manifest.namespace));
    },
    registerHostActions(actions: readonly HostAction[]): void {
      for (const action of actions) hostActions.set(action.id, action);
    },
    getHostActions: (): readonly HostAction[] => [...hostActions.values()],
    runModelAction,
    /**
     * Runs one action an assistant asked for. In the transaction of the framework, a batch, a refusal of this
     * step or of the batch when it is prepared says which step, why and with names.
     */
    async runStep<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>): Promise<T> {
      if (!transactions.has(docId)) return runModelAction<T>(docId, actionId, params, true);
      const steps = stepLogs.get(docId) ?? [];
      stepLogs.set(docId, steps);
      const step: RunStep = { action: actionId, params };
      const index = steps.push(step) - 1;
      try {
        const result = await runModelAction<T>(docId, actionId, params, true);
        const id = (result as { id?: unknown } | null | undefined)?.id;
        if (typeof id === "string") step.result = id;
        return result;
      } catch (error) {
        throw await explainRefusal(error, steps, readById(docId), index);
      }
    },
    /** The sheets of a document, one per entity type, and what they leave out (`skipped`); reads only. */
    async exportSheets(docId: string, options?: ExportOptions): Promise<ExportResult> {
      return keepExported(await exportSheets(documentOf(docId).dataset as never, options), notExported, (name) => qualified.get(name) ?? name);
    },
    /**
     * Imports sheets into a document through the actions of its model. Inside the
     * transaction of the framework (an event handler) the writes join it, so one
     * undo takes the whole import back; outside one it opens its own. A preview
     * (`dryRun`) writes, then discards its writes and leaves the transaction as it
     * found it (open and empty, or none).
     */
    async importSheets(docId: string, sheets: readonly Sheet[], options: { dryRun?: boolean; label?: string; place?: boolean } = {}): Promise<ImportReport> {
      const dataset = documentOf(docId).dataset as never;
      const label = options.label ?? "Import spreadsheet";
      // What a spreadsheet never carries (a presentation module) is not read from one either.
      sheets = keepSheets(sheets, notExported, (name) => qualified.get(name) ?? name);
      if (options.dryRun) {
        if (!transactions.has(docId)) return importSheets(dataset, sheets, { dryRun: true, label });
        const report = await importSheets(dataset, sheets, { transaction: "caller", label });
        await history.rollback(docId);
        await history.begin(docId, label);
        return { ...report, dryRun: true, applied: false };
      }
      refuseIfReadOnly(docId);
      const inFramework = transactions.has(docId);
      const write = () => importSheets(dataset, sheets, { transaction: "caller", label });
      const { locator } = documentOf(docId);
      // Each follow-up wraps the next: all run inside the transaction of the import.
      const wrapped = options.place ? [...importFollowUps].reduceRight<() => Promise<ImportReport>>((next, followUp) => () => followUp({ docId, locator, mcl }, next), write) : write;
      const report = await runInTransaction(docId, label, wrapped);
      if (inFramework && !report.ok) {
        // A refused import writes nothing: the framework transaction ends empty, and a failed write has already rolled it back.
        await history.rollback(docId);
        await history.begin(docId, label);
      }
      return report;
    },
    registerImportFollowUp(followUp: ImportFollowUp): () => void {
      importFollowUps.add(followUp);
      return () => void importFollowUps.delete(followUp);
    },
    hasImportFollowUp: (): boolean => importFollowUps.size > 0,
    async suggestsImportFollowUp(docId: string): Promise<boolean> {
      const context = { docId, locator: documentOf(docId).locator, mcl };
      for (const followUp of importFollowUps) if (await (followUp.suggested?.(context) ?? true)) return true;
      return false;
    },
    /** Runs an action the user did not ask for, such as preparing a view, in no framework transaction. */
    async runOutsideHistory<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>): Promise<T | undefined> {
      while (transactions.has(docId)) await new Promise((resolve) => setTimeout(resolve, 25));
      const doc = documentOf(docId);
      if (doc.readOnly) return undefined;
      const { result } = await doc.dataset.run(actionId, params);
      notify(docId);
      return result as T;
    },
    /**
     * Runs an action of the modules of a document, as tables and forms do: without the wrapper the host may add
     * around it, unless that wrapper follows edits too (`followsEdits`).
     */
    async runDeclaredAction<T = unknown>(docId: string, actionId: string, params: Record<string, unknown>): Promise<T> {
      if (hostActions.get(actionId)?.followsEdits) return runModelAction<T>(docId, actionId, params);
      const doc = documentOf(docId);
      const declared = doc.dataset.actions().find((action) => action.id === actionId);
      if (!declared) throw new DocumentRuntimeError("unknown_action", `Model action "${actionId}" is not available in this document`);
      if (declared.kind === "read") return (await doc.dataset.run(actionId, params)).result as T;
      return runInTransaction(docId, declared.title ?? actionId, async () => (await doc.dataset.run(actionId, params)).result as T);
    },
    /** The names of the parameters of an action of a document, or `undefined` when it has none declared. */
    actionParameters(docId: string, actionId: string): string[] | undefined {
      const action = documentOf(docId).dataset.actions().find((entry) => entry.id === actionId);
      const properties = (action?.parameters as { properties?: Record<string, unknown> } | undefined)?.properties;
      return properties ? Object.keys(properties) : undefined;
    },
    /** The visible skills of the installed modules; those of a module that comes only with a dataset are never listed. */
    skills(): ModuleSkill[] {
      return environment.skills.list()
        .filter((skill) => skill.exposure === "visible")
        .map((skill) => ({ id: skill.id, title: skill.title, description: skill.description, uses: [...skill.uses] }));
    },
    /** The documentation of the installed modules, one source of the catalogue of the application. */
    docsSource: environment.docs,
    /** The Markdown body of an installed skill. */
    async loadSkill(id: string): Promise<string> {
      return (await environment.skills.load(id)).instructions;
    },
    routingManifests: () => manifests.map((entry) => entry.manifest as unknown as RoutingManifest),
    /** The actions of the installed modules, generated ones included, read from a dataset that uses them all. */
    async actionsOfModules() {
      if (manifests.length === 0) return [];
      const scratch = await workspace.create({ id: "__actions__", modules: manifests.map((entry) => entry.manifest.name as string), type: "actions", title: "" });
      const actions = [...scratch.dataset.actions()];
      await scratch.close();
      return actions;
    },
    async createDocument(docId: string, modules: readonly string[], envelope: DocumentEnvelope): Promise<string> {
      const locator = track(docId, await workspace.create({ id: docId, modules: [...modules], ...envelope }));
      await refreshLanguages(docId);
      return locator;
    },
    async loadDocument(docId: string, sections: unknown, envelope: DocumentEnvelope): Promise<string> {
      const content = { ...envelope, sections: new Map(Object.entries(sections as Record<string, unknown>)) };
      const report: OpeningReport = { violations: [], major: [] };
      let doc: Doc;
      try {
        doc = await workspace.open(docId, content);
      } catch (error) {
        const { code, message, details } = error as { code?: string; message?: string; details?: { violations?: OpeningReport["violations"] } };
        if (!code || !REFUSED_UPGRADES.has(code)) throw error;
        report.violations = details?.violations ?? [];
        if (report.violations.length === 0) report.refusal = message ?? code;
        doc = await workspace.open(docId, content, { readOnly: true });
      }
      report.major = doc.dataset.upgrades
        .filter(({ from, to }) => from !== BEFORE_MODULES && majorOf(from) !== majorOf(to))
        .map(({ module, from, to }) => ({ module, from, to }));
      reports.set(docId, report);
      const locator = track(docId, doc);
      await refreshLanguages(docId);
      return locator;
    },
    openingReport: (docId: string): OpeningReport => reports.get(docId) ?? { violations: [], major: [] },
    async saveDocument(docId: string): Promise<Record<string, unknown>> {
      const { sections } = await documentOf(docId).content();
      return Object.fromEntries(OWN_SECTIONS.map((key) => [key, sections.get(key)]));
    },
    /** Adds a module the document was created without, such as a presentation module; safe on each view opening. */
    async ensureModule(docId: string, key: string): Promise<string[]> {
      const doc = documentOf(docId);
      if (doc.readOnly || doc.dataset.modules.some((entry) => entry.module === key)) return [];
      const added = await doc.addModule(key);
      notify(docId);
      return added;
    },
    async disposeDocument(docId: string): Promise<void> {
      const doc = documents.get(docId);
      if (!doc) return;
      documents.delete(docId);
      reports.delete(docId);
      languages.delete(docId);
      byLocator.delete(doc.locator);
      transactions.delete(docId);
      endTasks.delete(docId);
      await doc.close();
    },
  };
}

export type DocumentRuntime = ReturnType<typeof createDocumentRuntime>;
