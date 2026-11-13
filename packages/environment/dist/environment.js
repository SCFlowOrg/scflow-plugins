/**
 * `createEnvironment`: an engine of its own over the formats it is given, the
 * catalogue, the open datasets, the context of an action and the transaction
 * of one action (see `docs/environment.md`).
 */
import { MCL_CORE_KEY, createEngine, isLocalModule, modelError, moduleDigest, canonicalParameters, checkActionWrite, createRefResolver, generatedActions, resolveClockPlaceholders, resolveCommandForm, runProcedure, } from "@scfloworg/core";
import { createActionRegistry, } from "@scfloworg/actions";
import { createCatalogue } from "./catalogue.js";
import { createModuleDocsSource } from "./docs.js";
import { createSkillCatalogue } from "./skills.js";
/** Creates an environment whose `modules.load` is `load`. Each entry of the package gives its own. */
export function createEnvironmentWith(options, load) {
    const engine = createEngine({ formats: options.formats });
    const session = engine.createActionSession();
    const modules = createCatalogue(load);
    const open = new Map();
    // The openings under way, so that two calls for one locator upgrade it once.
    const opening = new Map();
    const datasets = {
        async create(create) {
            const manifests = closure(modules, create.modules);
            const locator = create.locator ?? (await freeLocator(engine));
            await engine.initDataset(locator, create.name ?? "dataset", { modules: manifests, ...(create.languages === undefined ? {} : { languages: [...create.languages] }) });
            return openAt(locator);
        },
        open: (locator, options) => openAt(locator, options),
        async restore(locator, dump, format, options) {
            await engine.restoreDataset(locator, dump, format);
            return openAt(locator, options);
        },
        get: (locator) => open.get(locator),
        list: () => [...open.values()],
    };
    function openAt(locator, options = {}) {
        const known = open.get(locator);
        if (known)
            return Promise.resolve(known);
        const pending = opening.get(locator);
        if (pending)
            return pending;
        const run = readAndUpgrade(locator, options.readOnly === true).finally(() => opening.delete(locator));
        opening.set(locator, run);
        return run;
    }
    async function readAndUpgrade(locator, readOnly) {
        const read = async () => {
            const info = await session.queryDataset(locator);
            if (info === null)
                throw modelError("dataset_not_found", `no dataset at "${locator}"`);
            return moduleStates(modules, info);
        };
        let states = await read();
        const upgrades = [];
        if (!readOnly) {
            for (const state of states) {
                if (state.state !== "outdated" && state.state !== "changed")
                    continue;
                const module = modules.get(state.module);
                const { from, to, migrations, changed } = await session.upgradeModule(locator, module.manifest, {
                    migrate: (step) => runMigration(locator, module, step),
                });
                upgrades.push(Object.freeze({
                    module: module.key,
                    from,
                    to,
                    migrations: Object.freeze([...migrations]),
                    changed,
                }));
            }
            if (upgrades.length > 0)
                states = await read();
        }
        const dataset = openDataset(locator, states, upgrades, readOnly, await session.datasetModel(locator));
        open.set(locator, dataset);
        return dataset;
    }
    /** Runs the code of the migration `step` of `module`, if it has some, and tells whether it did. */
    async function runMigration(locator, module, step) {
        const body = module.migrations.get(step.to);
        if (!body)
            return false;
        const reach = (target) => {
            if (target !== locator)
                throw modelError("dataset_not_found", `the migration of "${module.key}" to ${step.to} reaches only "${locator}", not "${target}"`);
        };
        const context = Object.freeze({
            locator,
            module: module.key,
            from: step.from,
            to: step.to,
            async runCommand(target, command) {
                reach(target);
                return session.runCommand(locator, command);
            },
            async runScript(target, script) {
                reach(target);
                return session.runScript(locator, script);
            },
        });
        await body(context, undefined);
        return true;
    }
    function openDataset(locator, initialStates, upgrades, openedReadOnly, initialModel) {
        // What the modules of the dataset decide, replaced when a module is added.
        let states = initialStates;
        let model = initialModel;
        const readOnly = openedReadOnly ||
            states.some((state) => state.state !== "current" && state.state !== "local");
        let { registry, limits } = buildRegistry(modules, states, model);
        let queue = Promise.resolve();
        const inTurn = (task) => {
            const run = queue.then(task, task);
            queue = run.catch(() => undefined);
            return run;
        };
        let openTransaction = null;
        const requireTransaction = () => {
            if (openTransaction === null)
                throw modelError("no_transaction", `"${locator}" has no open transaction`);
            return openTransaction;
        };
        const limitOf = (id) => limits.get(id);
        const refResolverOf = (current) => current ? createRefResolver(current, (command) => session.runCommand(locator, command)) : undefined;
        let resolveRef = refResolverOf(model);
        function contextOf(trace) {
            const limit = limitOf(trace.action);
            const reach = (target) => {
                if (target !== locator)
                    throw modelError("dataset_not_found", `the action "${trace.action}" reaches only "${locator}", not "${target}"`);
            };
            const checkWrite = (command) => {
                if (model)
                    checkActionWrite(model, limit.module, limit.writes, command);
            };
            return Object.freeze({
                locator,
                action: trace.action,
                async runCommand(target, command) {
                    reach(target);
                    checkWrite(command);
                    // the run log keeps ${now()} as the body emitted it; only what runs reads the clock
                    const result = await session.runCommand(locator, resolveClockPlaceholders(command));
                    trace.command(command, result);
                    return result;
                },
                async runScript(target, script) {
                    reach(target);
                    script.commands.forEach(checkWrite);
                    const result = await session.runScript(locator, script);
                    trace.command(script, result);
                    return result;
                },
                async call(id, params) {
                    const callee = limits.get(id);
                    const dependencies = model?.set.module(limit.module)?.manifest.dependencies ?? [];
                    if (!callee ||
                        (callee.module !== limit.module &&
                            !dependencies.some((dependency) => dependency.module === callee.module)))
                        throw modelError("unknown_action", `"${trace.action}" cannot reach the action "${id}": it is not of its module or of a dependency`);
                    return trace.call(id, params);
                },
            });
        }
        const host = {
            context: contextOf,
            get resolveRef() {
                return resolveRef;
            },
        };
        async function addModule(key) {
            if (readOnly)
                throw modelError("read_only_dataset", `"${locator}" is read only: no module can be added`);
            if (openTransaction !== null)
                throw modelError("transaction_open", `"${locator}" has an open transaction: no module can be added`);
            const added = await session.addModule(locator, closure(modules, [key]));
            if (added.length === 0)
                return added;
            const info = (await session.queryDataset(locator));
            states = await moduleStates(modules, info);
            model = await session.datasetModel(locator);
            ({ registry, limits } = buildRegistry(modules, states, model));
            resolveRef = refResolverOf(model);
            return added;
        }
        async function run(id, params) {
            const action = registry.get(id);
            if (!action)
                throw modelError("unknown_action", `no module of "${locator}" runs the action "${id}"`);
            if (action.kind === "read") {
                const { result, entry } = await registry.run(id, params, host);
                return { result, changed: false, delta: null, entry };
            }
            if (readOnly)
                throw modelError("read_only_dataset", `"${locator}" is open read only, so the action "${id}" cannot run: ${openedReadOnly ? "it was opened read only" : reasons(states)}`);
            if (openTransaction !== null) {
                try {
                    const { result, entry } = await registry.run(id, params, host);
                    return { result, changed: false, delta: null, entry };
                }
                catch (error) {
                    // A transaction is all or nothing: the writes of this action cannot be undone alone.
                    await session.rollbackTransaction(locator, openTransaction);
                    openTransaction = null;
                    throw error;
                }
            }
            if (!(await session.supportsTransactions(locator))) {
                const before = await dataVersions();
                const { result, entry } = await registry.run(id, params, host);
                return { result, changed: (await dataVersions()) !== before, delta: null, entry };
            }
            const tx = await session.beginTransaction(locator, limitOf(id).title);
            try {
                const { result, entry } = await registry.run(id, params, host);
                const { changed, delta } = await session.prepareTransaction(locator, tx);
                await session.commitTransaction(locator, tx);
                return { result, changed, delta, entry };
            }
            catch (error) {
                await session.rollbackTransaction(locator, tx);
                throw error;
            }
        }
        async function setLanguages(languages) {
            if (readOnly)
                throw modelError("read_only_dataset", `"${locator}" is open read only, so its languages cannot change`);
            const command = { update: "dataset", input: [{ languages: [...languages] }] };
            if (openTransaction !== null) {
                try {
                    await session.runCommand(locator, command);
                    return { changed: false, delta: null };
                }
                catch (error) {
                    await session.rollbackTransaction(locator, openTransaction);
                    openTransaction = null;
                    throw error;
                }
            }
            if (!(await session.supportsTransactions(locator))) {
                const before = await dataVersions();
                await session.runCommand(locator, command);
                return { changed: (await dataVersions()) !== before, delta: null };
            }
            const tx = await session.beginTransaction(locator, "Set languages");
            try {
                await session.runCommand(locator, command);
                const { changed, delta } = await session.prepareTransaction(locator, tx);
                await session.commitTransaction(locator, tx);
                return { changed, delta };
            }
            catch (error) {
                await session.rollbackTransaction(locator, tx);
                throw error;
            }
        }
        async function dataVersions() {
            const info = (await session.queryDataset(locator));
            return `${info.data_major_version}.${info.data_minor_version}`;
        }
        /** `query` only reads: the session may write, and a caller reaches it through actions alone. */
        function refuseWrite(command) {
            const { kind, schema } = resolveCommandForm(command);
            if (kind !== "query")
                throw modelError("write_outside_action", `a ${kind} of "${schema}" runs outside an action`);
        }
        const dataset = Object.freeze({
            locator,
            get modules() {
                return Object.freeze(states);
            },
            upgrades: Object.freeze(upgrades),
            readOnly,
            addModule: (key) => inTurn(() => addModule(key)),
            run: (id, params) => inTurn(() => run(id, params)),
            setLanguages: (languages) => inTurn(() => setLanguages(languages)),
            begin: (label) => inTurn(async () => {
                if (readOnly)
                    throw modelError("read_only_dataset", `"${locator}" is read only: no transaction can open`);
                if (openTransaction !== null)
                    throw modelError("transaction_open", `"${locator}" already has an open transaction`);
                openTransaction = await session.beginTransaction(locator, label);
            }),
            prepare: () => inTurn(async () => {
                const { changed, delta } = await session.prepareTransaction(locator, requireTransaction());
                return { changed, delta };
            }),
            commit: () => inTurn(async () => {
                await session.commitTransaction(locator, requireTransaction());
                openTransaction = null;
            }),
            rollback: () => inTurn(async () => {
                await session.rollbackTransaction(locator, requireTransaction());
                openTransaction = null;
            }),
            revert: (delta) => inTurn(async () => {
                requireTransaction();
                await session.revert(locator, delta);
            }),
            actions: () => registry.list(),
            deleteImpact: (schema, filters) => inTurn(() => session.deleteImpact(locator, schema, filters)),
            query: (command) => inTurn(() => {
                refuseWrite(command);
                return session.runCommand(locator, command);
            }),
            info: () => inTurn(() => session.queryDataset(locator)),
            dump: (format) => inTurn(() => session.dumpDataset(locator, format)),
            close: () => inTurn(async () => {
                if (open.get(locator) === dataset)
                    open.delete(locator);
                session.invalidate(locator);
            }),
        });
        return dataset;
    }
    return Object.freeze({ formats: engine.formats, modules, skills: createSkillCatalogue(modules), docs: createModuleDocsSource(modules), datasets });
}
/** The `body` of a declaration when it is a procedure: a mapping with a list of commands. */
function procedureOf(body) {
    return body !== null &&
        typeof body === "object" &&
        Array.isArray(body.commands)
        ? body
        : undefined;
}
/**
 * The registry of a dataset: the actions its modules declare with a body the
 * environment holds, and the actions generated from their schemas. A declared
 * action takes the place of a generated one of the same id. A declared action
 * runs its code, else its procedure, whose commands and calls go through the
 * context of the action: they keep its write limit, and each call goes through
 * the registry. A module the environment does not have runs no procedure.
 */
