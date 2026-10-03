# Using MCL with `@scfloworg/core`

MCL, the Model Command Language, reads and edits datasets: it queries, creates,
updates and deletes instances of schemas, and it describes those schemas itself.
`@scfloworg/core` is the engine. It works on datasets reached by **locator** and
stores them through a **persistent format** that the host registers.

```ts
import {
  registerPersistentFormat, initDataset, createUpgradeLocator, upgradeDataset,
  runCommand, runScript,
} from "@scfloworg/core";
import { jsFormat } from "@scfloworg/format-js/browser"; // in-memory format

registerPersistentFormat(jsFormat);              // once, before any locator is used

await initDataset("js:app", "builtin");          // built-in dataset of the area "app"
await initDataset("js:app/doc1", "doc1");        // a dataset of that area

// A schema is created through an upgrade locator, never on the dataset itself.
const upgrade = await createUpgradeLocator("js:app");
await runCommand(upgrade, { kind: "create", schema: "schema", input: [
  { name: "task", is_root: true, properties: [
    { name: "title", type: "string" },
    { name: "priority", type: "integer", default_value: 0 },
  ] },
] });
await upgradeDataset("js:app", upgrade);         // every dataset of "app" now sees `task`

await runCommand("js:app/doc1", { kind: "create", schema: "task", input: { title: "Ship" } });
const { after } = await runCommand("js:app/doc1", { kind: "query", schema: "task" });
```

## Locators and persistent formats

A **locator** designates one dataset: `<format-name>:<rest>`, split on the first
`:`. `format-name` picks the persistent format; `rest` means whatever that
format decides (a file path, a connection string, an in-memory name).

- Every function of the API that reaches a dataset takes a `locator`.
- `registerPersistentFormat(impl)` registers a format under `impl.name`, once and
  before any of its locators is used. A second registration under the same name
  replaces the first.
- A locator whose format is not registered fails with `unknown_persistent_format`.
- A format has **areas**: the place its datasets are attached to (a vault, a
  database, a running application). `areaOf(rest)` is the format's own rule to find
  it, and `builtinRestFor(rest)` names the built-in dataset of that area (see
  Schemas and the built-in dataset).
- `core` depends on no format. A format implements `PersistenceInterface`, and
  `core` runs the whole command language on top of it.

### The `js` format

`@scfloworg/format-js` implements the `js` format in memory: nothing is written
to disk, and a dataset lives as long as the process.

| Entry point | Use | Built-in dataset |
| --- | --- | --- |
| `@scfloworg/format-js` | Node: tests, scripts, servers | Created in memory, or read from a YAML file at the area path |
| `@scfloworg/format-js/browser` | Bundles loaded in a browser | Created in memory only, no disk access |

Both export `jsFormat` (a ready-to-use shared registry), `format` (the same value
under the name some loaders expect) and `createJsPersistenceInterface(name = "js")`,
which makes a new format object with its own registry of datasets, handy to
isolate tests.

- A locator is `js:<area>/<localRest>`. The area is everything before the last
  `/`, and `localRest` names the dataset. Two locators with the same text address
  the same dataset.
- The built-in dataset of an area is the locator `js:<area>`: for `js:app/doc1`,
  it is `js:app`.
- A browser bundle imports `@scfloworg/format-js/browser`. The default entry
  point imports `node:fs`, which a browser bundler refuses even when unused.
- On the default entry point only, an area that is a path to a YAML file holding
  a dump (see Datasets) provides its built-in dataset from that file, read afresh
  on every call and never written. Create, update and delete on such a locator
  fail with `dataset_not_found`.
- On the browser entry point there is no file: create the built-in dataset with
  `initDataset` before anything reads it.
- Generated ids look like `<schema>_<n>`. An id is never reused.

## Datasets

A dataset is the unit of persistence: it can be moved, copied or dumped as a
whole. It holds two parts:

