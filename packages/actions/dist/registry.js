import { actionError, errorCodeOf } from "./errors.js";
import { canonicalJson, copyJson } from "./json.js";
import { compileParameters, parametersSchema, validateParameters } from "./parameters.js";
/** An action id: the namespace of its module, a slash and a name, both identifiers. */
const ACTION_ID = /^[A-Za-z_][A-Za-z0-9_]*\/[A-Za-z_][A-Za-z0-9_]*$/;
/** The entry of each refused run, by its exception, so a caller records it as a step. */
const refusedEntries = new WeakMap();
/** The run entry recorded for an exception a run threw, if any. */
export function entryOfRefusal(error) {
    return error !== null && typeof error === "object" ? refusedEntries.get(error) : undefined;
}
/** The parameters as given, in canonical form, or their text when they are not JSON. */
function givenParameters(params) {
    try {
        return canonicalJson(params === undefined ? {} : params);
    }
    catch {
        return JSON.stringify(String(params));
    }
}
/** Creates an empty registry. `C` is the context a host gives the bodies, the trace by default. */
export function createActionRegistry() {
    const actions = new Map();
    function refuse(error, action, parameters, steps) {
        const entry = {
            action,
            parameters,
            steps,
            outcome: "refused",
            error: errorCodeOf(error),
        };
        if (error !== null && typeof error === "object")
            refusedEntries.set(error, entry);
        throw error;
    }
    async function execute(id, params, host) {
        const registered = actions.get(id);
        if (!registered)
            throw actionError("unknown_action", `no action ${id}`);
        const steps = [];
        let checked;
        try {
            checked = await validateParameters(registered.action, params, host.resolveRef, registered.validate);
        }
        catch (error) {
            refuse(error, id, givenParameters(params), steps);
        }
        const parameters = canonicalJson(checked);
        const trace = {
            action: id,
            command(command, result) {
                steps.push({ command: copyJson(command), result: canonicalJson(result) });
            },
            async call(calledId, calledParams) {
                try {
                    const outcome = await execute(calledId, calledParams, host);
                    steps.push({ call: outcome.entry });
                    return outcome.result;
                }
                catch (error) {
                    const entry = entryOfRefusal(error);
                    if (entry)
                        steps.push({ call: entry });
                    throw error;
                }
            },
        };
        const context = host.context ? host.context(trace) : trace;
        let result;
        try {
            result = await registered.action.run(checked, context);
        }
        catch (error) {
            refuse(error, id, parameters, steps);
        }
        const entry = result === undefined
            ? { action: id, parameters, steps, outcome: "done" }
            : { action: id, parameters, steps, outcome: "done", result: canonicalJson(result) };
        return { result, entry };
    }
    return {
        register(action) {
            if (typeof action.id !== "string" || !ACTION_ID.test(action.id)) {
                throw actionError("constraint_violation", `"${action.id}" is not a namespace, a slash and a name`);
            }
            if (actions.has(action.id))
                throw actionError("duplicate_name", `action ${action.id} is already registered`);
            const validate = compileParameters(action.id, parametersSchema(action));
            actions.set(action.id, { action, validate });
        },
        get: (id) => actions.get(id)?.action,
        list: () => [...actions.values()].map((registered) => registered.action),
        async run(id, params, host = {}) {
            try {
                const outcome = await execute(id, params, host);
                host.onEntry?.(outcome.entry);
                return outcome;
            }
            catch (error) {
                const entry = entryOfRefusal(error);
                if (entry)
                    host.onEntry?.(entry);
                throw error;
            }
        },
    };
}
/** Creates an empty run log, kept in memory. */
export function createRunLog() {
    const entries = [];
    return { entries, record: (entry) => void entries.push(entry) };
}
//# sourceMappingURL=registry.js.map