function buildRegistry(modules, states, model) {
    const registry = createActionRegistry();
    const limits = new Map();
    if (!model)
        return { registry, limits };
    const canonicalWrites = (key, writes) => (Array.isArray(writes) ? writes : []).map((name) => model.set.requireSchema(name, key).key);
    for (const loaded of model.set.modules) {
        if (loaded.key === MCL_CORE_KEY)
            continue;
        const state = states.find((s) => s.module === loaded.key)?.state;
        const installed = states.some((s) => s.module === loaded.key && s.installed !== null)
            ? modules.get(loaded.key)
            : undefined;
        for (const declaration of loaded.actions.values()) {
            const id = declaration.id;
            const body = installed?.actions.get(id);
            const procedure = state === "missing" ? undefined : procedureOf(declaration.body);
            if (!body && !procedure)
                continue;
            const writes = canonicalWrites(loaded.key, declaration.writes);
            const kind = declaration.kind === "read" ? "read" : "action";
            const title = typeof declaration.title === "string" && declaration.title !== "" ? declaration.title : id;
            const parameters = declaration.parameters ?? procedure?.parameters;
            registry.register({
                id,
                title,
                description: typeof declaration.description === "string" ? declaration.description : undefined,
                kind,
                destructive: declaration.destructive === true,
                exposure: declaration.exposure === "hidden" ? "hidden" : "visible",
                writes,
                ...(parameters === undefined || parameters === null || parameters === ""
                    ? {}
                    : { parameters: canonicalParameters(model, loaded.key, id, parameters) }),
                run: (params, context) => body
                    ? body(context, params)
                    : runProcedure(procedure, params, {
                        runCommand: (command) => context.runCommand(context.locator, command),
                        call: (called, calledParams) => context.call(called, calledParams),
                    }),
            });
            limits.set(id, { module: loaded.key, writes: new Set(kind === "read" ? [] : writes), title });
        }
        // a module the dataset embeds but the environment does not have stays out, as its declared actions do
        if (state === "missing" || state === "ahead")
            continue;
        for (const generated of generatedActions(model, loaded)) {
            if (loaded.actions.has(generated.id))
                continue;
            registry.register(generated);
            limits.set(generated.id, {
                module: loaded.key,
                writes: new Set(generated.writes),
                title: generated.title,
            });
        }
    }
    return { registry, limits };
}
/**
 * The manifests of the modules named by `keys` and of their dependencies, each
 * dependency before the module that needs it. `mcl:core` is skipped; a module
 * that is not installed fails with `key_not_found`.
 */