- the **modelling part**: schemas and scalar types;
- the **data part**: every other instance.

Each dataset has one `dataset` instance, a singleton, which is also a command
target.

| Property | Meaning |
| --- | --- |
| `name` | Identifier; the only property an `update` may change |
| `model_major_version`, `model_minor_version` | Versions of the modelling part |
| `data_major_version`, `data_minor_version` | Versions of the data part |
| `created_at`, `updated_at` | Instants (`date_time`) maintained by the engine |
| `model_only` | Marks a library dataset: schemas and scalar types, no data |
| `schemas`, `scalar_types` | The schemas and scalar types owned by the dataset |

- Minor versions increase on every change of their part. A major version is
  bumped on purpose, with `bumpMajorVersions`, and resets its minor to `0`.
- An instance has its schema in the dataset, in the meta-model or in the built-in
  dataset of its area. Its relations point to instances of the same dataset.
- The meta-schemas `schema`, `scalar_type` and `dataset` are known to `core`; they
  need no declaration.
- A `query` on `dataset` returns the dataset itself. An `update` renames it.
  `create` and `delete` are refused: the lifecycle functions below do that.

### Lifecycle

```ts
initDataset(locator, name): Promise<TransientValue>
queryDataset(locator): Promise<TransientValue>           // null when nothing is there
bumpMajorVersions(locator, bumpModel: boolean, bumpData: boolean): Promise<TransientValue>
deleteDataset(locator): Promise<TransientValue>          // returns the dataset as it was
dumpDataset(locator, format: "json" | "yaml"): Promise<string>
restoreDataset(locator, dump: string, format: "json" | "yaml"): Promise<RestoreResult>
// RestoreResult = { dataset, pendingRealignment }
```

- `initDataset` creates an empty dataset: versions at `0`, no instance, no import.
  It fails with `dataset_already_exists` when the locator is taken.
- `queryDataset` is the one function that answers a missing dataset instead of
  failing, so it is how to test whether a locator resolves.
- A dump holds the model and the data of the dataset, in a form that does not
  depend on its format: a dump written from a dataset in one format restores into
  any other. `restoreDataset` creates a new dataset like `initDataset` does.
- A dump holds every schema the dataset defines. A dump that does not parse is
  refused with `invalid_dump`.
- Everything else (a missing dataset, a missing format) fails with
  `dataset_not_found` or `unknown_persistent_format`.

## Schemas and the built-in dataset

A dataset keeps the schemas and scalar types it defines itself. It also sees the
schemas of the **built-in dataset** of its area.

- The built-in dataset is an ordinary dataset at `builtinRestFor(rest)`, one per
  area, and it is a library: schemas and scalar types only. The host creates it
  with `initDataset` before any other dataset of the area.
- Every read of a model sees the built-in schemas and scalar types as if they were
  the dataset's own, with no prefix: `describe`, `query` of `schema` or
  `scalar_type`, and every command. The overlay is computed at read time, and
  nothing of it is copied or stored. When both define a name, the dataset's own
  wins.
- A new dataset therefore stores no schema of its own, yet already reads those of
  its built-in.
- `dumpDataset` does not write the built-in schemas. It writes an `import` entry
  with `namespace: ""` that names the built-in schemas the data relies on, and
  `restoreDataset` rebuilds the overlay from the built-in dataset of the target
  area. Each restored instance of a built-in schema is checked against its
  current definition, and a restore fails with `incompatible_upgrade`, creating
  nothing, when one cannot take it.
- An instance whose schema exists nowhere is **dormant**: it is kept as stored,
  queries and commands do not see it, a dump writes it back unchanged, and it
  becomes ordinary again when its schema appears.
- The built-in dataset can declare the standard string types `date`, `date_time`,
  `time`, `identifier`, `email`, `uuid`, `duration` and `markdown` with their
  patterns. A type that no dataset declares falls back to a placeholder of `core`
  with an empty pattern.

### Changing the built-in dataset

