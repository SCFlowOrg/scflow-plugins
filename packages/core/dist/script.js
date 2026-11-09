import { modelError } from "./errors.js";
import { runCommand } from "./command.js";
import { isModelSchema } from "./modelUpgrade.js";
import { substitutePlaceholders } from "./placeholders.js";
/**
 * Opens a script session against `rest`: fetches the dataset's transient
 * value once (used for `${dataset...}` placeholders throughout the session,
 * exactly as a single `runScript` call already did), and returns a `run`
 * function that can be called any number of times, threading `variables`
 * through each call the way a `Script`'s steps do within one array.
 */
export async function createScriptSession(impl, rest, getResolvers) {
    const datasetValue = await impl.getDataset(rest);
    const namedResults = {};
    return {
        variables: namedResults,
        async run(scriptCommand) {
            const context = { dataset: datasetValue, ...namedResults };
            const command = {
                kind: scriptCommand.kind,
                schema: scriptCommand.schema,
                // A `${this...}` operand is a path on the instance being tested, resolved
                // per instance by the filter (see Filter, *Paths on the right*): left as is.
                filters: scriptCommand.filters
                    ? substituteKeepingThis(scriptCommand.filters, context)
                    : undefined,
                // A `schema`/`scalar_type` command's input is a description, and a
                // `${...}` in one of its `default_value`s belongs to the instances
                // that schema will later construct — packages/core/docs/spec/model-command-language.md#schema-processing's
                // "Out of scope: placeholders" leaves it a literal string all the way
                // into storage, and packages/core/docs/spec/meta-model.md#placeholders resolves
                // it at construction time, against a `this` that exists only then.
                // Resolving it here would consume it against the script's own context
                // instead, where `this` is absent. Filters carry no such payload and
                // are substituted either way.
                // A non-array `input` is malformed (types.ts says `TransientValue[]`)
                // but the MCP boundary doesn't enforce it — mapping over it here
                // would throw a raw, untyped TypeError before runCommand ever sees
                // it. Passing it through unchanged instead lets runCommand's own
                // guard reject it with the same constraint_violation a direct
                // run_command call gets.
                input: scriptCommand.input
                    ? isModelSchema(scriptCommand.schema) || !Array.isArray(scriptCommand.input)
                        ? scriptCommand.input
                        : scriptCommand.input.map((item) => substitutePlaceholders(item, context))
                    : undefined,
                // Carried through as authored. `script_command` extends `command`, so
                // a step is shaped exactly as a standalone command is
                // (packages/core/docs/spec/model-command-language.md#command's "Result shaping") — including
                // the result a step names with `as`, which is then what the following
                // steps' placeholders can reach. No substitution: `result` holds
                // property names and a flag, never a value read off an earlier step.
                result: scriptCommand.result,
            };
            const resolvers = await getResolvers();
            const result = await runCommand(impl, rest, command, resolvers);
            if (scriptCommand.as) {
                namedResults[scriptCommand.as] = result;
            }
            return result;
        },
    };
}
/** `substitutePlaceholders`, leaving every string that names a path on `this` as it is. */
function substituteKeepingThis(value, context) {
    if (typeof value === "string")
        return /\$\{\s*this[.}\s]/.test(value) ? value : substitutePlaceholders(value, context);
    if (Array.isArray(value))
        return value.map((v) => substituteKeepingThis(v, context));
    if (value !== null && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substituteKeepingThis(v, context)]));
    }
    return value;
}
export async function runScript(impl, rest, script, getResolvers) {
    if (!script.commands || script.commands.length === 0) {
        throw modelError("constraint_violation", "a script requires at least one command");
    }
    const session = await createScriptSession(impl, rest, getResolvers);
    let lastResult = null;
    for (const scriptCommand of script.commands) {
        lastResult = await session.run(scriptCommand);
    }
    return lastResult;
}
//# sourceMappingURL=script.js.map