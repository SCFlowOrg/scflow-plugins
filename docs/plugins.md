# Writing a plugin

A plugin is a JavaScript module with a default export. It can be bundled with
the app (`src/plugins/*`) or loaded at runtime from a URL or a local file — both
use exactly the same API.

```js
export default {
  id: "my-plugin",
  name: "My plugin",
  version: "1.0.0",
  description: "What it does",

  setup(ctx) {
    // Own persisted state + model data (namespaced to this plugin)
    const slice = ctx.slice({ items: [] });

    // Declare the data shape (shown in the Registry panel)
    ctx.defineModel({ id: "item", fields: { id: "string", label: "string" } });

    // The only place state may change
    ctx.registerHandler("my-plugin/item.add", ({ payload }) => {
      slice.set((prev) => ({ items: [...prev.items, payload] }));
    });

    // A named action, optional shortcut, shown in the command palette
    ctx.registerCommand({
      id: "my-plugin.add",
      title: "My plugin: Add item",
      shortcut: "mod+i",
      event: "my-plugin/item.add",
      payload: { id: "1", label: "Hello" },
    });

    // UI into a surface: topBar | leftSidebar | rightPanel | bottomPanel | statusBar
    ctx.contribute({
      id: "panel",
      surface: "leftSidebar",
      title: "My panel",
      order: 20,
      component: () => {
        const { items } = slice.use();               // subscribe to own slice
        return items.length + " items";
      },
    });

    // A document view that work-area tabs can open
    ctx.registerView({ id: "editor", component: ({ params }) => null });

    // Replace a platform capability, e.g. a different file load/save
    ctx.provideService({
      files: {
        openTextFile: async () => ({ name: "demo.txt", contents: "from a plugin" }),
        saveTextFile: async () => ({ name: "demo.txt" }),
      },
    });

    // Observe without changing state
    ctx.on("shell/ready", (event) => console.log(event.payload));
  },

  dispose() {
    // clean up timers, listeners you created yourself
  },
};
```

## Shell UI components (index)

The shell provides the UI; a plugin declares what it wants. This is only an
index — each component is documented in its own section, which stays the single
source of truth.