The host changes the built-in dataset through the upgrade protocol (next section),
usually from the schemas that its plugins contribute. Every dataset of the area
sees the change at once.

- `core` does not propagate an incompatible change. Before upgrading the built-in,
  the host runs `checkUpgrade(locator, upgrade)` against each open dataset of the
  area, and refuses the change when one cannot take it.
- The version numbers of a built-in assembled at run time say nothing about its
  content: a dump writes them as `0` and ignores them on restore.

## Upgrading a model

A `schema` or `scalar_type` is created, updated or deleted by `runCommand` and
`runScript` like any instance, but only against an **upgrade locator**: a temporary
dataset that starts as a copy of the model and records the changes.

```ts
createUpgradeLocator(locator): Promise<string>
queryUpgradeLocator(upgradeLocator): Promise<{ source_locator: string; namespace: string; commandResult: CommandResult }>
checkUpgrade(locator, upgradeLocator): Promise<{ autoUpdate: TransientValue[]; modifiedSchema: TransientValue[]; lostSchema: TransientValue[] }>
upgradeDataset(locator, upgradeLocator): Promise<CommandResult>
```

1. `createUpgradeLocator(locator)` returns the upgrade locator.
2. Run schema and scalar type commands against it, as in the opening example.
3. `checkUpgrade` lists the instances of `locator` that the change touches:
   updated automatically, schema modified, schema lost.
4. `upgradeDataset` applies the change, bumps the model minor version, deletes the
   upgrade locator and returns the impacted instances.

Rules:

- A schema command on a locator that is not an upgrade locator fails with
  `not_upgrade_locator`; a data command on an upgrade locator fails with
  `upgrade_locator`.
- The upgrade is **compatible**, and runs automatically, when it cannot invalidate a
  stored value: a scalar property added with a default, a property removed, a
  constraint relaxed or changed while every stored value still passes. It is
  incompatible when a mandatory relation is added, or a property changes type or
  array-ness.
- `upgradeDataset` of an incompatible change fails with `incompatible_upgrade` and
  changes nothing. The host may migrate the data itself, then bump
  `model_major_version`.
- A scalar type is created and never updated or deleted.
- An `update` of a schema carries its complete authored description; whatever it
  leaves out takes the default.
- `queryUpgradeLocator` returns the recorded changes and the dataset they are for.

## Access by locator: `MclAccess`

```ts
interface MclAccess {
  runCommand(locator: string, command: AuthoredCommand): Promise<CommandResult>;
  runScript(locator: string, script: AuthoredScript): Promise<CommandResult>;
}
```

`MclAccess` is defined by `core`, as types only, for code that must run commands by
locator without embedding a copy of `core`.

- `core` does not implement it as a class. The free functions `runCommand` and
  `runScript`, and the `ApiSession` returned by `createApiSession()`, already have
  these signatures and can be used as an `MclAccess`.
- A host application that wants to restrict what its consumers reach implements
  `MclAccess` itself, for instance by refusing a locator that is not a dataset it
  has opened, then calls `core` underneath.
- Code that receives an `MclAccess` imports types from `@scfloworg/core` and never a
  value, so the build erases the import.
- A consumer receives an `MclAccess` and a locator as parameters. It knows no
  document and is testable with any implementation.

## Sessions and transactions

`createApiSession()` returns an `ApiSession`: the same `runCommand` and `runScript`
as the free functions, plus a cache of the models, a queue per locator, and
transactions.

```ts
interface ApiSession {
  runCommand(locator, command): Promise<CommandResult>   // same as MclAccess
  runScript(locator, script): Promise<CommandResult>     // same as MclAccess
  createScriptSession(locator): Promise<ScriptSession>
  invalidate(locator): void
  supportsTransactions(locator): Promise<boolean>
  beginTransaction(locator, label?): Promise<TransactionId>
  prepareTransaction(locator, id): Promise<{ changed: boolean; delta: Delta; versions: DatasetVersions }>
  commitTransaction(locator, id): Promise<void>
  rollbackTransaction(locator, id): Promise<void>
  revert(locator, delta): Promise<void>
  queryDataset(locator): Promise<TransientValue>
  dumpDataset(locator, format): Promise<string>
  deleteDataset(locator): Promise<TransientValue>
}
```

