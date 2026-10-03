/**
 * Core transient-value and command-language types, mirrored from
 * document_part-feature-transient_objects.md, document_part-definition-command.md,
 * document_part-definition-script.md and document_part-definition-typescript_api.md.
 */
export type Key = string;
export type Scalar = string | number | boolean | null;
export type TransientValue = Scalar | TransientValue[] | {
    [property: string]: TransientValue;
};
/** A plain object form of TransientValue — what an instance always is. */
export type TransientObject = {
    [property: string]: TransientValue;
};
export interface FilterCombinators {
    and?: Filter[];
    or?: Filter[];
    not?: Filter;
}
/** A predicate value is a literal (shorthand for `eq`) or an operator map. */
export type FilterPredicate = TransientValue | {
    [operator: string]: TransientValue;
};
/** `and` / `or` / `not` are reserved; every other key is a property-path predicate. */
export type Filter = FilterCombinators & {
    [propertyPath: string]: unknown;
};
export type CommandKind = "query" | "create" | "update" | "delete";
export declare const COMMAND_KINDS: readonly CommandKind[];
/**
 * Shapes the result a command returns, per document_part-definition-command.md's
 * "Result shaping". Narrows what comes back; never changes which instances the
 * command acts on. Absent — the whole property — leaves the result exactly as
 * every command produced it before this existed.
 */
export interface ResultOptions {
    /**
     * The properties each returned object carries. Absent: all of them. Empty:
     * the key alone — every returned object keeps whichever of `name`/`id` it
     * has, so it stays addressable, whatever this lists.
     */
    properties?: string[];
    /**
     * `false` returns `before` and `updated-before` empty, `true` fills them.
     * Defaults to `false` for `kind: query` — a query's `before` and `after`
     * are always identical copies of the same selected instances, so filling
     * both would be pure duplication — and to `true` for `create`, `update`
     * and `delete`, where `before` and `after` differ and both carry
     * information.
     */
    before?: boolean;
}
/**
 * A patch value of an `update` that edits the current value of a `string`
 * property in place instead of replacing it, per the part `command`'s "Text
 * operations". A mapping with exactly one of the two keys.
 */
export interface TextOperation {
    /** Appended to the end of the current value, with no separator. `null` counts as the empty text. */
    append?: string;
    /**
     * `find` (non-empty, literal, case-sensitive) is replaced by `with`: one
     * occurrence exactly, or every occurrence (at least one) with `all: true`.
     */
    replace?: {
        find: string;
        with: string;
        all?: boolean;
    };
}
export interface Command {
    kind: CommandKind;
    schema: string;
    filters?: Filter;
    input?: TransientValue[];
    result?: ResultOptions;
}
/**
 * The authored (possibly sugared) form of a Command or ScriptCommand, per
 * document_part-definition-command.md's "Authored form": `query`/`create`/
 * `update`/`delete` are accepted as top-level keys instead of `kind`+`schema`,
 * the key naming `kind` and its value naming `schema`. Deliberately as loose
 * as `Record<string, unknown>` — not `TransientObject`, so a caller can pass
 * an `unknown`-typed field (e.g. a key read off a previous result) straight
 * through without a cast, the same way `JSON.parse`'s return type would be
 * handled. `resolveCommandForm` (command.ts) validates and normalizes it at
 * runtime; the result is cast to `Command`/`ScriptCommand` once resolved.
 */
export type AuthoredCommand = Record<string, unknown>;
/** A Script whose commands may be in `AuthoredCommand` (sugared) form. */
export interface AuthoredScript {
    commands: AuthoredCommand[];
}
export interface CommandResult {
    before: TransientValue[];
    after: TransientValue[];
    "cascade-deleted": TransientValue[];
    "updated-before": TransientValue[];
    "updated-after": TransientValue[];
}
/**
 * What a package that must not embed `core` receives to read and write a
 * dataset by locator, knowing no document. The `runCommand` and `runScript`
 * functions of `core`, and `ApiSession`, have these signatures.
 */