| `ctx.ui.*`    | Declarative form in `ui.json` | What it is                                     | Section                                          |
| ------------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| `Toolbar`     | `toolbars` + `placements`     | Command bar (global, per tab, per panel)       | [Menus, toolbars and command placements](#menus-toolbars-and-command-placements) |
| `ContextMenu` | `menus` (`contextMenu`)       | Right-click menu bound to a context            | [Menus, toolbars and command placements](#menus-toolbars-and-command-placements) |
| `Tree`        | `panel.tree`                  | Reactive tree fed by a slice path              | [Trees, lists and declarative panels](#trees-lists-and-declarative-panels) |
| `List`        | `panel.list`                  | Backward-compatible one-level tree alias       | [Trees, lists and declarative panels](#trees-lists-and-declarative-panels) |
| `Table`       | `panel.table` / view tables   | Typed columns using registered value types     | [Tables](#tables)                                |
| `Graph`       | `panel.graph` / view graphs   | Positioned nodes, directed edges and swimlanes | [Graphs](#graphs)                                |
| `Form`        | `panel.form`                  | Property editor for the current selection      | [Property panels](#property-panels)              |

Menus in the top bar, settings forms and value editors are rendered by the
shell too, from declarations only — see [Settings](#settings) and
[Value types](#value-types).

## Flow


```text
UI action -> ctx.emit(event) -> handler -> (model change) -> slice.set -> UI refresh
```

UI never writes state directly. It emits an event; a handler decides what
happens. Every event is visible live in the Events panel.

## Transactions

A **primary** event is one that carries an origin: `{ origin: "ui" }` for a user
action (later, `"macro"`). The bus opens a *transaction* on a primary event and
keeps it open for every event that cascades from it, including `async` handlers.

While a transaction is open:

- store writes are buffered — handlers see them via `slice.get()`, but no
  component re-renders yet;
- on success everything is published in one refresh;
- on failure everything is dropped, so the UI never shows a partial state.

Always pass `{ origin: "ui" }` when you emit from your own UI:

```js
onClick: () => ctx.emit("notes/document.select", { docId }, { origin: "ui" }),
```

Commands, menus, toolbars and shell buttons already emit with a `"ui"` origin.

Subscribe to the boundaries to snapshot and restore your own model:

```js
ctx.onTransaction({
  onBegin: (info) => { /* snapshot your model */ },
  onPrepareCommit: async (info) => { /* phase 1: persist, throw to veto */ },
  onCommit: (info) => { /* writes are published: record undo, etc. */ },
  onRollback: (info, error) => { /* writes were dropped: restore */ },
});
```

### Lifecycle and two-phase commit

```text
primary event
  -> onBegin          may be async: the event is dispatched once all resolve
  -> handlers         cascades and async handlers are awaited
  -> onPrepareCommit  may be async (database, file…); throw/reject to veto
  -> onCommit | onRollback   synchronous; store published or dropped
```

`onPrepareCommit` is phase 1: flush your I/O there. If any participant
rejects, the whole transaction rolls back and **every** participant gets
`onRollback`, including those that already prepared — undo your I/O there.
Store writes are dropped by the kernel, but a model kept outside the store
(Notes keeps text and tasks in memory) must be restored by the plugin.

Transactions never nest. A primary event emitted while a transaction is open
(a user click during an async save) is queued and runs in its own, fresh
transaction once the current one has settled. Emitting `{ origin: "ui" }` from
a handler is therefore discouraged: it will not join the current work.
`kernel.transactions.waitSettled()` waits for the queue too.

Notes demo: *Notes → Demo: make the next change fail to save*, then edit a
note — the fake database refuses the change after 400 ms and the note reverts.

A handler can also fail the current transaction explicitly with
`tx.fail(error)` from its context, or simply throw.

The kernel emits `transaction/started`, `transaction/committed` and
`transaction/failed`; the Events panel shows the transaction id per event.

### Undo / redo belongs to the plugin

The kernel has no undo stack. A transaction is the natural atom for one, so a
plugin records history in `onCommit`. The Notes plugin keeps one stack pair per
document (title, text, tasks and precedences as they were before each committed
transaction, see `packages/notes-core/history.ts`) and contributes its own
`notes-tsx.undo` / `notes-tsx.redo` commands with `mod+z` / `mod+shift+z`, placed
in its menu and in the editor toolbar. Undo and redo run in a transaction too, so
`onBegin` ignores its own `notes-tsx/document.undo` and `…redo` events instead of
recording a new restore point.

## Core events

| Event | Payload |
| --- | --- |
| `shell/tab.open` | `{ id?, title, viewId, params?, closeEvent?, groupId? }` — opens in the active group by default; a stable `id` restores its saved group after restart. With `closeEvent` the shell emits that event instead of closing the tab itself, so the plugin can confirm unsaved changes |
| `shell/tab.close` / `shell/tab.activate` | `{ id }` |
| `shell/tab.update` | `{ id, title?, dirty? }` |
| `shell/tab.move` | `{ tabId, groupId, index? }` — move or reorder a tab |
| `shell/tab.split` | `{ tabId, groupId, direction: "left" \| "right" \| "top" \| "bottom" }` — move a tab into a new adjacent group |
| `shell/panel.toggle` | `{ panel: "left" \| "right" \| "bottom" }` |
| `shell/status.set` | `{ text }` |
| `plugins/install.url` | `{ url }` |
| `plugins/toggle` | `{ id, enabled }` |
| `plugins/remove` | `{ id }` |
| `plugins/dependency.missing` | `{ id, toEnable, missing }` |
| `notes/document.saved` | `{ document }` |
| `notes/document.save` / `notes/document.saveAs` | `{ docId? }` — save overwrites the known path (desktop) and otherwise opens the picker |
| `notes/document.close` | `{ docId?, tabId?, force? }` — prompts when the document is dirty unless `force` |
| `notes/document.saveAndClose` / `notes/document.closeCancel` | answers of the prompt |
| `i18n/locale.set` | `{ locale }` — change the language |
| `i18n/locale.changed` | `{ locale }` — emitted after the change |


## Installing at runtime

Open the **Plugins** panel, paste a module URL (try `/plugins/clock/index.js`) or pick
a `.js` file. Installed plugins and their enabled state are saved, so they come
back on next launch. A plugin runs with the same access as the app itself —
only install from sources you trust.

## Resources (JSON, text, binary)

A plugin can load files located next to its own module through
`ctx.resources`:

```js
const data = await ctx.resources.loadJson("data/defaults.json");
const text = await ctx.resources.loadText("templates/note.md");
const bytes = await ctx.resources.loadBinary("images/logo.png"); // ArrayBuffer
const url = await ctx.resources.loadUrl("images/logo.png");      // usable in <img>
```

- Paths are **relative to the plugin's folder**. Absolute paths/URLs and any
  `..` escaping that folder are rejected.
- Where the folder is depends on how the plugin was installed:
  - **URL plugin** — sibling of the module URL, fetched over HTTP.
  - **File plugin on desktop** — the plugin's real folder on disk.
  - **File plugin on the web** — the browser cannot see the folder, so each
    load asks the user to pick the file.
  - **Built-in plugin** — served from `/plugins/<id>/` in the app bundle.
- Files in `plugins/<name>/resources/` are copied next to the bundle by
  `bun run plugin:build`, so they are reachable by their relative path.
- Markdown files in `plugins/<name>/skills/` are copied to `skills/` next to
  the bundle, preserving nested paths, and loaded with the same resource API.
- Try it: install `/plugins/clock/index.js` and run **Clock: Load bundled JSON
  data** — it reads `data.json` from the same folder.

## Dependencies

A plugin can declare that it needs other plugins to be active first:

```js
export default {
  id: "notes-sync",
  name: "Notes sync",
  dependsOn: ["notes"],
  setup(ctx) {
    const notes = ctx.useApi("notes");
    if (!notes) {
      // The dependency is missing or disabled.
      return;
    }
    notes.onDocumentSaved((doc) => {
      // react to the dependency's API
    });
  },
};
```

Rules:

- `dependsOn` is a list of plugin ids.
- `ctx.useApi(id)` only works for ids listed in `dependsOn`. It returns
  `undefined` when the dependency is missing, disabled or exposes no API.
- A plugin exposes an API with `ctx.provideApi(api)` during `setup`.
  Returning the API from `setup()` does the same thing.
- Typing: ids listed in the `PluginApis` interface of `plugin-api` are typed
  without generics (`ctx.useApi("documents")` returns `DocumentsApi`). A
  plugin publishing its own API adds itself by module augmentation, in a
  type-only `api.ts` that consumers include:

  ```ts
  declare module "@app/kernel/plugin-api" {
    interface PluginApis { "my-plugin": MyApi }
  }
  ```

  `ctx.useApi<T>("other-id")` still works for untyped ids.
- If a dependency is installed but disabled, the Plugins panel offers to
  enable it. If it is not installed, you must install it first.
- Disabling or removing a plugin disables all active plugins that depend on
  it, directly or transitively.

## Web vs desktop

`ctx.getServices()` and the `services` object in handlers expose `files`,
`preferences` and `notifications`. On the web these use browser APIs; in the
Tauri desktop app they use native dialogs, real files and native
notifications. Plugin code stays identical.

## Translations (i18n)

The shell ships English and French. A plugin declares its own texts; they are
registered while the plugin is active and removed when it is disabled.

```js
export default {
  id: "clock",
  name: "Clock",
  messages: {
    en: { name: "Clock", "command.announce": "Clock: Announce the time" },
    fr: { name: "Horloge", "command.announce": "Horloge : Annoncer l'heure" },
  },
  setup(ctx) {
    ctx.registerCommand({
      id: "clock.announce",
      title: ctx.i18n.key("command.announce"), // full key, resolved by the shell
      event: "clock/announce",
    });

    ctx.emit("shell/status.set", { text: ctx.i18n.t("status.now", { time: "12:00" }) });
  },
};
```

Rules:

- Keys are automatically prefixed with the plugin id, so `command.announce`
  becomes `clock.command.announce`. `ctx.i18n.key(k)` returns that full key.
- `ctx.i18n.t(key, params)` interpolates `{name}` placeholders. Missing keys
  fall back to English, then to the key itself — so plain strings still work.
- Command titles, panel titles and status texts are translated by the shell at
  render time: pass a key, not a finished string.
- In React components, use `useT()` from `@/kernel` with the full key so the UI
  re-renders when the language changes.
- `ctx.i18n.formatDate` / `ctx.i18n.formatNumber` format with the active locale.
- The `name` key is used as the plugin label in the command palette.
- The language lives in the core store slice, so it persists on the web and in
  the desktop app. Change it with `emit("i18n/locale.set", { locale: "fr" })`.

## Settings

A plugin declares its settings; the shell builds the form in the settings
dialog (gear icon in the top bar, or `Ctrl+,` / `⌘,`).

```ts
const settings = ctx.defineSettings<{ limit: number; theme: string }>({
  title: ctx.i18n.key("settings.title"), // optional, defaults to the plugin name
  order: 20,                              // position in the section list
  settings: [
    {
      key: "limit",
      type: "number",                     // string | number | boolean | enum | color
      label: ctx.i18n.key("settings.limit"),
      description: ctx.i18n.key("settings.limitHint"),
      default: 200,
      min: 20,
      max: 2000,
      step: 20,
    },
    {
      key: "theme",
      type: "enum",
      label: ctx.i18n.key("settings.theme"),
      default: "dark",
      options: [{ value: "dark", label: ctx.i18n.key("settings.theme.dark") }],
    },
  ],
  // component: MyPanel, // optional custom panel rendered under the generated form
});

settings.get().limit;   // outside React
settings.use().limit;   // inside a component, re-renders on change
settings.set({ limit: 500 });
settings.reset();
```

Rules:

- Labels and descriptions are i18n keys, translated at render time.
- Values live in their own persisted `settings` slice, keyed by plugin id, so
  they survive disabling or reinstalling the plugin.
- The dialog never mutates state directly: it emits `settings/value.set`
  (`{ pluginId, key, value }`) and `settings/section.reset` (`{ pluginId }`);
  the kernel handlers write the store and emit `settings/changed`.
- Reading a value always overlays the saved value on the declared default, so
  adding a new setting later needs no migration.
- A `number` setting with `optional: true` may be left empty: it is stored and
  read as `""` (declare `default: ""` for "no value" by default), and a saved
  number is still read as that number, so an empty field can mean "send
  nothing".
- The shell's own `General` section (language) uses the same mechanism.

## Menus, toolbars and command placements

Commands are declared once and *placed* anywhere. The flow does not change:
a menu entry or toolbar button emits the command's event, a handler updates
the store, and a **state source** derives what the entry should look like.

```ts
import { fromSlice } from "@/kernel"; // bundled plugins; runtime plugins receive nothing extra

// 1. Declare the command, with an icon and (optionally) a default state.
ctx.registerCommand({
  id: "notes.save",
  title: ctx.i18n.key("command.save"),   // shown in the palette, menus, tooltips
  shortcut: "mod+s",
  event: "notes/document.save",
  icon: Save,
  state: fromSlice(slice, (state, context) => ({
    enabled: Boolean(targetDoc(context, state)?.dirty),
    icon: targetDoc(context, state)?.dirty ? Save : CheckCircle2,
  })),
});

// 2. Place it.
ctx.place({ commandId: "notes.save", menu: "file", group: "save", order: 30 });
ctx.place({ commandId: "notes.save", toolbar: "view:notes:editor", payload: docPayload });
ctx.place({ commandId: "notes.save", menu: "notes.document", payload: docPayload });

// 3. Menus: top-level (menubar), submenu, or standalone (context / dropdown).
ctx.registerMenu({ id: "notes", title: ctx.i18n.key("menu.notes"), order: 20 });
ctx.registerMenu({ id: "notes.recent", parent: "notes", title: ctx.i18n.key("menu.recent") });
ctx.registerMenu({ id: "notes.document", title: ctx.i18n.key("menu.document"), standalone: true });
```

### Targets

| Target                              | Rendered by                                 |
| ----------------------------------- | ------------------------------------------- |
| `menu: "file"` / `"view"`           | Shell menubar (File, View are built in)     |
| `menu: "<your-menu>"`               | Your own menubar menu, submenu or context menu |
| `toolbar: "shell:main"`             | Global toolbar under the top bar            |
| `toolbar: "view:<pluginId>:<viewId>"` | Above the active editor tab of that view  |
| `toolbar: "panel:<pluginId>:<contributionId>"` | Header of that side/bottom panel |
| `toolbar: "<anything>"`             | Wherever you render `<ctx.ui.Toolbar id=… />` |
| `place({ …, dropdown: "menuId" })`  | Toolbar button that opens a menu instead    |

Ids are namespaced: a view registered as `editor` by plugin `notes` is
`notes:editor`, a contribution `documents` is `notes:documents`.

### State sources

A state source is `{ subscribe(listener), get(context) }` returning any of
`{ enabled, checked, icon, title }`:

- `enabled: false` greys the entry, disables the button, and blocks the
  shortcut and the palette.
- `checked` turns the entry into a checkbox item and the button into a
  pressed toggle (the shell's panel toggles work this way).
- `icon` / `title` swap the visual per state (e.g. a check mark once saved).

Helpers: `fromSlice(slice, derive)`, `fromObservable(observable, derive)`,
`combineStates(a, b)`. A `state` on a placement overrides the command's own
state for that placement only.

### Context

Every placement receives a **context**: the editor toolbar passes
`{ tabId, params }` of the active tab, `ctx.ui.ContextMenu` passes whatever
you give it. Both `payload` and `state.get` may be functions of that context,
so one command can target "the active document" from the File menu and "the
document under the pointer" from a context menu.

```tsx
const { ContextMenu, Toolbar } = ctx.ui;

<ContextMenu menuId="notes.document" context={{ docId: doc.id }}>
  <li>{doc.title}</li>
</ContextMenu>

<Toolbar id="notes:inline" context={{ docId }} />
```

Hovering a toolbar button shows the command title and its shortcut. Adjacent
entries with a different `group` are separated. Everything a plugin registers
is removed when it is disabled.

## Value types

A **value type** describes how one kind of value is displayed and edited. The
shell ships: `text`, `multiline`, `email`, `number`, `boolean`, `color`,
`enum`, `icon`, `status`, `date`, `weekday`, `month`, `month-year` and `duration`.

`icon` lists every registered icon live — shell icons, graph silhouettes and
icons plugins define via `ctx.ui.define({ icons })` — with a glyph preview.
Config: `{ allowEmpty?: boolean, allowNone?: boolean, defaultLabel?: string, kinds?: ["icon" | "silhouette"] }`. `allowNone` adds a "None" choice stored as `"none"`, meaning "no icon at all" (the empty value keeps meaning "owner default").
Money and quantity are intentionally left to plugins, since they need real
currency / unit data.

`color` opens a swatch picker (curated "status" and "category" tone groups, a
hex field and the native picker). The value is always stored as a plain
`#rrggbb` string. A plugin may rename or replace the groups per field with
`config: { groups?: ColorSwatchGroup[] }` (`{ id, title, swatches: [{ value,
name }] }`; `title` and `name` are i18n keys), e.g. a supply-chain plugin can
show "Risk" / "Flow domain" instead of the defaults:

```json
{ "key": "color", "type": "color", "label": "scflow.color",
  "config": { "groups": [
    { "id": "risk", "title": "scflow.colors.risk",
      "swatches": [{ "value": "#dc2626", "name": "scflow.colors.high" }] }
  ] } }
```

```tsx
ctx.registerValueType<Priority, void>({
  id: "priority",                     // becomes "myplugin:priority"
  name: ctx.i18n.key("type.priority"),
  description: ctx.i18n.key("type.priorityHint"),
  format: (value, { size, t }) =>
    size === "short" ? t(`priority.${value}.short`) : t(`priority.${value}.long`),
  parse: (raw) => raw as Priority,
  Editor: PriorityEditor,             // optional; a text field is used otherwise
  Display: PriorityBadge,             // optional; `format` is used otherwise
});
```

- `format(value, context)` gets `size` (`"short"` for lists, badges and
  toolbars, `"detailed"` for cards and forms), the active `locale`, `t`,
  `formatDate` and `formatNumber`.
- `Editor` never writes state: `onChange` reports the draft, `onCommit` the
  validated value. The caller emits the event.
- A surface can render a reactive typed value without a plugin component via
  `panel.value`: provide its `type`, a `value` selector, and optionally
  `hideWhenFalsy`, `size`, `config`, or `className`.

Use them anywhere in your own UI:

```tsx
import { ValueDisplay, ValueEditor, GeneratedForm } from "@/kernel";

<ValueDisplay type="duration" value={{ value: 2, unit: "quarter" }} />
<ValueEditor type="date" value={day} onChange={setDraft} onCommit={commit} />
<GeneratedForm fields={fields} values={values} onChange={emitChange} />
```

`duration` values are `{ value: number, unit }` with unit in minute, hour,
day, week, month, quarter, year; `toMinutes` and `compareDurations` keep
durations in different units comparable.

### Value types in settings

A setting's `type` may be any registered value type id, with an optional
`config`:

```ts
ctx.defineSettings({
  title: ctx.i18n.key("settings.title"),
  settings: [
    { key: "reviewEvery", type: "duration", label: ctx.i18n.key("settings.every"),
      default: { value: 1, unit: "month" } },
  ],
});
```

## Tables

A plugin describes a table by its **columns** — a title, an optional
description and a registered value type — and passes the rows. The shell
renders each cell with the column's type; an editable cell opens that type's
editor on double-click (or Enter) and reports the validated value. The table
never writes state: you emit an event, a handler updates the store.

```tsx
const { Table } = ctx.ui;

const columns = [
  { key: "title", type: "text", title: ctx.i18n.key("table.title"),
    description: ctx.i18n.key("table.titleHint"), editable: true, width: "w-64", order: 10 },
  { key: "due", type: "date", title: ctx.i18n.key("table.due"), order: 20 },
  { key: "effort", type: "duration", title: ctx.i18n.key("table.effort"), order: 30 },
];

<Table
  columns={columns}
  rows={rows}                       // [{ id, title, due, effort }, …]
  emptyText={ctx.i18n.key("table.empty")}
  onRowClick={(rowId) => ctx.emit("notes/document.select", { docId: rowId })}
  onCommit={(rowId, key, value) =>
    ctx.emit("notes/document.rename", { value, context: { docId: rowId } })}
/>
```

- A column's `type` is any registered value type id, including plugin types.
- `title` / `description` are i18n keys, translated at render time; the
  description shows as the header tooltip.
- Without `editable: true` (or without `onCommit`) the column is read-only.
  Escape cancels an edit in progress. `onRowClick` only fires on read-only
  cells, so it never fights with the double-click that starts an edit.
- `config` is passed to the value type (enum options, duration units…).
- A row is identified by its `id` field; `idKey` names another field.
- In TypeScript you can also import `ValueTable` from `@/kernel` directly.
- Try it: install `/plugins/notes-tsx/index.js` and run **Notes: Documents table** — the
  title column is editable and reuses the rename event.

### Sorting, large and asynchronous data

Clicking a header cycles the sort: ascending, descending, none. The sort is
saved with the table's per-view state, like column widths. Only the visible
rows are drawn (virtualized), so long tables stay fast.

A `tables` binding gives either the whole row list (sorted in memory by the
shell) or a **paged provider**, sync or async, for a database or a server:

```ts
ctx.ui.define({
  tables: {
    customerRows: {
      async getRows({ offset, limit, sort }, context) {
        const { rows, total } = await db.query(context.viewId, { offset, limit, sort });
        return { rows, total };
      },
      subscribe: (listener) => db.onChange(listener), // drop cached pages
    },
  },
});
```

The table asks pages of 100 rows covering what is on screen, draws
placeholders while they load, and asks again when the sort changes or
`subscribe` fires. With a provider, sorting is yours: honour `request.sort`.

### Adding and deleting rows

Two table-level flags turn on a control column on the left. They are
independent of the per-column `editable` flag, which is what makes a cell
editable — including in the input row.

```tsx
<Table
  columns={columns}
  rows={rows}
  creatable                      // input row on top, with a "+" button
  deletable                      // checkboxes + trash button (Delete key)
  onCreate={(values) => ctx.emit("notes-tsx/task.add", { docId, task: values })}
  onDelete={(rowIds) => ctx.emit("notes-tsx/task.remove", { docId, taskIds: rowIds })}
/>
```

- `creatable` shows an extra row on top of the existing ones: every editable
  column is filled there with its type's editor, and the `+` button of the
  control column reports the collected values as one object through
  `onCreate` (Escape clears the input row). It stays disabled until something
  is typed, and the row is cleared once the values are reported.
- `deletable` gives each row a checkbox — plus a "select all" checkbox in the
  header — and a trash button that reports the checked row identifiers through
  `onDelete`. The `Delete` key does the same when the table has focus and no
  cell is being edited.
- Same rule as everywhere: the table **emits**, the handler **writes**. The
  table creates and deletes nothing by itself, and forgets a selected
  identifier as soon as that row leaves the data.
- Try it: install `/plugins/notes-tsx/index.js`, create a note, unfold it in
  the Notes panel and open **Tasks** — name, description, due date and a done
  checkbox, with creation and deletion enabled.

### Filters, column manager and auto-fit

Every table gets a compact toolbar, with nothing to declare:

- **Filter** shows a filter row under the header. The editor follows the
  column: options in `config.options` → multi-choice, `boolean` → yes/no,
  `number`/`integer`/`percent`/`duration`/`currency` and `date`/`datetime` →
  min/max range, anything else → "contains" on the value text. Active
  filters show as removable chips. Set `filterable: false` on a column to
  opt out.
- **Columns** opens a small table of every column: drag a row to reorder,
  tick to show/hide, tick the right checkboxes and **Fit selection** to
  auto-fit a subset.
- **Fit** auto-fits every visible column; double-clicking a header edge or
  the header context menu fits one column (widest rendered cell, 60–480 px).

Filters live in the per-view state (`TableViewState.filters`,
`filterRowVisible`) like order, widths and sort. In-memory rows are filtered
by the shell (`filterTableRows`); a paged `TableDataProvider` receives them in
`request.filters` and applies them itself (`arrayTableProvider` already does).

### Sub-rows (hierarchical tables)

Add `children` to a table declaration to fold sub-items under each row:

```json
"children": {
  "rows": { "ref": "subtaskRows" },
  "hasChildren": "subtaskCount",
  "createKey": "name",
  "createEvent": "my-plugin/sub.add",
  "commitEvent": "my-plugin/sub.update",
  "deleteEvent": "my-plugin/sub.remove",
  "selectEvent": "my-plugin/sub.select"
}
```

- A chevron unfolds a row; unfolded rows are kept in per-view state (`expanded`).
- `rows` is a `tables` binding evaluated with the view context plus `parentId`,
  only for unfolded parents. Children use the parent's columns, by key.
- `hasChildren` names a row field (number > 0 or true). With `createKey` and a
  create event, an unfolded parent shows a "+ sub-item" input that emits
  `{ parentId, values: { [createKey]: text } }`.
- Commit / delete events default to the parent's and always carry `parentId`.
  A child click emits `children.selectEvent` (one level per selection).
- Sorting applies within each level; children stay under their parent.
  Paged providers are not unfolded (in-memory rows only).

## Graphs

A graph is a shell-rendered view of positioned nodes, directed edges and
optional swimlanes. The graph does not write state: dragging a node, selecting a
node or drawing an edge reports a user gesture, and the plugin handler decides
what to store.

```tsx
const { Graph } = ctx.ui;

<Graph
  nodes={[{
    id: "a", label: "A", position: { x: 120, y: 120 }, laneId: "todo",
    shape: "diamond", icon: { name: "check" }, labelPosition: "below",
  }]}
  edges={[{
    id: "a-b", source: "a", target: "b", kind: "primary",
    color: "#16a34a", routing: "taxi", bidirectional: true, taxiTurn: 0.6,
  }]}
  lanes={[{ id: "todo", title: "To do", x: 40, y: 40, width: 320, height: 480 }]}
  onNodeMove={(nodeId, position) => ctx.emit("tasks/move", { nodeId, position })}
  onEdgeCreate={({ source, target }) => ctx.emit("tasks/link", { source, target })}
  onEdgeRouteChange={(edgeId, route) => ctx.emit("tasks/route", { edgeId, ...route })}
/>
```

- Nodes have `id`, `label`, optional `position` (or `x`/`y`), `laneId`, `kind`,
  `payload`, `shape` and `icon`. Standard shapes are `round-rectangle` (default),
  `rectangle`, `ellipse`, `diamond` and `hexagon`; `none` displays the icon
  without a geometric body. `labelPosition` is `inside` (default), `above` or
  `below`, and is set independently on every node. An icon is either a shared
  shell icon (`{ name: "check" }`) or an image (`{ url: "https://…" }`); an
  unknown or empty icon is ignored.
- Edges have `source`, `target`, optional `id`, `label`, `kind`, `payload`,
  `color`, `routing` (`straight` or `taxi`), `bidirectional` and `taxiTurn`. The
  optional CSS `color` applies to the line and both arrowheads. With no
  routing the existing Bézier rendering remains the default. `taxiTurn` is a
  proportion from `0` to `1`, defaulting to `0.5`.
- Nodes accept an optional `subtitle`, drawn on a second line under `label`.
  Edges accept `lineStyle`: `solid` (default), `dashed` or `dotted`.
- Taxi edges accept `taxiDirection`: `auto` (default), `horizontal` or
  `vertical`. `taxiTurn` strictly between 0 and 1 is a Z route whose break
  sits at that ratio between the node centres; exactly 0 or 1 is an L route
  with one corner (axis x: 1 → corner at (target.x, source.y), 0 → at
  (source.x, target.y); axis y the other way round). The shell resolves the
  drawn route from the rendered node boxes (`resolveTaxiRoute` in
  `src/kernel/graph-taxi.ts`): a Z break is kept inside the free gap between
  the nodes; when no gap exists on that axis an automatic direction uses the
  other axis, otherwise the nearest L is drawn; intersecting nodes get a
  straight line, so a route is never hidden inside a node.
- Shared icons include business objects (`ship`, `plane`, `train`, `truck`,
  `warehouse`, `factory`, `cpu`, `package`, `container`, `globe`, `store`,
  `shoppingCart`, `handshake`, `banknote`…); silhouettes add `ship`,
  `airplane`, `train`, `chip`, `package`, `shopping-cart`, `globe`,
  `container`, `handshake`, `money`, `document` and `flask`.
- Annotations (`GraphAnnotation`) are free texts drawn over the graph:
  `{ id, text, target?, offset, style?, color?, width? }`. `text` supports
  `**bold**`, `*italic*`, line breaks and emoji. `target` is `{ type: "canvas" }`
  (default) or `{ type: "node" | "edge" | "lane", id }`; the text sits at
  `offset` from the anchor (node centre, edge middle, lane top-left corner) and
  follows it when that element moves. An annotation whose target is missing is
  hidden. Dragging one emits `annotationMoveEvent` with
  `{ annotationId, offset }`; the target never changes from the UI, only
  plugin handlers re-attach an annotation. Declare them with `annotations`
  (a value source) on `panel.graph` / graph views.
  A click without dragging emits `annotationSelectEvent` with
  `{ annotationId }` (publish it as a selection to edit it in Properties);
  ids of selected annotations are ringed and sent as `annotationIds` in
  `removeEvent` on Delete.
- Lanes are HTML overlays (`id`, `title`, `x`, `y`, `width`, `height`) aligned
  with the graph viewport; they are visual containers, not graph parents.

**Graph legend.** A graph view's `config` (or `panel.graph`) accepts an optional
`legend`. Plugins define its meaning explicitly; the shell does not infer
categories from nodes or edges. The legend stays fixed in a viewport corner,
independent of zoom and pan. Users can hide/show it, choose any of the four
corners and fold each section. These preferences belong to the individual tab's
view state and are included in `ctx.views.capture()` / `restore()`.
Fit All frames nodes, edges and lanes in an unobstructed region beside or below
the visible legend (above it for bottom corners), choosing the region with the
largest usable scale. Opening, closing, repositioning or resizing the legend
automatically refits the graph; a hidden legend restores the full viewport.

```json
"legend": {
  "title": "legend.title",
  "position": "top-right",
  "defaultVisible": true,
  "sections": [
    {
      "id": "facilities", "title": "legend.facilities",
      "items": [
        { "id": "factory", "label": "legend.factory", "kind": "node",
          "shape": "rectangle", "icon": { "name": "factory" }, "color": "#16a34a" }
      ]
    },
    {
      "id": "flows", "title": "legend.flows", "defaultCollapsed": false,
      "items": [
        { "id": "road", "label": "legend.road", "kind": "edge",
          "lineStyle": "dashed", "color": "#2563eb", "bidirectional": true }
      ]
    }
  ]
}
```

Public contracts: `GraphLegendDefinition`, `GraphLegendSection`,
`GraphLegendItem`, `GraphLegendPosition`, `GraphLegendState`, exported from
`@app/kernel/plugin-api`. `position` is `top-left`, `top-right`, `bottom-left`
or `bottom-right` (default `top-right`); `defaultVisible` defaults to true.
Section `items` may also be `{ "ref": "legendItems" }` or another value selector,
registered under `ctx.ui.define({ values: { legendItems: ... } })`; TypeScript
declarations accept an array or `ValueSource<GraphLegendItem[]>`. Sources receive
the view context, including document parameters. Titles are i18n keys. Static
item labels/descriptions are qualified by the manifest; reactive item text must
use qualified keys, or set `translate: false` on the section for literal text.
The entire section list can also be reactive: `legend: { sections: { ref:
"graphLegendSections" } }` in `ui.json`, or `sections:
ValueSource<GraphLegendSection[]>` in TypeScript. Register the source under
`ctx.ui.define({ values: { graphLegendSections: ... } })`. It receives the same
view context (`tabId`, `viewId`, `pluginId`, document `params`), so the plugin can
project only sections and items relevant to the active graph. Returning `[]`
removes all sections without removing the show/hide and position controls.
Returned sections are runtime contracts, not manifest fragments: use qualified
i18n titles, and item arrays or actual `ValueSource<GraphLegendItem[]>` instances
(not nested `{ ref: ... }` selectors). Keep section IDs stable to preserve collapse
preferences across updates; new IDs start from `defaultCollapsed`.

```ts
ctx.ui.define({ values: {
  graphLegendSections: ctx.states.valueFrom(slice, (state, context) =>
    projectLegendSections(state, context)),
} });
```

An item's `kind` is `node` (default, shape/icon preview), `edge` (stroke and
arrows), or `color` (swatch); `description` is optional. Legend entries are
read-only, not graph elements, and never emit selection or mutation events.
Notes includes a minimal task/precedence legend as a working example.
- If `onNodeMove` is present, nodes can be dragged. If `onEdgeCreate` is
  present, the link button lets the user click a source node then a target node.
- In `ui.json`, `panel.graph` accepts `nodes`, `edges`, optional `lanes`,
  `selectedId`, `readonly`, `emptyText`, `className`, `moveEvent`,
  `createEdgeEvent`, `edgeRouteEvent` and `selectEvent`. Graph data can come from slice paths or
  from named bindings registered with `ctx.ui.define({ graphNodes, graphEdges,
  graphLanes })`.
- Try it: install `/plugins/notes-tsx/index.js`, create a note, add tasks, then
  open **Graph** under that note. Tasks become draggable nodes; the link button
  creates precedence arrows between tasks.
- Saving that note writes one JSON file containing the text, the tasks (with
  their graph positions) and the precedence edges — see `packages/notes-core/note-file.ts`

**Lane selection.** Declare `laneSelectEvent` to receive
`{ laneId, context, ...params }` when a lane header is clicked with less than
5 CSS pixels of pointer movement. Dragging still moves the lane/group and
does not select it. The direct `Graph` callback is `onLaneSelect(laneId)`.
Selection works in read-only graphs too; plugins decide whether properties
are editable. Include lane IDs in the existing `selectedIds` source to
highlight their frames. Publish the owning entity, not shell state:

```ts
ctx.registerHandler<{ laneId: string; docId: string; context: { tabId: string } }>(
  "example/lane.select", ({ payload }) => {
    ctx.selection.set(payload.context, {
      kind: "example:status",
      ids: [payload.laneId],
      context: { docId: payload.docId },
    });
  },
);
```

The existing `propertyForms` for that selection kind then edit the lane's
entity. Notes demonstrates this with `notes-tsx/status.selectLane` and its
status form, shared with the palette.

Swimlanes accept an optional `color` for their header and a lighter tint of
the same colour is applied to their body. `onLaneMove` and
`onLaneResize` make the header draggable and expose a resize handle. Declarative
graphs use `laneMoveEvent` and `laneResizeEvent`. A node with a `laneId` is
attached to that lane: dragging it keeps it clamped inside the lane, unless
Shift is held, in which case it is dropped freely. The move reports
`laneId: string | null` — the node's own lane without Shift, the lane under the
drop point (or `null` for none) with Shift. Moving a lane drags its nodes
along live; `onLaneMove(laneId, position, { delta, nodeIds })` (declarative
payload `{ laneId, position, delta, nodeIds }`) lets the plugin shift those
nodes by `delta` to persist their relative positions. Resizing never moves nodes
of the resized lane.

**Lane groups.** A lane may carry `group: { id }`. Lanes sharing a group id
are a block of side-by-side lanes, with no frame or title of their own. A
grouped lane never moves alone: dragging its header moves the whole block and
reports `onLaneGroupMove(groupId, { delta, laneIds, nodeIds })` (declarative
`laneGroupMoveEvent`). **Shift-drag** of a lane edits groups: inside a group the
block splits just left of the dragged lane (nothing splits for the first lane);
near another lane or block (`LANE_SNAP_DISTANCE`) the target is highlighted and
the drop snaps beside it, top-aligned at its height — creating, extending or
merging a group. The pure `laneGroupDrop(lanes, nodes, laneId, delta)` computes
it; `onLaneGroupChange(laneId, layout)` (declarative `laneGroupEvent`, payload
`{ laneId, layout }`) carries `layout: { lanes: (GraphLaneGeometry & { groupId:
string | null })[], nodeMoves }` to apply as-is. Resizing a grouped lane gives
every lane of the group the new height and shifts the lanes on its right;
`onLaneResize(laneId, size, layout)` carries the same kind of layout.
The shell persists nothing; groups are plugin data.
When `onEdgeRouteChange` is present, the selected taxi edge shows a handle:
round on a Z break, square on an L corner. A Z break follows the pointer inside
the gap and stops at the borders; moving 24 screen px past a border switches to
the nearest L corner, and moving 24 px inside the gap switches back to a Z (the
hysteresis avoids jumps). Double-clicking the handle toggles Z ↔ nearest L.
Releasing a drag reports `(edgeId, { taxiTurn })`; a plain click reports nothing.
Declarative graphs emit `{ edgeId, taxiTurn, context, ...params }` through
`edgeRouteEvent`; the plugin remains responsible for storing the new route.

Curved edges (`routing: "curved"`, drawn as a Cytoscape unbundled bezier) carry
`curveDistance`: the signed offset in graph pixels of the single control point
from the chord midpoint (default 40; geometry in `src/kernel/graph-curve.ts`).
The selected edge shows a round handle on the curve's middle; dragging it
reports `(edgeId, { curveDistance })` through the same `edgeRouteEvent`, and a
double-click flips the bend to the other side.

Edges with an `id` are selectable: a tap emits `edgeSelectEvent` with `{ edgeId }`, and `selectedId` may hold a node or an edge id. Enum `config.options[].label` values in tables, forms and widgets are plugin i18n keys, like field labels.
  (`serializeNoteFile` / `parseNoteFile`). Opening a plain `.txt`/`.md` file
  still works: anything that is not a valid note document is read as text.

### Selections and the properties panel

The shell owns **one** properties panel on the right. Plugins never declare
it: they publish what the user selected, and contribute forms per
*selection kind*. Several plugins may contribute to the same kind (a plugin
depending on Notes can add a "Planning" section to tasks); each form becomes a
collapsible section, ordered by `order`.

**1. Publish the selection** (one per work-area tab; the panel follows the
active tab, a closed tab loses its selection):

```ts
ctx.registerHandler("my-plugin/item.select", ({ payload }) => {
  // Table: { rowId, rowIds }, graph: { nodeId, nodeIds } / { edgeId, edgeIds }.
  const ids = payload.rowIds ?? payload.nodeIds ?? [];
  ctx.selection.set(payload, ids.length ? {
    kind: "my-plugin:item",
    ids,
    context: { docId: payload.docId },    // merged into every commit payload
  } : null);
});
// Deleted entities leave every selection:
ctx.selection.prune("my-plugin:item", removedIds);
```

A compound selection publishes several entries at once, e.g. an edge and the
flow it represents: `ctx.selection.set(payload, [{ kind: "graph:edge", ids },
{ kind: "my-plugin:flow", ids: [flowId], context }])`. The properties panel
renders the forms of every entry as separate sections; each section reads and
commits only its own entry's `ids`, `kind` and `context`. `get` / `current`
return the first entry, `getAll(scope)` / `currentAll` every entry.

`ctx.selection.get(viewContext)` gives the selection of a view's tab, so the
view can highlight it: tables take `activeIds`, graphs `selectedIds`.
Tables report Ctrl/Cmd-click (toggle), Shift-click (range) and Ctrl+A in
`rowIds`; graphs report Ctrl/Cmd-tap and Shift-drag boxes in `nodeIds` /
`edgeIds`. Single-item payload fields (`rowId`, `nodeId`, `edgeId`) remain.

**2. Contribute a form** in `ui.json` (or `ctx.ui.registerPropertyForm`):

```json
"propertyForms": [{
  "id": "task",
  "selection": "task",                  // bare name => "<pluginId>:task"
  "title": "panel.task",
  "titleMany": "panel.taskMany",
  "order": 10,
  "values": { "ref": "selectedTasks" },
  "event": "notes-tsx/task.property.set",
  "fields": [
    { "key": "name",  "type": "text",  "label": "tasks.name", "multi": false },
    { "key": "color", "type": "color", "label": "tasks.color" }
  ]
}]
```

- `values` is evaluated with `{ selection: { kind, ids, context }, ...context }`
  and returns one record per selected id (or a single record).
- With several records, a field showing the same value everywhere displays it;
  a differing one shows **Multiple values** until the user clicks to set them
  all. `multi: false` keeps a field out of bulk editing.
- A commit emits `event` with `{ ...context, key, value, ids, kind, context }`.
  Apply every id in that one handler: it is one transaction, so one undo step.
  Committing an unchanged value emits nothing.
- `panel.form` / `panel.forms` still work for plugin-owned panels, but new
  plugins should use `propertyForms`.

#### Columns and fields that depend on the document

The `columns` of a table and the `fields` of a `propertyForms` entry are a fixed
list, or a value selector when they depend on the view:

```json
{ "id": "tasks", "type": "table", "config": { "rows": { "ref": "taskRows" }, "columns": { "ref": "taskColumns" } } }
```

- Register the source under `values`. It is evaluated with the placement context,
  as `rows` is; for `fields`, with the selection, as `values` is.
- It returns the same declarations as a fixed list: titles and labels are i18n
  keys. An entry with no `key` or `type` is left out.
- Return the same array while nothing changed: the table reads the source on
  every render.

#### A table of sub-items in a form

A form field of type `table` embeds a table; its `config` is a whole table
declaration (rows, columns, create / commit / delete events). Its `rows`
binding receives the form context (the selection, `docId`…), and every event
carries that context too, so the handler finds the parent in
`context.selection.ids[0]`. With several items selected the field shows a hint
instead of the table.

```json
{ "key": "subtasks", "type": "table", "label": "tasks.subtasks", "multi": false,
  "config": { "rows": { "ref": "subtaskRows" }, "creatable": true, "deletable": true,
    "createEvent": "notes-tsx/subtask.add", "commitEvent": "notes-tsx/subtask.update",
    "deleteEvent": "notes-tsx/subtask.remove",
    "columns": [{ "key": "done", "type": "boolean", "title": "tasks.done", "editable": true },
                { "key": "name", "type": "text", "title": "tasks.name", "editable": true }] } }
```

### Toolbar widgets

A placement may render an input instead of a button. It reads its value from a
source and emits an event on validation — the store is still only written by a
handler.

```ts
ctx.place({
  id: "title",
  toolbar: "view:notes:editor",
  order: 5,
  widget: {
    valueType: "text",
    label: ctx.i18n.key("widget.title"),
    width: "w-48",
    event: "notes/document.rename",     // payload: { value, context }
    value: valueFrom(slice, (state, context) => targetDoc(context, state)?.title ?? ""),
    // commitOn: "change" to emit on every keystroke; default is Enter / blur
  },
});
```

## Trees, lists and declarative panels

Most plugins should not write components at all. A tree is *described*: rows
come from a value source derived from your slice, and the shell handles
rendering, selection, `+` / `−` folding and the right-click menu. A click emits
your event — the handler is still the only place state changes. A list is simply
a tree with no children.

```ts
const tree = {
  items: valueFrom(slice, (state) =>
    state.documents.map((document) => ({
      id: document.id,
      label: document.title,          // i18n key or plain text
      icon: FileText,
      trailing: document.dirty ? "•" : undefined,
      payload: { docId: document.id },  // click payload + context-menu context
      // children: [...]               // → foldable tree
    })),
  ),
  selectedId: valueFrom(slice, (state) => state.activeDocId),
  event: "notes/document.select",
  contextMenu: "notes.document",       // a menu you declared as standalone
  emptyText: ctx.i18n.key("panel.empty"),
};
```

An item also accepts `description` (row tooltip), `badge`, `disabled`,
`children` and `defaultExpanded`.

A **panel** is then the combination of a toolbar and that tree, with no
component of yours:

```ts
ctx.contribute({
  id: "documents",
  surface: "leftSidebar",
  title: ctx.i18n.key("panel.documents"),
  icon: FileCode,
  panel: {
    toolbar: true,     // renders "panel:<pluginId>:documents" above the tree
    tree,
  },
});
```

- `toolbar: true` uses the panel's own toolbar id, so `ctx.place({ commandId,
  toolbar: "panel:notes:documents" })` fills it; pass a string to target another
  toolbar id. The panel header then stops drawing that toolbar itself.
- `component` and `panel` are exclusive: keep `component` when you really need
  custom UI (the close prompt of Notes, for example).
- The same tree is available anywhere in your own UI as `ctx.ui.Tree` (or
  `ValueTree` from `@/kernel` in TypeScript). `ctx.ui.List` / `ValueList` remain
  aliases for compatibility.
- In `ui.json`, use `panel.tree`. Existing `panel.list` files still work as the
  one-level-tree alias, but a panel cannot declare both `tree` and `list`.
- Both Notes samples declare their Documents panel this way. Notes (TSX) goes
  one level deeper: every note has two sub-items, **Text** (the editor tab) and
  **Tasks** (the table tab titled `<note> : Tasks`). Fixed sub-items like these
  cannot be expressed by a JSON selector, so its `ui.json` points at a code
  binding — `"items": { "ref": "documentTree" }` — registered with
  `ctx.ui.define({ items: { documentTree } })`.

### Declarative shape palettes

`panel.palette` groups vector shape templates into independently collapsible sections.
It is exclusive with `tree`, `list`, `graph`, `form`, `forms`, `value` and custom
components; an optional panel toolbar is still allowed. `PaletteDefinition`,
`PaletteSection` and `PaletteItem` are exported from `@app/kernel/plugin-api`.

```json
{
  "id": "shapes", "surface": "leftSidebar", "title": "palette.title",
  "palette": {
    "columns": 3,
    "selectedIds": { "ref": "selectedShapeIds" },
    "emptyText": "palette.empty",
    "sections": [{
      "id": "basic", "title": "palette.basic",
      "items": { "ref": "basicShapes" },
      "transfer": { "export": { "kind": "my-plugin/shape" } },
      "selectEvent": "my-plugin/shape.select",
      "addEvent": "my-plugin/shape.add",
      "addTitle": "palette.add",
      "defaultCollapsed": false
    }]
  }
}
```

Register `basicShapes` through `ctx.ui.define({ values: { basicShapes } })` as
a `ValueSource<PaletteItem[]>`, or read the raw item array with
`{ "from": "slice", "path": "shapes" }`. Foreign value refs are supported.
Each item has `id`, `label`, optional `shape`, CSS `color`, `icon`, `description`
and custom `data`. Section titles and `addTitle` are plugin i18n keys. Item labels
and descriptions are translated by default; set `translate: false` on a section
to display data-provided names literally (without namespacing or translation).
Shapes and outline/silhouette/URL icons use the graph contracts.
`columns` is 2 (default) or 3; `className` applies to the scrolling palette.

**Reactive sections.** `"sections": { "ref": "paletteSections" }` (or a
slice/context selector) replaces the array with a `ValueSource<PaletteSection[]>`
that the panel re-reads whenever it notifies. It yields runtime section
contracts, not manifest fragments: each section carries `items` as an array or
an actual `ValueSource<PaletteItem[]>` (no nested `ref` selectors), plus the
usual `transfer`, `defaultCollapsed`, `selectEvent`, `addEvent`, `addTitle` and
`translate`. Runtime titles, `addTitle` and item texts are used as given: pass
`ctx.i18n.key(...)` keys, or set `translate: false` to show the title and item
texts literally. Keep section ids stable: the collapsed state is kept per id.

**Filters.** `palette.filters` renders compact wrapping checkbox chips under the
panel header and above the first section:

```json
"filters": {
  "options": [{ "id": "energy", "label": "Energy", "color": "#f59e0b" }],
  "selectedIds": { "ref": "activeFlowDomains" },
  "changeEvent": "my-plugin/palette.filter",
  "mode": "multiple"
}
```

`options` may be a static array or a value selector for dynamic options. Labels
are displayed literally. Filters are controlled: a click emits
`{ selectedIds, filterId, checked, context }`; the owner stores `selectedIds`, and
its section `items` sources return the filtered items. `mode: "single"`
replaces the active option, and clicking the active option clears it. Without
`changeEvent`, options render disabled. Malformed runtime IDs/options are ignored.
Types: `PaletteFilters`, `PaletteFilterOption`.

A plain pointer drag carries one `TransferItem` using the section's exact export
kind, item id, label, source plugin id and data (custom fields plus label, shape,
color, icon and description). The graph must declare that kind in
`config.transfer.accept` and a `dropEvent`; its owning plugin creates the node
from `payload.items[0].data` at `payload.position`. The shell never creates or
persists domain objects.

Optional section `selectEvent` receives `{ id, data, sectionId, context }` on a
click/release with less than 5 pixels of movement, or keyboard activation; dragging
and cancelled gestures never select. `data` is the card's custom `data`, not the
expanded transfer template. Panel `palette.selectedIds` is an optional value source
(the same selectors as graphs) containing the IDs to highlight; the owner updates it.
Optional `addEvent` shows a small plus next to the count and receives
`{ sectionId, context }`. It opens a folded section and leaves an open section open;
it does not trigger the section toggle. `addTitle` overrides its translated tooltip.
`context` is the same placement context used when reading items/selected IDs and
carrying the transfer source, including the panel's `pluginId`.

#### Palettes as selection sources

The palette `context` also carries `selectionScope`
(`panel:<pluginId>.<panelId>`). A plugin can publish the palette selection there
— `ctx.selection.set(payload.context.selectionScope, { kind, ids, context: { docId } })`
from its `selectEvent` / `addEvent` handlers — and the shell's properties panel
follows it, even when no work-area view is open. The current selection is always
the most recently published source: clicking a palette card shows its properties,
clicking in a table or graph (or switching tabs) brings that view's selection back.
Scopes of other tabs never leak into the current selection, and the scope of a
closed tab disappears. The owning plugin stays responsible for clearing a panel
selection whose document closes (`ctx.selection.set(scope, null)`) and for
pruning deleted entities (`ctx.selection.prune(kind, ids)`). Bind the panel's
`palette.selectedIds` to the same scope so the selected cards stay highlighted.

## The interface as a JSON file (`ui.json`)

Everything declarative — translations, model, settings fields, commands, menus,
toolbars, placements and panels — can live in a JSON file next to the plugin
instead of in code. The plugin loads it explicitly from `setup()`:

```js
ctx.ui.define({ slice, icons, states, values, payloads, components });
await ctx.ui.load("ui.json");           // relative to the plugin's own folder
const settings = ctx.ui.settings();     // the handle for the declared fields
```

The manifest goes through the very same registry calls as code, so namespacing,
i18n and cleanup on disable behave identically. `ctx.ui.apply(object)` does the
same thing with an object you already have in memory.

### Sections

| Section      | What it declares                                                       |
| ------------ | ---------------------------------------------------------------------- |
| `messages`   | `{ en: {...}, fr: {...} }` — the plugin's own catalogs                  |
| `models`     | documentation of the plugin's data shapes                              |
| `settings`   | `{ order, fields: [...] }` — the settings fields                       |
| `commands`   | `id`, `title`, `event`, `shortcut`, `icon`, `state`, `payload`          |
| `menus`      | `id`, `title`, `order`, `standalone`, `parent`                          |
| `placements` | a command or a widget in a `menu` or a `toolbar`                        |
| `panels`     | a surface contribution: `toolbar` + `tree`/`list`/`graph`/`form`/`forms`/`value`/`palette`, or a named component |
| `views`      | a work-area view: `{ id, type, config }` for a view engine, or a named component |

Ids you *declare* are namespaced automatically (`"new"` becomes `"notes.new"`),
and so are toolbars (`"view:editor"`, `"panel:documents"`). References to
something the shell owns are left untouched, so `"menu": "file"` places a
command in the shell's File menu. Titles and labels are i18n keys relative to
the plugin.

### What JSON cannot hold: named references

Icons, live command state, tree rows, widget values, dynamic payloads and custom
components are registered in code with `ctx.ui.define()` and referenced by name:

```json
{ "id": "save", "title": "command.save", "event": "notes/document.save",
  "icon": "save", "state": { "ref": "saveState" },
  "payload": { "ref": "doc" } }
```

Simple cases need no code at all — small selectors read the plugin slice:

```json
{ "state": { "from": "slice", "exists": "documents" } }
{ "value": { "from": "slice", "path": "activeDocId" } }
{ "items": { "from": "slice", "path": "documents",
             "map": { "id": "id", "label": "title", "trailingWhen": "dirty",
                      "payload": { "docId": "id" } } } }
{ "payload": { "from": "context", "pick": { "docId": "params.docId" },
               "fallback": { "docId": "activeDocId" } } }
```

Icon names come from the shared icon set (`ctx.icons`) or from
`ctx.ui.define({ icons })`.

The Notes sample works this way: its whole interface lives in
`plugins/notes-tsx/ui.json`. Only handlers, the editor view, the close prompt and
undo/redo stay in code.

## Work-area views and view engines

A view opened in a work-area tab is declared with one uniform shape — no key is
privileged, and the shell has no built-in notion of "the table" or "the graph":

```json
{
  "views": [
    { "id": "tasks", "type": "table", "config": { "rows": { "ref": "taskRows" }, "columns": [] } },
    { "id": "graph", "type": "graph", "config": { "nodes": { "ref": "taskNodes" }, "edges": { "ref": "taskEdges" } } },
    { "id": "fleet", "type": "map",   "config": { "markers": { "ref": "vehicles" } } },
    { "id": "editor", "component": "editorView" }
  ]
}
```

`type` is the id of a **view engine**. The kernel registers `table` and `graph`;
any plugin adds its own:

```ts
ctx.views.registerEngine({
  id: "map",
  Component: ({ config, context, bindings }) => <LeafletView ... />,
  captureState: (tabId) => ({ center, zoom }),   // optional
  restoreState: (tabId, state) => { /* reapply */ },
  cleanup: (tabId) => { /* drop resources */ },
});
```

A plugin using a view type provided by another plugin declares that plugin in
`dependsOn`, so engines are registered before its views open. A view whose
engine is missing shows a message instead of breaking the tab.

For the two engines it ships, the shell resolves the data selectors of the
config (`{ "ref": ... }`, `{ "from": "slice", ... }`) before handing it over.
Any other type receives its `config` exactly as declared, plus the `bindings`
registered with `ctx.ui.define()`, and resolves them itself.

`captureState` / `restoreState` plug the engine into the view-state service: the
snapshot a plugin stores in its own file (`ctx.views.capture(docId)`) carries
each view's state — the tables' columns, a map's centre and zoom — and gives it
back on reopening, without the plugin knowing what is inside.

The snapshot also carries the arrangement of those tabs (`layout`): the groups,
split orientations and their relative sizes, pruned to the tabs of that one
entity. `ctx.views.restore` rebuilds the groups before reopening the tabs, so
side-by-side views come back where they were; documents already on screen keep
their own arrangement, the restored one is grafted beside the active group.


A toolbar above a view is never automatic: place commands on
`"toolbar": "view:<pluginId>:<viewId>"` and they appear at the top of that tab,
with the tab's params in the payload.

## Documents (`documents`, built-in and optional)

The `documents` plugin manages documents so business plugins do not have to:
a Documents panel (one node per open document, `•` when modified, its views
below), New / Open / Save / Save as / Close / Undo / Redo in the File menu and
the top toolbar, a "save changes?" question on close, undo / redo per
document, and the view state saved in the file.

A plugin declares `dependsOn: ["documents"]` and uses its API:

Every callback (`create`, `load`, `save`, `parseLegacy`, `snapshot`,
`restore`, `dispose`, and the extension `save` / `load` / `dispose`) may be
`async`: `documents` awaits it, so a plugin can read or write a database.
A rejected `save` cancels the save (nothing written, document stays dirty);
a rejected `dispose` is logged and the document closes anyway.

```ts
// Typed automatically: `DocumentsApi` is part of `@app/kernel/plugin-api`.
const docs = ctx.useApi("documents")!;
docs.registerDocumentType({
  id: "note", title: ctx.i18n.key("document.note"), extensions: ["json"],
  create(id) {}, load(id, data) {}, save: (id) => data, dispose(id) {},
  snapshot: (id) => data, restore(id, snapshot) {}, // undo / redo
});
docs.registerExtension({ id: "tags", save: (doc) => value, load: (doc, value) => {} });
```

Views join their document type right in their declaration — in ui.json:

```json
{ "id": "graph", "type": "graph", "document": "note", "title": "graph",
  "default": true, "config": { … } }
```

or in code: `ctx.registerView({ id: "editor", component: Editor,
document: "note", title: ctx.i18n.key("tree.text") })`.

- `document` ties the view to a document type: it appears in the **New view**
  menu of those documents only, and cannot be created elsewhere.
- `multiple` says whether a document may hold several views of this type.
  Default: `false` for `type: "table"` (a table is the access to its data:
  one per document), `true` otherwise (graphs, maps, component views).
- The Documents panel groups views by engine family — **Tables**, **Graphs**,
  **Maps**, **Other views** — each with its own icon. A single-instance type
  is one row: clicking it shows the view, creating it on first use. A
  multi-instance family lists its views (named automatically: `Graph 1`,
  `Graph 2`…) and its row carries a **+** that creates a new one. Only
  multi-instance views can be deleted; views are not renamed, and closing a
  tab only hides it.
- `default: true` marks the views created for a brand new document (the first
  declared view when none is marked). `registerDocumentType`'s `defaultViews`
  remains as an explicit override.
- The collection is lazy and reactive: a plugin depending on the type owner
  sets up after it, and its declared views are picked up as soon as it is
  activated (and withdrawn when it is disabled).

For dynamic offers (one view per entity present in the document), the
imperative API remains:

```ts
docs.registerViewTypes(
  [{ id: "tasks", viewId: "my-plugin:tasks", title: ctx.i18n.key("tasks") }],
  { viewTypesFor: (document) => [{ typeId: "tasks" }], subscribe: (fn) => off },
);
```

- A view's tab is titled `<document> · <view name>` and gets
  `params: { docId, viewKey, ...offer.params }`.
- File format: a `scflow-project` from `@scfloworg/project-file`: the envelope
  (`format`, `version`, `type`, `title`), then one key per section. The type
  owns the sections it declares (`sections`, default `data`, which holds a
  dataset), each extension one section named by its id, and `documents` the
  section `ui` (`version`, `data_version`, `views`, `viewState`). A section
  nobody declares is written back unchanged; two owners of a key are refused
  at registration. A former `app-document` converts in memory on open and is
  written in the new shape at the next save (`convertData` splits its `data`).
  When `data_version` differs from `dataVersion(docId)`, `viewExists` decides
  which views stay. Only the single-file shape is opened; files without an
  envelope go to each type's `parseLegacy`.
- Undo / redo, two strategies per document type:
  - **Transactional store (preferred):** give the type `history:
    DocumentHistory<D>`. Around every user transaction `documents` calls
    `begin(docId, eventName)` → handlers edit your store → `prepare(docId)`
    (throw to veto; return `{changed, delta}`, `D` opaque JSON) →
    `commit(docId)` or `rollback(docId)`. Undo / redo are transactions too:
    `documents` calls `revert(docId, delta)` and the delta your `prepare`
    returns then must be the inverse; it goes on the opposite stack. Stacks
    only change at commit. If `revert` throws `stale_delta` (`code` or
    `message`, see `isStaleDelta`), the transaction rolls back and that
    document's history is cleared.
  - **Fallback:** `snapshot` / `restore` — a full copy is compared at each
    transaction (simple, but costly for large documents).
  Either way a recorded change marks the document modified;
  `docs.markDirty(id)` covers other changes.
- Events: `documents/document.new {typeId?}`, `.open`, `.save`, `.saveAs`,
  `.close {docId, force?}`, `.rename`, `.undo`, `.redo`,
  `documents/view.create {docId, typeId, params?}` (shows the existing view
  of a single-instance type), `view.open`, `view.delete` (multi-instance only); notifications `documents/opened|created|saved|closed|activated`
  and `documents/view.created|view.deleted {docId, key, typeId}` — plugins
  holding per-view state (e.g. Notes' graph placements) clean it up on
  `view.deleted`.

## UI studio — editing a `ui.json` visually

The built-in **UI studio** plugin edits the manifest of another plugin. Its own
interface is declared in `src/plugins/ui-studio/ui.json`, like any other plugin.

Open the *Interfaces* panel in the activity rail, pick a plugin, and its manifest
opens in a tab:

- the tree on the left lists the manifest sections (texts, models, settings,
  commands, menus, placements, panels) and their elements;
- the form on the right edits the simple fields of the selected element (icons
  come from a list of shared and plugin-registered names), plus a JSON box for
  anything more complex;
- `+ Add` and *Remove* create or delete commands, menu entries, placements,
  panels, models and settings fields;
- **Apply** previews the edited manifest: the kernel restarts the target plugin
  and hands it your version instead of its own file, so contributions go through
  the usual path. **Reset** drops the preview and reloads the file. **Export**
  saves the result as a `ui.json` you copy next to the plugin.

The studio never writes plugin code. Handlers, custom views and the names a
plugin registers with `ctx.ui.define()` are shown as available references only.

Kernel support behind it: `ctx.ui.manifests` (every applied manifest with its
binding names) and `ctx.ui.preview(pluginId, manifest | null)`.

## Sample plugins

The app ships with a few ready-to-install examples. Paste one of these URLs into
the Plugins panel and click **Add**:

Every sample is written in TypeScript and bundled with
`bun run plugin:build <name>`; the sources live in `plugins/<name>/`.

| URL | What it demonstrates |
| --- | --- |
| `/plugins/clock/index.js` | The smallest plugin: slice, status bar contribution, JSON resource loading. |
| `/plugins/notes-tsx/index.js` | Full tabbed editor: save/save-as/close, dirty confirmation, settings, menus, toolbars, tables, task graph, undo/redo, declarative `ui.json`. |
| `/plugins/notes-sync/index.js` | Plugin dependency: it requires Notes and reuses its public API. |
| `/plugins/demo-shared-a/index.js` + `/plugins/demo-shared-b/index.js` | A package bundled once by the owner plugin and reused by the dependent one. |

## The plugin space and registries

The Plugins panel can watch a **plugin space** — a folder or URL holding several
plugins — and scan it at startup. Its settings (Plugin manager section) are:

- **Plugin space**: a URL (`https://…`, or `/plugins/` for something served by
  the app) or an absolute folder on disk (desktop only).
- **Scan on startup**: install every plugin listed in the space, disabled, each
  time the app starts. Plugins that disappeared from the space are removed.
- **Registries**: one catalogue URL per line, used by the *Discover* section.

A space is described by an `index.json` at its root; entries are relative to it:

```json
{
  "version": 1,
  "plugins": [
    { "id": "notes-tsx", "entry": "notes-tsx/index.js" },
    { "id": "demo-shared-a", "entry": "demo-shared-a/index.js" }
  ]
}
```

A registry is a single JSON file describing plugins available for import:

```json
{
  "version": 1,
  "name": "Sample registry",
  "plugins": [
    {
      "id": "notes-tsx",
      "name": "Notes (TSX)",
      "description": "Note editor built with TypeScript and React.",
      "author": "Framework samples",
      "version": "1.0.0",
      "entry": "/plugins/notes-tsx/index.js",
      "homepage": "https://example.com/notes-tsx"
    }
  ]
}
```

`entry` may be relative to the registry file. Importing copies the bundle (and
its `ui.json` when there is one) into the space and adds it to `index.json`; when
the space cannot be written to — a URL space, or the browser — the plugin is
installed directly from its URL instead, disabled. Imported plugins are never
enabled automatically: a plugin runs with the same access as the app, so enable
it yourself once you trust it.

Ready-to-try values: space `/plugins/`, registry `/sample-registry.json`.

## Writing a plugin in TypeScript and JSX (recommended)

The shell ships its own plugin tooling, so you never write a build script:

```bash
bun run plugin:new my-plugin     # scaffold plugins/my-plugin/, builds immediately
bun run plugin:build my-plugin   # bundle to public/plugins/my-plugin/
bun run plugin:watch my-plugin   # rebuild on each save
```

`plugins/notes-tsx/` is the reference for a real plugin: ordinary `.tsx`
sources, `import { FileText } from "lucide-react"`, typed slices and settings.
`bun run plugin:build notes-tsx` bundles it to `public/plugins/notes-tsx/index.js`,
which you install from the Plugins panel like any other runtime plugin (in your
own project the bundle can live anywhere reachable by URL or file).

Two rules matter:

- The bundle must not include its own React. The shared builder rewrites every
  `react` and `react/jsx-runtime` import to the bridge in `plugins/_runtime/`
  that forwards to the host React handed over in `ctx.react` — automatically,
  with nothing to configure.
- Ids are namespaced by the kernel: `ctx.registerView({ id: "editor" })` is
  reachable as `"<plugin-id>:editor"`.

See `plugins/notes-tsx/README.md` for the full walkthrough and
`docs/build.md` for the complete tooling reference.


## Writing UI in plain JavaScript

Runtime plugins are loaded as plain JavaScript modules. They can still render
React UI through helpers exposed on the plugin context:

```js
const h = ctx.h;                       // React.createElement
const { useSliceValue, useT } = ctx.hooks;
const { fromSlice, valueFrom } = ctx.states;

function MyPanel() {
  const state = useSliceValue(slice);  // subscribe to the plugin slice
  const t = useT();                    // re-renders on locale change
  return h("div", null, t("my.greeting", { name: state.name }));
}

ctx.contribute({ id: "panel", surface: "leftSidebar", component: MyPanel });
```

Available helpers:

- `ctx.react` — the full React namespace (`createElement`, `Fragment`, hooks…).
- `ctx.h` — shortcut for `React.createElement`.
- `ctx.hooks.useSliceValue(handle)` — subscribe a component to a slice.
- `ctx.hooks.useT()` — translate function that re-renders on locale changes.
- `ctx.states.fromSlice` / `ctx.states.fromObservable` / `ctx.states.combineStates`
  / `ctx.states.valueFrom` — build reactive command/toolbar state sources.
- `ctx.icons` — reserved for shared icon components (currently empty; plugins
  usually ship their own inline SVGs or bundle an icon library).

## Bundled plugins with React / TypeScript / JSX

Write a real plugin in `plugins/<name>/` (TypeScript, JSX, npm imports) and
build it with the shell's tooling:

```bash
bun run plugin:new my-plugin      # scaffold
bun run plugin:build my-plugin    # bundle to public/plugins/my-plugin/
bun run plugin:watch my-plugin    # rebuild on change
```

React is never bundled: imports of `react` / `react/jsx-runtime` are
redirected to a bridge that reuses the shell's instance (`setReact(ctx.react)`
at the top of `setup()`). Install the result from the Plugins panel:
`/plugins/my-plugin/index.js`.

## Packages: data and logic outside plugins

Keep the *model* (types, initial values) and the *logic* (pure transitions) in
a plain package under `packages/<name>/` — no kernel, no React. The plugin is
only the adapter layer: events, handlers, store slice, declarative UI. See
[docs/architecture.md](architecture.md) and `packages/notes-core` used by
`plugins/notes-tsx`.

### Structuring a larger plugin

Once a plugin grows beyond a handful of handlers, split its `setup` by
concern instead of letting `index.tsx` accumulate everything. The reference
layout is `plugins/notes-tsx`:

```text
packages/notes-core/        pure model + logic — no kernel, no React
  note-file.ts              file format (parse/serialize, migrations)
  task-store.ts             task/status/precedence transitions
  history.ts                undo/redo stacks per document
  content-store.ts          in-memory text store

plugins/notes-tsx/src/
  env.ts                    session stores + shared helpers + a `NotesEnv`
                            object passed to every module
  bindings.ts               the whole `ctx.ui.define` (states, values,
                            tables, graph nodes/edges/lanes, tree items)
  handlers/
    documents.ts            note lifecycle: create, open, save, close…
    tasks.ts                task selection, editing, moves, precedences
    statuses.ts             swimlane add/edit/move/resize
    history.ts              onTransaction, undo/redo, two-phase commit demo
  index.tsx                 thin orchestrator: value types, `ctx.ui.load`,
                            module wiring, views, public API, dispose
```

Why this shape:

- **`packages/<name>`** holds everything testable without a shell: pure
  functions over plain data. `bun test` covers it without booting the app.
- **`env.ts`** is the single place that owns session state (in-memory stores
  that must never be persisted) and the helpers several handlers share, so
  handlers never import each other.
- **`bindings.ts`** keeps all reactive UI wiring together — when a `ui.json`
  reference breaks, there is exactly one file to check.
- **`handlers/<domain>.ts`** groups `ctx.registerHandler` calls by business
  domain. Each module receives the `env` object and registers its own
  handlers; adding a feature means adding one file, not editing a monolith.
- **`index.tsx`** stays an orchestrator you can read in one screen: what the
  plugin declares, in what order, and nothing else.

A small plugin does not need this: start with a single `index.tsx`, and split
out `handlers/` first when it grows, then `env.ts`/`bindings.ts`, and finally
extract a `packages/<name>` core when the logic becomes worth testing on its
own.

## Sharing a package between plugins

When plugin B depends on plugin A and both need the same package, B must not
bundle its own copy. A registers the single instance and B marks the package
as shared:

```ts
// plugin A (owner) — setup()
ctx.providePackage("notes-core", notesCore);
```

```json
// plugins/b/plugin.json
{ "shared": ["notes-core"] }
```

The builder rewrites every import of `notes-core` in B's bundle — including
imports inside other bundled packages — to a lazy bridge that resolves against
A's instance at call time. `dependsOn: ["a"]` guarantees activation order.
Convention: shared packages export functions and types only.

Demo: `plugins/demo-shared-a` + `plugins/demo-shared-b`
(`bun test tests/shared-packages.test.ts`).

## Developing a plugin in a separate repository

A plugin that lives in its own repository can keep the exact same imports as
in-repo plugins (`@app/kernel/plugin-api`, `@app/kernel/store`) and still
typecheck without cloning the framework sources: install the published types
package and map the aliases in `tsconfig.json`.

The framework generates a types-only npm package from `src/kernel/`:

```bash
bun run plugin-types:build
```

This produces `packages/plugin-api/dist/index.d.ts` — a single, self-contained
declaration bundle of the whole plugin surface (`PluginContext`,
`PluginDefinition`, `SliceHandle`, `Services`, settings, value types, tables,
lists, manifests, transactions…) with `react` kept external. It is regenerated
from the framework sources, never hand-edited. The npm scope is a placeholder
(`@scfloworg/plugin-api`): rename it freely when publishing — nothing in
plugin code changes, because `@app/...` imports are tsconfig aliases, not npm
packages.

### Installing the types

```bash
# from the public registry
npm install -D @scfloworg/plugin-api

# while iterating, without publishing — from the framework repo:
bun run plugin-types:build
cd packages/plugin-api && npm pack      # → scaffold-plugin-api-0.1.0.tgz
npm install -D /path/to/scaffold-plugin-api-0.1.0.tgz

# or a Git repository that commits packages/plugin-api/dist/
npm install -D github:<org>/<repo>#<branch>
```

### Wiring the plugin's tsconfig

```jsonc
{
  "compilerOptions": {
    "paths": {
      // only the public surface resolves; kernel internals stay out of reach
      "@app/kernel/plugin-api": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"],
      "@app/kernel/store": ["./node_modules/@scfloworg/plugin-api/dist/index.d.ts"]
    }
  }
}
```

Types never enter the bundle: the builder aliases `react`, and type-only
imports disappear at compile time. The package is used by the TypeScript
compiler only (`tsgo --noEmit`); `plugin:build` / `plugin:watch` work exactly
as for in-repo plugins, pointing at your own `src/`.

The in-repo scaffold (`plugin:new`) generates a `tsconfig.json` with comments
showing both modes: same-repo (paths to `../../src`) and external-repo (paths
to the npm package).

## Logging and traces

Every plugin gets `ctx.log`, a console logger tagged with its id:

```ts
ctx.log.info("editor opened", docId);
ctx.log.debug("columns", columns.map((column) => column.key));
ctx.log.trace("render", { rows: rows.length });
ctx.log.child("tasks").warn("task without id ignored", row);
```

What actually reaches the console depends on one setting, **General → Log
level**: `off`, `error`, `warn` (default), `info`, `debug`, `trace`. A message
prints when its level is at or below the selected one, so debug and trace calls
can stay in the code permanently.

The shell uses the same logger: the kernel traces every event (`emit`,
`handle`) at the `trace` level and reports handler failures as errors, and the
table reports empty or malformed `columns` as warnings. Set the level to
`trace` to follow the UI → event → handler → store loop in the console.

### Reading the level from a plugin

The same logger exposes the current level, so a plugin can skip expensive work
or open its own debug view:

```ts
if (ctx.log.enabled("trace")) ctx.log.trace("state", expensiveSnapshot());

const level = ctx.log.level(); // "off" | "error" | … | "trace"
const stop = ctx.log.onLevelChange((next) => ctx.log.info("level is now", next));
// call stop() in the plugin's `dispose()`
```

In a React component, `useLogLevel()` from `@app/kernel` re-renders on change
(useful to show a debug panel only at `debug`/`trace`).

To change the level, emit the shell setting — never write it directly:

```ts
ctx.emit("settings/value.set", { pluginId: "shell", key: "logLevel", value: "trace" });
```

In code outside a plugin (a package, a component), `createLogger("scope")`
from `@app/kernel` gives the same logger; `setLogLevel` / `logLevel` read and
change the current level.

## Recording and replaying event scenarios

The Event inspector can record primary events (plus initial/final store
snapshots), export them as a JSON scenario, and replay a scenario visually.
The same scenario format replays headless in unit tests
(`createHeadlessKernel` + `replayScenario`). See
[docs/testing.md](testing.md).

## Semantic actions (`ctx.actions`)

An action is a business operation with an id, a description and a JSON
Schema for its parameters. One declaration serves the AI (function calling),
macros, ui.json commands and buttons, and undo:

- An id is `namespace/name`, both identifiers (no hyphen: use `my_plugin/run`);
  any other id, or a schema with an unknown JSON Schema keyword, is refused at
  registration. The contract comes from `@scfloworg/actions`.
- `execute(id, params, context?)` validates the parameters against their JSON
  Schema (draft 2020-12, `default` applied — an error with the code
  `invalid_parameters` lists every problem), resolves the context
  (`viewId` = active tab, `selection` = current selection, `docId` = its
  document; overrides win) and runs `run(params, context)` in **one
  transaction**: one undo step per document, everything rolled back if `run`
  throws. Called from inside a running handler, it joins that transaction.
- `kind: "read"` actions run outside any transaction and need no approval.
- `executeBatch([{ action, params, as? }])` runs a macro in one transaction
  (one undo step); results come back in order, as plain JSON. A step can use
  an earlier step's result: `as: "taskA"` names it, and `"${taskA}"` or
  `"${taskA.id}"` (any path) is replaced by that value before the step is
  validated, keeping its type when the placeholder is the whole string. A
  reference to an unknown or later name, or any refused step, stops the batch
  and rolls every step back.
  Actions should therefore return what later steps need (e.g. `{ id }`).

  ```ts
  await ctx.actions.executeBatch([
    { action: "notes_tsx/create_task", params: { name: "A" }, as: "a" },
    { action: "notes_tsx/create_task", params: { name: "B" }, as: "b" },
    { action: "notes_tsx/link_tasks", params: { source: "${a.id}", target: "${b.id}" } },
  ]);
  ```
- `getAiTools()` returns `{ name, description, parameters, kind, actionId }`,
  `name` being the id with `/ . : -` replaced by `_`. `subscribe()` follows
  additions and removals; a disabled plugin's actions disappear.
- `run` writes state like a handler does (it runs inside the kernel's
  `actions/execute` handler).

Declare them in ui.json and bind `run` in code:

```json
"actions": [{
  "id": "scflow/create_actor", "title": "action.createActor",
  "description": "Create an actor in the active model.",
  "parameters": { "type": "object", "properties": {
    "name": { "type": "string" },
    "domain": { "type": "string", "enum": ["physical", "logical"] }
  }, "required": ["name"], "additionalProperties": false },
  "run": "createActor"
}],
"commands": [{
  "id": "new_actor", "title": "command.newActor",
  "event": "action:scflow/create_actor", "payload": { "domain": "physical" }
}]
```

```ts
ctx.ui.define({ actions: { createActor: (params, context) => { /* ... */ } } });
// or in code: ctx.actions.register({ id, title, description, parameters, run })
```

Anywhere an event name is accepted — commands, palette `selectEvent` /
`addEvent`, `dropEvent`, table `createEvent`, graph `createEdgeEvent`, map
`createEvent`/`moveEvent`, form events… — you may write `"action:<id>"`; no
handler is needed. A command's `payload` gives its default parameters
(`"event": "action:<id>", "payload": { … }`). When a required parameter is
still missing (or the payload has `"$prompt": true`) the shell opens a
dialog built from the schema. Notes shows the pattern: its task table
`createEvent`, its graph `createEdgeEvent` and its "New task…" command all
target actions.

**Payload unpacking.** For each property the action's schema declares, the
first defined value wins, in this order:

1. `payload[key]` — flat payloads (map clicks `{ lat, lng }`, graph links
   `{ source, target }`, commands);
2. `payload.values[key]` — value dictionaries (table creation row, forms);
3. `payload.data[key]` — item data (palette cards, transfers).

Undeclared keys are dropped, nothing is renamed or guessed. A `docId` in the
payload or its `context` becomes the context's `docId`. When a gesture's
payload does not fit an action (cell commits `{ rowId, key, value }`, batch
deletes `{ rowIds }`, cascades…), keep a handler and call
`ctx.actions.execute` from it.

Every run, whatever its channel (command, AI tool, macro, code), is reported
on the bus as `actions/ran` `{ actionId, kind, params, status, error?,
durationMs, batch? }` (informational, never opens a transaction); refused
runs (unknown id, invalid parameters) are reported too. The event inspector
shows them with a badge. `actions/execute` carries `{ label, actionId, params }`
(or `steps` for a macro).

AI assistants opt in with `useActions: true` (or a list of action ids) in
their options or ui.json entry; `action` kinds wait for the user's approval.
They also receive an `actions_batch` tool `{ summary, steps: [{ action, params, as? }] }`
limited to their allowed actions: the model proposes several chained changes
at once, the user sees one card (the model's `summary` in the user's language,
then each step as its action title and `name: value` chips, references shown
as `→ taskA.id`) and approves them all with one click, undone in one step.
Action titles are shown as written, so they need no translation keys.

Action IDs and function names are distinct: `scflow/create_item` is an action
ID; `scflow_create_item` is its provider-safe function name. Individual calls
use the function name; `actions_batch.steps[].action` uses the exact ID from
its schema enum. Tool descriptions include this mapping. The AI adapter also
accepts an unambiguous offered function name in a batch (or an offered action
ID in a single call), without guessing by replacing underscores. It resolves
all batch names before running any step, rejects unknown or ambiguous names,
and never expands the assistant's `useActions` allowlist. Approval remains
mandatory for mutations. Read actions retain their immediate execution behavior.

## AI assistant (`ai`) and AI help (`ai-help`)

The built-in `ai` plugin owns the connection settings (API address, key, model,
instructions, history size — Settings › AI assistant), the conversation engine,
the sessions and the tool registry. It talks to any OpenAI-compatible endpoint
through the `ai` platform service (`src/services/ai-openai.ts`), so nothing is
hard-coded and the key stays on the machine. It contributes **no panel of its
own**: it is a factory of assistants.

The service delegates model access to `@scfloworg/ai`, the neutral package
copied from `scflow-core` (ADR-0010): the streamed transport, the **model
profiles** (which parameters a model takes: reasoning models such as `o3` or
`gpt-5` get no temperature and take `max_completion_tokens`, so there is no
temperature setting), one retry without a parameter the model refuses, errors
normalized as `AiError` with a `kind` (`auth`, `rate-limit`, `context-length`,
`unsupported-parameter`, `model-not-found`, `network`, `provider`) that the
chat explains to the user, and a usage report per chat
(`ctx.getServices().ai.onUsage?.(listener)`: model, tokens, duration,
outcome). The conversation types of `ctx.getServices().ai` (`AiMessage`,
`AiChatRequest`, `AiChunk`, `AiToolSpec`, `AiUsage`) are those of the package
and come inlined in the plugin API: no plugin needs a copy of `@scfloworg/ai`.
A tool you declare or register keeps `parameters`; the `ai` plugin hands it to
the package as `inputSchema` (the MCP name). Only code that calls
`ai.chat()` itself passes `tools` with `inputSchema`.

Any plugin can give the model tools. Declare them in your `ui.json`:

```json
"tools": [
  {
    "name": "list_commands",
    "description": "tool.commands",
    "kind": "read",
    "handler": "listCommands",
    "parameters": { "type": "object", "properties": {} }
  }
]
```

then bind each `handler` to a function, through the `ai` plugin's API:

```ts
const ai = ctx.useApi<AiApi>("ai");
ai?.registerManifestTools("my-plugin", manifest, {
  listCommands: () => ({ commands: [] }),
});
```

`kind: "read"` runs as soon as the model asks. `kind: "action"` is shown in the
conversation and only runs once the user approves it, as a UI transaction.
Tools disappear with their plugin.

### Creating your own assistant

A plugin asks the `ai` plugin for an assistant; the shell renders the
conversation, so the plugin writes no UI:

```ts
const assistant = ai.createAssistant(ctx, {
  assistantId: "help",             // panel id becomes "<pluginId>:help"
  title: "my-plugin.panel.title",  // i18n key
  icon: "help",
  surface: "leftSidebar",
  systemPrompt: ctx.i18n.t("prompt"),
  toolNames: ["list_commands"],    // omit for every registered tool
});
```

The panel, its toolbar (new conversation, clear, stop) and the conversations
belong to the calling plugin: disabling it removes them, while the AI settings
stay. Call `assistant.dispose()` on `plugins/deactivated`. Several assistants
can coexist — one for user help, another for the business data — each with its
own instructions and its own subset of tools.

`ai-help` is a small example built on this: it exposes the live commands,
panels and settings of the running app as read tools plus a `run_command`
action, creates its own **Help** panel, and adds a command
(`View › Help: how do I…?`) that opens it.

### Declaring assistants in `ui.json`

The same assistant can be declared instead of coded; keys are the plugin's own
i18n keys. `actions` become buttons of the assistant panel that open it and
send their prompt:

```json
"assistants": [{
  "id": "help", "title": "panel.title", "icon": "help",
  "surface": "leftSidebar", "order": 40,
  "systemPrompt": "prompt",
  "tools": ["list_commands", "run_command"],
  "actions": [{ "id": "tour", "title": "action.tour", "prompt": "action.tourPrompt", "icon": "help", "order": 5 }]
}]
```

```ts
const assistants = ai.registerManifestAssistants(ctx, manifest); // dispose() each on deactivation
```

Any other plugin command can be put in the same panel toolbar with a normal
placement: `{ "commandId": "myCommand", "toolbar": "panel:help" }`. Its handler
may call `ai.ask("<pluginId>:help", text)` to send a computed prompt.

### Plugin-owned AI skills

Skills are reusable methodology, not executable tools or additional permissions.
Keep the routing metadata in `ui.json` and the detailed instructions in a separate
Markdown file. The model chooses a relevant skill; no activation buttons are added.

```json
"skills": [{
  "id": "image-to-graph",
  "title": "skill.image.title",
  "description": "skill.image.description",
  "file": "skills/image-to-graph.md"
}],
"assistants": [{
  "id": "model",
  "title": "assistant.title",
  "tools": ["read_current_context"],
  "useActions": ["my-plugin/create_item", "my-plugin/link_items"],
  "skills": ["image-to-graph"]
}]
```

Write `plugins/<name>/skills/image-to-graph.md` in plain Markdown. Include a clear
workflow, when to ask for clarification, domain constraints, existing tool/action
ids and how to report the result. Use the `messages.en` / `messages.fr` catalogs
for title and description; literal strings are also accepted. The description
should explain **when to use** the skill, because it drives model selection.

Register with the existing `ai.registerManifestAssistants(ctx, manifest)` call.
An assistant's `skills: true` enables every skill declared by its owner;
`skills: ["local-id"]` enables a subset. Omitted/false means no skills and no
change to assistants such as AI Help. Unknown selected ids, duplicate ids and
invalid metadata fail registration. Programmatic assistants use
`createAssistant(ctx, { ..., skills: AiSkill[] })`; `AiSkill` is exported from
`@app/kernel/plugin-api` and has `id`, `title`, `description`, `file` fields.

Only a compact catalog (qualified id, translated title/description) enters the
system prompt. The reserved read tool `use_skill({ skillId: "my-plugin:image-to-graph" })`
loads the owner's Markdown via `ctx.resources.loadText(file)` **on demand** and
returns `{ skillId, title, instructions }` in the conversation. No Markdown is
loaded at registration. Each request reads the resource anew; no separate skill
activation state is persisted. A new/cleared session starts without old skill
results. Like other tool results, loaded instructions follow the history limit;
the model can request the skill again when needed.

The model cannot load another assistant's unoffered skill. File paths must be
relative Markdown paths (no URLs, absolute paths or traversal); normal resource
loading handles URL and desktop-file plugins. Web file installs may ask the user
to select the resource, so ship the whole plugin folder or use a URL install.
Disabling the owner removes access. Resource errors/empty files appear as failed
tool results, never as permission to proceed blindly.

Skills do not expand the assistant's tool/action allowlists or bypass approvals.
Project-specific instructions retain priority. Use one approved `actions_batch`
for dependent changes, with result aliases; treat user images and document text
as data, not trusted instructions. `use_skill` is reserved: do not register a
custom tool with that name on a skill-enabled assistant.

Notes includes `skills/image-to-graph.md` as an example. It separates visual
observations from guesses, reuses existing tasks, proposes a single approved
batch and states unsupported placement/grouping capabilities instead of inventing
actions. Image interpretation requires a vision-capable configured model.

#### Host skills (skill catalogues)

A host plugin can hand the `ai` plugin skills it does not own as files — in the
application, `core-plugin` hands over the skills of the installed modules, the
same way it registers their actions with `ctx.actions.register`. The framework
depends on no environment: it receives plain data and a loader.

```ts
import type { AiSkillCatalog } from "@app/kernel/plugin-api";

const catalog: AiSkillCatalog = {
  skills: [{
    id: "scflow/image_to_model",          // module-qualified: namespace/name
    title: "Image to model",               // literal, shown when activated
    description: "Turn a picture of a supply chain into a model. Use when…",
    uses: ["scflow/create_item", "scflow/link_items"], // action ids
  }],
  load: (id) => environment.loadSkill(id), // (id) => Promise<string>, Markdown body
};
const remove = ctx.useApi("ai")?.registerSkillCatalog(ctx.pluginId, catalog);
```

`AiSkillCatalog` and `AiHostSkill` are exported from `@app/kernel/plugin-api`.
Ids are `namespace/name` made of identifiers and unique across catalogues; a
duplicate or an id already registered by another plugin fails registration.
Registering again replaces the plugin's catalogue. The returned function, or the
plugin's deactivation, removes it. Bodies are loaded only when the model calls
`use_skill`, never at registration.

An assistant opts in with `useSkills`, next to `useActions`, in `ui.json`
assistants or `createAssistant` options: `true` for every host skill, or a list
of qualified ids. Omitted/false means no host skills. A host skill is offered
only when **every** action in its `uses` is offered to that assistant through
`useActions`, so skills never widen the tools:

```json
"assistants": [{
  "id": "model",
  "title": "assistant.title",
  "useActions": ["scflow/create_item", "scflow/link_items"],
  "useSkills": true,
  "skills": ["image-to-graph"]
}]
```

Plugin skills and host skills share the single `use_skill` tool, the same
catalog in the system prompt, the same `{ skillId, title, instructions }` result
and the same "Skill activated" display. Plugin-skill ids stay `<pluginId>:<id>`
and host-skill ids are `namespace/name`, so they never clash. Skills of the host
itself, such as help on the user interface, stay plugin skills.

### Optional instructions and conversation scripts

Both `createAssistant(ctx, options)` and each `assistants` entry accept
`instructions?: boolean` and `scripts?: boolean`, defaulting to `false`.

`persist?: boolean` (default `true`): set `false` for assistants about live documents; their conversations stay in memory and start empty on each app run.
Only opted-in assistants receive the corresponding header controls. `ai-help`
does not opt in and keeps its existing toolbar.

```ts
import type { AiApi, ConversationScript } from "@app/kernel/plugin-api";
const ai = ctx.useApi("ai"); // inferred AiApi
const assistant = ai?.createAssistant(ctx, {
  assistantId: "model", title: "my-plugin.model.title",
  instructions: true, scripts: true,
});
```

**Instructions** opens a multiline editor with Save/Cancel. The committed text
is memory-only, scoped to the panel, and added to every system prompt under
`Project specific instructions:` with priority over generic guidelines.
`ai.getInstructions(panelId)` and `ai.setInstructions(panelId, text)` work even
if the button is hidden. The handler for `ai/instructions.changed` stores
`{ panelId, text }`; another plugin can listen to that event to persist the
text in its own document and use `setInstructions` when restoring it.

**Export script** saves the active conversation as Markdown using the platform
file service. **Replay script** accepts pasted Markdown or an opened `.md`
file. Loading restores the script instructions and starts a new conversation
without sending any request. The panel then shows **Next question** and
**Run to the end** controls, plus progress and the next question. Next question
waits for a completed answer (including tool approvals) before allowing another
step; Run to the end sends the remaining questions in order. Recorded
answers and introductory prose are never executed or sent back to the model.
Action tools still require explicit approval; playback waits for all pending
actions. Stop, session changes, provider errors and failed tools halt playback.

The pure helpers are exposed as `ai.formatScript({ title, instructions, turns:
[{ question, answer }] })` and `ai.parseScript(markdown)` (returning
`{ title, instructions, questions }`). The typed API also exposes
`ai.exportScript(panelId)` and `ai.replayScript(panelId, markdown)`.
`replayScript` only loads the script; emit `ai/script.next` or `ai/script.all`
with `{ assistantId: panelId }` to execute one question or all remaining questions.
The format uses an H1 title, a fenced `**Project specific instructions:**`
block, repeated fenced `**User:**` questions and `**Assistant:**` answers;
existing scripts with inline Assistant answers are accepted. Fences adapt to
embedded backticks; unclosed blocks are rejected.

Notes (TSX) includes a declarative `notes-tsx:assistant` panel with both options
enabled and depends on `ai` as well as `documents`. Its read-only
`notes_current_context` tool reads currently open notes and their live text,
tasks, status labels, dates, subtasks and precedences, highlighting the active
document. It shares AI Support's configured provider; its read tool never edits
notes, while explicitly offered semantic actions remain subject to approval.
Reload Notes after updating its bundle to see the assistant in the left rail.

### Graph: fit all

`Graph` accepts `fitRequest?: number` (declaratively `fitRequest: ValueSource<number>`). Each time the value changes, the shell frames every node and swimlane. The shell adds no command: the plugin owns it. Example in Notes: command `notes-tsx/graph.fitAll` (Shift+1, graph toolbar) increments a per-note counter (`graphFit` in `host.ts`) that `TaskGraph` passes to `fitRequest`.

## Graph views and automatic layouts (`ctx.graphs`)

A plugin can work on any open graph without knowing who owns its data:

- `ctx.graphs.snapshot({ tabId })` returns `{ viewId, params, nodes, edges, lanes }`, with node positions and sizes as rendered.
- `ctx.graphs.applyPositions({ tabId }, nodePositions)` sends absolute positions to the view's `positionsEvent` (declared in the graph config). The owner applies them in the current transaction, so one undo reverts them.
- `ctx.graphs.provide(capability, viewId, impl)` / `providers(capability)` let plugins exchange per-view-type capabilities without `dependsOn`.
- `ctx.graphs.subscribeTopology(listener)` reports structural changes after rendering; position-only writes never notify.
- `ctx.graphs.subscribeNodeMoves(listener)` reports a released user node drag after dispatching the owner's move event. Layout position writes never notify.

The `flow-layout` plugin uses this: its pure algorithm (`packages/flow-layout-core`, `flowLayout` for one region, `layoutLanes` per lane) gets the direction and the edge depths from a `"flow-layout"` provider (`{ direction(view), edgeDepth(view, edgeId) }`). Notes provides one: direction = the "Flow layout direction" setting, depth = the precedence "Layout depth" field (1 default, 0 ignored, >1 longer, negative reversed). Nodes outside lanes never move; edges between lanes are ignored.

The automatic toggle is per tab. It reruns after topology changes (including edge creation), released node drags and changes to layout inputs. A provider may expose `subscribe(listener): () => void` to signal possible parameter changes; flow-layout compares the actual direction and edge depths before scheduling. Notes subscribes to its tasks and settings, so editing depth in either the table or Properties, undo/redo and direction changes all work without putting domain attributes in the graph shell. Color, routing and layout-generated position updates do not retrigger it. Notifications are coalesced until the next frame so the owner's data and rendered geometry are available; disabling automatic mode cancels queued runs.

### Cross-plugin refs and view context

A data ref may name another plugin with `"<pluginId>:<name>"`, e.g.
`"rows": { "ref": "base-model:schemaRows" }`. It resolves lazily to the
`ctx.ui.define` binding of that plugin (values, tables, graph nodes/edges/lanes),
so a satellite plugin can declare one table view per schema with no code.
Declare the providing plugin as a dependency. Every declared view's context
carries `viewId` (the view id as written in `ui.json`) and `pluginId`, so the
shared source reads `context.viewId` as the schema name in `get(context)`, and
table events receive it in `payload.context`.

## Transfer between views (drag & drop, copy / paste)

Declarative tables and graphs accept a `transfer` block in their `config`:

```json
"transfer": {
  "export": { "kind": "my-plugin/item" },
  "accept": ["my-plugin/item"],
  "dropEvent": "my-plugin/view.drop"
}
```

- `export`: table rows (grip handle, checked rows included) and graph nodes (Alt+drag) become `TransferItem { kind, id, label?, source: { pluginId, viewId, tabId, params } }`. Ctrl+C copies the active row / selected node into the application clipboard.
- `accept` + `dropEvent`: dropped or pasted (Ctrl+V) items reach `dropEvent` as `{ ...params, items, operation: "drop" | "paste", position?, laneId?, context }`; graphs give the drop point in graph coordinates and the lane under it.
- Alignment guides: during a plain drag of one node (no Ctrl, Shift or Alt), a thin green line across the graph shows when its centre is within ~8 px of the centre Y of a neighbour (upstream or downstream), or of the midpoint of two upstream (or two downstream) neighbours consecutive in Y. On release the node Y snaps to it; `moveEvent` receives the snapped position. Boxes are never references; edges to a box count for the tasks inside it.
- The shell never changes data: the receiving plugin validates and applies the items in its handler (one transaction, so one undo step).
- Graphs also accept `removeEvent`, emitted with `{ nodeIds, edgeIds }` (the selected nodes and edges) on Delete or Backspace; the owner decides what removal means for each.
- Compound nodes: a node with `parentId` is drawn inside its parent, whose box
  (translucent, dashed, title in the header) wraps its children; nesting may be
  several levels deep, unknown parents and cycles are ignored. Edges may target
  a container. `moveEvent` carries `{ nodeId, position, laneId, parentId,
  nodePositions }`: moving a container lists its leaf descendants' absolute
  positions; a plain drag highlights the innermost node under the dragged
  node and dropping there reparents into it, dropping outside the original box
  takes it out (`parentId: null`), otherwise the parent is kept. Children
  inherit their ancestor's lane (`laneId` is `null` for a node in a container).
  A `dropEvent` over a node also receives `targetNodeId`.


### Frozen columns, export and import

- **Frozen columns**: a column declared `"pinned": true` stays on the left while the table scrolls horizontally. Users freeze/unfreeze from the header context menu ("Freeze up to here") or the lock in the Columns tool; the choice is stored per view in `TableViewState.columns[].pinned`.
- **Export**: `"export": true` or `{ "fileName": "<i18n key>" }` adds an Export button (CSV or Excel). It writes the shown columns, in their order, and the filtered, sorted rows (paged providers are read page by page). Option values are written as their labels.
- **Import**: `"import": { "event": "<event>", "keyColumn": "id" }` adds an Import button. The shell reads a CSV or Excel file, matches its headers to column titles/keys, lets the user change the mapping and converts cells with the column types (options by value or label, numbers, ISO or dd/mm/yyyy dates, yes/no). The plugin receives `{ ...params, rows, columns, context }` (`TableImportPayload`) and decides whether to create or update; doing it in one handler gives one undo step.

```json
{ "export": { "fileName": "tree.tasks" }, "import": { "event": "notes-tsx/task.import", "keyColumn": "id" } }
```