- **Cache.** A session loads the model of a locator on first use and keeps it.
  It never notices a model that another caller changed: call `invalidate(locator)`
  after upgrading, or open a new session. `invalidate` also rolls back the open
  transaction of the locator.
- **Queue.** A session runs the operations of one locator one at a time, in call
  order; a failed operation does not stop the next. Operations on other locators do
  not wait. The free functions join no queue: use the session's own methods when it
  is the session that owns the locator.
- **Transaction.** One transaction groups any number of commands, scripts and
  `revert` calls on one locator into one atomic step. A locator has at most one open
  transaction per session. A `beginTransaction` while one is open returns the same
  id and deepens the nesting; only the outermost `commitTransaction` finalizes it.
  `rollbackTransaction` at any depth discards everything, versions and `updated_at`
  included.
- **Two phases.** `prepareTransaction` does everything that can fail and returns
  `{ changed, delta, versions }`. After it, only `commitTransaction`, which cannot
  fail, or `rollbackTransaction` is accepted; anything else fails with
  `transaction_prepared`. A caller that coordinates other participants prepares all
  of them, then commits all.
- **Delta and revert.** A delta is opaque, immutable and JSON-serializable: store it
  as is. `revert(locator, delta)` applies the inverse inside the open transaction,
  so a transaction made of one `revert` yields the delta that redoes it. The caller
  owns the undo and redo stacks; the session keeps none. `revert` fails with
  `stale_delta` when the dataset's versions differ from those the delta embeds, so
  it must be the first change of its transaction. It also fails with `invalid_delta`
  for a value that is not a delta.
- Check `supportsTransactions(locator)` first: a format may not support
  transactions, and then every call commits on its own.
- **Observing.** A schema with the `observable` constraint is tracked.
  `subscribeObservable(locator, listener)` receives `{ kind: "delta", changes }` after
  each committed transaction, undo or redo, and `{ kind: "reset" }` after
  `initDataset`, `restoreDataset` or `deleteDataset`. It returns a function that
  removes the listener.

```ts
const session = createApiSession();

const tx = await session.beginTransaction(doc, "add task");
try {
  await session.runCommand(doc, { kind: "create", schema: "task", input: { title: "Ship" } });
  const { changed, delta } = await session.prepareTransaction(doc, tx);
  await session.commitTransaction(doc, tx);
  if (changed) undoStack.push(delta);
} catch (error) {
  await session.rollbackTransaction(doc, tx);
  throw error;
}

// Undo: revert in a transaction of its own; its delta is the redo.
const undoTx = await session.beginTransaction(doc, "undo");
await session.revert(doc, undoStack.pop()!);
const redo = (await session.prepareTransaction(doc, undoTx)).delta;
await session.commitTransaction(doc, undoTx);
```

## Commands

A command is one operation on the instances of one schema.

```ts
{ kind: "update", schema: "task", filters: { status: "open" },
  input: { status: "in_progress" }, result: { properties: ["title", "status"] } }
```

| Key | Meaning |
| --- | --- |
| `kind` | `query`, `create`, `update` or `delete` |
| `schema` | Target schema; the command also reaches the schemas extending it |
| `filters` | A filter selecting the instances to act on; absent: every instance |
| `input` | An object or an array of objects, for `create` and `update` |
| `result` | Narrows what comes back: `properties` and `before` |
| `namespace` | `""` (default) for the dataset's own instances; an import namespace or `*` for imported ones, `query` only |

`kind` and `schema` may be written as one key whose name is the kind: `{ update:
"task", filters, input }`. A key outside the table is refused before anything runs.