export interface MclAccess {
    runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
    runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
}
export interface ScriptCommand extends Command {
    as?: string;
}
export interface Script {
    commands: ScriptCommand[];
}
export type ObservableDelta = Array<{
    schema: string;
    key: string;
    before: TransientValue | null;
    after: TransientValue | null;
    via?: string;
}>;
export type ObservableChange = {
    kind: "delta";
    changes: ObservableDelta;
} | {
    kind: "reset";
};
export type ObservableListener = (change: ObservableChange) => void;
export interface PersistenceInterface {
    /** The format prefix this implementation answers to, e.g. "js", "obsidian". */
    readonly name: string;
    /**
     * The concrete place `rest` is attached to — a vault root, a database
     * connection target, an application marker (see
     * document_part-concept-persistent_formats.md). Entirely this format's own
     * notion, derived from `rest` however it sees fit; the engine never
     * inspects or parses `rest` itself to get here, and a locator's syntax
     * carries no separate area segment (`<format-name>:<rest>`, unchanged).
     */
    areaOf(rest: string): string;
    /**
     * `rest`'s own area's built-in model_only dataset (see
     * document_part-definition-import.md's "Built-in — virtual, not imported").
     * Mandatory: every format supports a built-in dataset for each of its
     * areas, so this always returns a rest, whether or not a dataset exists
     * there yet.
     * Same area as `rest`, addressed however this
     * format sees fit — two rests in the same area must return the same
     * result here; two rests in different areas, independent ones.
     */
    builtinRestFor(rest: string): string;
    /**
     * Whether this format permits `ApiSession`'s transaction and revert methods
     * (document_part-definition-typescript_api_transactions.md) to run against
     * it. Defaults to `false` (not permitted) when absent, so an existing
     * implementation that says nothing here behaves exactly as before. The
     * mechanism itself is generic — implemented once against
     * `getInstance`/`putInstance`/`deleteInstance` below, never by the format —
     * this only says whether it's safe to run: a format backed by data a human
     * or another tool can change directly outside the session, for instance,
     * can't guarantee a snapshot it recorded still matches what's actually
     * stored by the time it would be replayed, and leaves this `false`.
     */
    readonly supportsTransactions?: boolean;
    datasetExists(rest: string): Promise<boolean>;
    createDataset(rest: string, name: string): Promise<TransientValue>;
    getDataset(rest: string): Promise<TransientValue>;
    updateDataset(rest: string, patch: TransientValue): Promise<TransientValue>;
    /**
     * Not in document_part-definition-persistence_interface.md as written — the
     * spec documents datasetExists/createDataset/getDataset/updateDataset but
     * TypeScript API's deleteDataset (document_part-definition-typescript_api_datasets.md)
     * has no storage-level primitive to call. Added here following the existing
     * shape (mirrors deleteInstance: void return, the caller-facing api.ts already
     * captures the pre-deletion transient form before calling this). Flagged in
     * scaffoldplan-log.md for Rémi to fold back into the vault doc.
     */
    deleteDataset(rest: string): Promise<void>;
    /**
     * `propertyRoles` is `Record<role, propertyName>` — at most one property per
     * role (`content`, `folder`), derived from that schema's `is_content`/
     * `is_folder` property constraints by Schema Processing, never by the
     * implementation itself. Always `{}` for `schema`/`scalar_type`/`import`.
     * An implementation is free to act on roles it understands and must
     * otherwise leave the marked properties as ordinary instance data — ignoring
     * this parameter entirely is always a valid, just plainer, implementation.
     * See document_part-definition-persistence_interface.md's "Property roles."
     */
    getInstance(rest: string, schema: string, key: Key, propertyRoles: Record<string, string>): Promise<TransientValue | null>;
    listInstances(rest: string, schema: string, propertyRoles: Record<string, string>): Promise<TransientValue[]>;
    putInstance(rest: string, schema: string, key: Key, instance: TransientValue, propertyRoles: Record<string, string>): Promise<void>;
    deleteInstance(rest: string, schema: string, key: Key): Promise<void>;
    nextId(rest: string, schema: string): Promise<string>;
}
export interface NormalizedProperty {
    name: string;
    /** A scalar type name or a schema name. Never carries "[]" sugar — see `constraints.is_array`. */
    type: string;
    /** Raw, unresolved (may contain ${...} placeholders). Null if not authored. */
    default_value: string | null;
    /** Raw, unresolved. Null if not authored (falls back to the type's null value). */
    null_value: string | null;
    constraints: Record<string, TransientValue>;
}
export interface NormalizedSchema {
    name: string;
    description: string;
    /**
     * The schema's own content, per document_part-definition-schema.md — the
     * `is_content`-role property of the `schema` meta-schema, so a format that
     * separates an instance's primary content from its fields keeps it there
     * (the `obsidian` format: the body of the schema's note). Own, never
     * inherited through `extends`, the same as `description`.
     */
    content: string;
    extends: string | null;
    cannot_be_extended: boolean;
    properties: NormalizedProperty[];
    constraints: Record<string, TransientValue>;
}
export interface NormalizedScalarType {
    name: string;
    extends: string | null;
    constraints: Record<string, TransientValue>;
}