function closure(modules, keys) {
    const ordered = [];
    const seen = new Set();
    const visit = (key, neededBy) => {
        if (key === MCL_CORE_KEY || seen.has(key))
            return;
        seen.add(key);
        const module = modules.get(key);
        if (!module)
            throw modelError("key_not_found", neededBy
                ? `"${neededBy}" depends on "${key}", which is not installed`
                : `"${key}" is not installed`);
        for (const dependency of module.manifest.dependencies)
            visit(dependency.module, key);
        ordered.push(module.manifest);
    };
    for (const key of keys)
        visit(key);
    return ordered;
}
/** The first `<format>:dataset-<n>` of the first format of `engine` where no dataset is. */
async function freeLocator(engine) {
    const format = engine.formats[0];
    if (!format)
        throw modelError("unknown_persistent_format", "the environment has no format to create a dataset in");
    for (let n = 1;; n++) {
        const locator = `${format.name}:dataset-${n}`;
        if ((await engine.queryDataset(locator)) === null)
            return locator;
    }
}
/** The state of each module a dataset embeds, against the catalogue. */
async function moduleStates(modules, info) {
    const entries = Array.isArray(info.modules) ? info.modules : [];
    return Promise.all(entries.map(async (entry) => {
        const key = String(entry.module);
        const version = String(entry.version);
        const state = (name, installed) => Object.freeze({ module: key, version, installed, state: name });
        if (isLocalModule(key))
            return state("local", null);
        const installed = modules.get(key);
        if (!installed)
            return state("missing", null);
        const order = compareVersions(installed.version, version);
        if (order > 0)
            return state("outdated", installed.version);
        if (order < 0)
            return state("ahead", installed.version);
        const digest = await moduleDigest(installed.manifest);
        return state(digest === entry.digest ? "current" : "changed", installed.version);
    }));
}
/** Why a dataset is read only, for a message. */
function reasons(states) {
    return states
        .filter((state) => state.state !== "current" && state.state !== "local")
        .map((state) => `"${state.module}" ${state.version} is ${state.state}${state.installed ? ` (installed: ${state.installed})` : ""}`)
        .join("; ");
}
/** Compares two semantic versions `major.minor.patch`. */
function compareVersions(a, b) {
    const [x, y] = [a, b].map((version) => version.split(".").map(Number));
    for (let i = 0; i < 3; i++)
        if (x[i] !== y[i])
            return x[i] - y[i];
    return 0;
}
//# sourceMappingURL=environment.js.map