### Behaviour of each kind

- **query** never changes anything. `before` and `after` hold the same copies.
- **create** takes one entry of `input` per instance. A property left out takes
  its `default_value`. The instance is validated as a whole before it is stored.
  A `shared_by_name` schema requires `name`; any other shared schema gets a
  generated `id`.
- **update** gives the i-th matched instance the patch `input[i mod n]` for n
  entries: one entry patches every match, several entries cycle over them. A
  patch changes only the properties it names. A key or a `constant` property
  cannot be patched. An `update` without `input` is refused.
- **delete** removes the matched instances and everything they own. A relation
  pointing at a removed instance is cleared on the other side.
- `update` and `delete` without `filters` act on every instance of the schema.

### Result

A command answers with five lists of instances:

| List | Holds |
| --- | --- |
| `before` | The matched instances as they were; empty for a `create` |
| `after` | The instances as they are; empty for a `delete` |
| `cascade-deleted` | Instances removed because their owner was removed |
| `updated-before` | Instances of other schemas changed as a side effect, as they were |
| `updated-after` | The same instances, as they are |

`result.properties` lists the properties kept in every returned instance; `[]`
keeps the key only, absent keeps all. `name` and `id` are always kept.
`result.before` says whether `before` and `updated-before` are filled: `false` by
default for a `query`, `true` for the other kinds.

### Text operations

A patch value for a `string` or `markdown` property may edit the current value
in place instead of replacing it:

```ts
{ kind: "update", schema: "task", filters: { id: "t2" },
  input: { title: { replace: { find: "draft", with: "final" } } } }
{ kind: "update", schema: "task", filters: { id: "t2" },
  input: { title: { append: " (v2)" } } }
```

- `find` is a non-empty literal, case-sensitive, matched in the current value.
  It must occur exactly once, otherwise the update is refused; `all: true`
  replaces every occurrence and requires at least one.
- `append` adds to the end with no separator.
- A text operation is refused inside a `create` and on a property that is not a
  single-valued `string`.

## Filters

A filter is a mapping at every level. A key is a property path, `and`, `or` or
`not`. A literal value means `eq`; an object holds `operator: operand` pairs,
and several operators on one property are and-ed.

```ts
filters: {
  and: [
    { status: "open" },
    { or: [{ assignee: "alice" }, { priority: { gte: 3 } }] },
    { not: { tags: { contains: "archived" } } },
  ],
}
```

| Operator | Applies to | Matches when |
| --- | --- | --- |
| `eq`, `ne` | scalar; relation (by key) | equal, not equal |
| `lt`, `lte`, `gt`, `gte` | number, integer, date, date_time, time | ordered comparison |
| `in` | scalar; relation | the value is one of an array |
| `contains` | array property; string | the array has the element, the string has the substring |
| `matches` | string | the value matches the regexp |
| `exists` | relation; array | the relation is not null, the array is not empty |

- A property path is dot-separated and crosses relations: `assignee.team.name`.
- A relation is compared with the **key** of its target, not the instance.
- A bare array is not a set of alternatives: write `{ in: [...] }`. On a property
  that is not an array, a bare array is refused.
- `and: []` is true, `or: []` is false, `{}` matches every instance.
- A filter that is an array or a string, or an `and` that is not an array, is
  refused before any instance is read.

## Scripts

A script runs commands in order on one dataset. A command names its result with
`as`; a later `input` or `filters` reads it with a placeholder.

```ts
await runScript(doc, { commands: [
  { as: "new_task", kind: "create", schema: "task", input: [{ title: "Ship" }] },
  { kind: "create", schema: "comment",
    input: [{ task: "${new_task.after.0.id}", author: "bob", body: "Linked" }] },
] });
```

- The result of a script is the result of its last command.
- `as` is only needed for a value not known in advance, such as a generated
  `id`. A `shared_by_name` instance is referenced by the name you chose.
- A placeholder is `${name.path}`; in a path over an array, `0` selects an entry,
  `*` maps the rest of the path over every entry, and a name alone means entry
  `0`.
- A placeholder that names an `as` not yet run is refused. When a command fails,
  the script stops and the commands already run are not rolled back: wrap the
  script in a transaction to make it atomic.
- A `ScriptSession` (`createScriptSession(locator)`) runs one command at a time and
  keeps the named results in `variables`. It loads the model when it opens.

## Authoring a model

A schema and a scalar type are authored as JSON and created through an upgrade
locator. A key of an authored schema or property that the meta-model does not
declare is a **constraint**; `true` switches a boolean one on.

```ts
const upgrade = await createUpgradeLocator("js:app");
await runScript(upgrade, { commands: [
  { kind: "create", schema: "scalar_type", input: [
    { name: "task_status", extends: "string", enum: ["open", "in_progress", "done"] },
  ] },
  { kind: "create", schema: "schema", input: [
    { name: "person", shared_by_name: true, properties: [
      { name: "name", type: "identifier" },
      { name: "email", type: "email" },
    ] },
    { name: "task", is_root: true, ui_access: "editable", properties: [
      { name: "title", type: "string", mandatory: true },
      { name: "status", type: "task_status", default_value: "open" },
      { name: "tags", type: "[string]" },
      { name: "assignee", type: "person", inverse_name: "assigned_tasks",
        inverse_is_array: true },
    ] },
    { name: "comment", properties: [
      { name: "task", type: "task", mandatory: true, owner: true,
        inverse_name: "comments", inverse_is_array: true },
      { name: "body", type: "markdown" },
      { name: "created_at", type: "date_time", default_value: "${now()}" },
    ] },
  ] },
] });
await upgradeDataset("js:app", upgrade);
```

Create a scalar type before the schemas that name it.

### Schemas and keys

| Constraint | Effect |
| --- | --- |
| `shared_by_name` | Instances are shared and keyed by their `name` |
| `is_root` | Instances are not owned; the dataset owns them |
| `embedded` | Instances live inside their owner and are not shared |
| `singleton` | One instance in the dataset |
| `constant` | Instances are immutable after creation |
| `extends: "schema"` | Inherits the properties and constraints of another schema |
| `ui_access` | `hidden`, `read_only` (default) or `editable`: how a user interface may expose the instances |

- A schema that is shared but not `shared_by_name` gets a generated `id`; `id`
  and `key` are reserved property names. The key of an instance cannot change.
- A schema that is neither `is_root` nor `embedded` is owned: each instance has
  exactly one owner, through a relation marked `owner`. An instance left with no
  owner is deleted.
- `ui_access` is a hint for user interfaces. Commands ignore it, and `uiAccessOf`
  computes the effective level of a schema or of one of its properties.

### Properties and scalar types

| Key | Effect |
| --- | --- |
| `type` | `string`, `number`, `integer`, `boolean`, a scalar type, a schema (a relation), `[type]` for an array |
| `default_value` | Value taken when the property is left out; may hold a `${...}` placeholder |
| `mandatory` | A relation cannot be null |
| `constant` | Fixed at creation |
| `is_array`, `min_length`, `max_length` | Array of scalars, and its bounds |
| `ui_access` | Level of this property, never above the schema's |

A scalar type refines a base type: `enum`, `pattern`, `min_length`, `max_length`,
`minimum`, `maximum`, `exclusive_minimum`, `exclusive_maximum`, `multiple_of`,
`markdown`.

### Relations

A relation is a property whose type is a shared schema; its value is the key of
an instance of that schema or of a schema extending it. It may be null, and it is
single-valued.

| Constraint | Effect |
| --- | --- |
| `mandatory` | The relation cannot be null |
| `owner` | The target owns this instance |
| `inverse_name` | Generates the inverse relation on the target schema |
| `inverse_is_array` | The inverse relation holds several instances |

The only way to reach several instances is an inverse relation with
`inverse_is_array`. A many-to-many link is a schema of its own, holding one
relation to each side. An inverse relation is read, filtered and written like a
declared one, and is never stored.

### Placeholders

A `${...}` placeholder in a `default_value` resolves when an instance is
created, in the order of the properties. A path starts at `this` (the instance
under construction) and the functions are `to_display_name(s)`, `now()`,
`year(d)`, `month(d)` and `day(d)`.

## Errors

A failing call rejects, and the error names one of these causes:

| Cause | When |
| --- | --- |
| `unknown_persistent_format` | The format of a locator is not registered |
| `dataset_not_found`, `dataset_already_exists` | A locator resolves to no dataset, or already to one |
| `invalid_dump` | A dump does not parse or does not follow the meta-model |
| `unknown_schema` | `schema` names no schema of the model |
| `unknown_property` | A property path or `result.properties` entry does not exist |
| `constraint_violation` | An `input` is malformed or breaks a constraint of its schema |
| `unknown_relation_target` | A relation value is not the key of an instance of its schema |
| `invalid_filter`, `invalid_operator`, `type_mismatch` | The filter has the wrong shape, operator or value type |
| `empty_input` | An `update` has no `input` |
| `text_not_found`, `text_not_unique` | A `replace` finds no occurrence, or several without `all` |
| `unknown_reference` | A placeholder names an `as` that has not run |
| `not_upgrade_locator`, `upgrade_locator` | A schema command off an upgrade locator, a data command on one |
| `incompatible_upgrade` | A change cannot be applied to the stored instances |
| `transactions_not_supported`, `no_transaction_in_progress`, `transaction_id_mismatch`, `transaction_not_outermost`, `transaction_prepared` | A transaction call at the wrong moment, or on a format without transactions |
| `stale_delta`, `invalid_delta` | A `revert` whose delta no longer matches the dataset, or is not a delta |

## Examples

One model, `person`, `task` and `comment` as in Authoring a model, in the dataset
`doc = "js:app/doc1"`. `t1`, `t2` and `c1` stand for generated ids.

**Create** people, then tasks; unset properties take their defaults.

```ts
await runCommand(doc, { kind: "create", schema: "person", input: [
  { name: "alice", email: "alice@example.com" }, { name: "bob" },
] });
await runCommand(doc, { kind: "create", schema: "task", input: [
  { title: "Design", assignee: "alice", tags: ["design"] },
  { title: "Write", assignee: "bob" },
] });
```

**Create an owned instance.** `task` is given by key; the owner `t1` comes back
in `updated-before` and `updated-after` because its `comments` changed.

```ts
await runCommand(doc, { kind: "create", schema: "comment",
  input: [{ task: "t1", body: "Cover scalar types too?" }] });
```

**Query** with a filter and a narrowed result.

```ts
const { after } = await runCommand(doc, {
  kind: "query", schema: "task",
  filters: { assignee: "alice", status: { in: ["open", "in_progress"] } },
  result: { properties: ["title", "status"] },
});
```

**Update** one instance, then every open task with cycling patches.

```ts
await runCommand(doc, { kind: "update", schema: "task",
  filters: { id: "t2" }, input: { status: "done" } });
await runCommand(doc, { kind: "update", schema: "task", filters: { status: "open" },
  input: [{ status: "in_progress" }, { status: "in_progress", priority: 1 }] });
```

**Delete** with a cascade: `c1` comes back in `cascade-deleted`.

```ts
await runCommand(doc, { kind: "delete", schema: "task", filters: { id: "t1" } });
```

**Dump and restore** a dataset, into another format if needed.

```ts
const dump = await dumpDataset(doc, "json");
await restoreDataset("js:app/doc2", dump, "json");
```

**Script**, **upgrade** and **transaction**: see Scripts, Upgrading a model and
Sessions and transactions.
