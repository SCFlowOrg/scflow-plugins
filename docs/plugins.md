# Plugin reference

The developer documentation is a set of topics, one subject each, under
`docs/topics/`. They are the `plugin-dev` audience of the framework
documentation source (ADR-0014): the same files feed the help catalogue, AI
assistants and the studio export. Start with [Writing a plugin](topics/en/framework-plugin-basics.md);
topics link to each other by id (`[[framework/<name>]]`), never by path.

Run `bun run docs:manifest` after adding or renaming a topic to refresh the list
below (a test fails when it is stale).

<!-- topics:start -->
- [Semantic actions](topics/en/framework-actions.md) (`framework/actions`, en): Register actions with ctx.actions that run in one transaction, from the UI, scripts and AI.
- [Adding a language](topics/en/framework-adding-a-language.md) (`framework/adding-a-language`, en): Declare a locale, add the shell catalogue and the plugin catalogues.
- [The AI assistant and AI help](topics/en/framework-ai-assistants.md) (`framework/ai-assistants`, en): Create an assistant, declare it in ui.json and give it tools.
- [Documentation for AI assistants](topics/en/framework-ai-documentation.md) (`framework/ai-documentation`, en): Let an assistant read documentation through the read_docs tool, filtered by audience.
- [Assistant instructions and conversation scripts](topics/en/framework-ai-instructions-scripts.md) (`framework/ai-instructions-scripts`, en): Optional project instructions and replayable conversation scripts for an assistant.
- [AI skills](topics/en/framework-ai-skills.md) (`framework/ai-skills`, en): Owner-scoped Markdown skills and host skill catalogues an assistant loads with use_skill.
- [AI traces](topics/en/framework-ai-traces.md) (`framework/ai-traces`, en): Record what an assistant received, answered and executed, replay its actions, and capture the state of a plugin.
- [Architecture: packages, plugins and the shell](topics/fr/framework-architecture.md) (`framework/architecture`, fr): Les trois couches de l'application : paquets de logique pure, plugins d'adaptation, kernel et shell.
- [Building the app outside Lovable](topics/en/framework-build.md) (`framework/build`, en): Build and run the web app, the desktop app and the plugins with Bun.
- [Bundled plugins with React and JSX](topics/en/framework-bundled-plugins.md) (`framework/bundled-plugins`, en): Ship a plugin with the application, written with React, TypeScript and JSX.
- [Core events](topics/en/framework-core-events.md) (`framework/core-events`, en): The events the kernel and the shell emit, for plugins that observe or react to them.
- [Running the app as a desktop app](topics/en/framework-desktop.md) (`framework/desktop`, en): Run and package the Tauri 2 desktop app that reuses the shell, plugins and store.
- [Help and documentation topics](topics/en/framework-documentation.md) (`framework/documentation`, en): Write documentation topics, register a source and attach help keys to the interface.
- [The documents plugin](topics/en/framework-documents-plugin.md) (`framework/documents-plugin`, en): Open, create, save and close documents through the built-in documents plugin, and extend it with document types.
- [Developing a plugin in a separate repository](topics/en/framework-external-plugin-repos.md) (`framework/external-plugin-repos`, en): Install the public plugin types and wire a plugin's tsconfig outside the framework repository.
- [Graph dump](topics/en/framework-graph-dump.md) (`framework/graph-dump`, en): Export what any graph shows as JSON (scflow.graph), validate a dump and replay it, for debugging and fixtures.
- [Graph views and automatic layouts](topics/en/framework-graph-views.md) (`framework/graph-views`, en): Work on any open graph through ctx.graphs: fit all, automatic layouts and cross-plugin references.
- [Graphs](topics/en/framework-graphs.md) (`framework/graphs`, en): Declare graphs: positioned nodes, directed edges, swimlanes, annotations, legend, grid, guides and orientation.
- [Installing plugins at runtime](topics/en/framework-installing-plugins.md) (`framework/installing-plugins`, en): Load a plugin from a URL or a local file while the application runs.
- [Logging and traces](topics/en/framework-logging.md) (`framework/logging`, en): Read the log level from a plugin and write logs and traces.
- [Menus, toolbars and command placements](topics/en/framework-menus-toolbars.md) (`framework/menus-toolbars`, en): Place commands in the menus, toolbars and context menus, with targets, state sources and context.
- [Writing UI in plain JavaScript](topics/en/framework-plain-javascript-ui.md) (`framework/plain-javascript-ui`, en): Build plugin UI with ctx.h and no JSX or build step.
- [Writing a plugin](topics/en/framework-plugin-basics.md) (`framework/plugin-basics`, en): The shape of a plugin: a module with a default export, setup(ctx), and the one-way flow from UI action to event to handler to state.
- [Dependencies between plugins](topics/en/framework-plugin-dependencies.md) (`framework/plugin-dependencies`, en): Declare dependsOn, expose a public API and use another plugin's API in a typed way.
- [Plugin registries](topics/en/framework-plugin-registries.md) (`framework/plugin-registries`, en): The registry file format shared by every plugin catalogue, with localized names and descriptions, and how to host one.
- [The plugin space and registries](topics/en/framework-plugin-space.md) (`framework/plugin-space`, en): How plugins are scanned at startup and where the registries list what they contribute.
- [Selections and the properties panel](topics/en/framework-property-panels.md) (`framework/property-panels`, en): Publish a selection and contribute forms for a selection kind to the one properties panel of the shell.
- [Plugin resources](topics/en/framework-resources.md) (`framework/resources`, en): Read JSON, text and binary files bundled with a plugin through ctx.resources.
- [Sample plugins](topics/en/framework-sample-plugins.md) (`framework/sample-plugins`, en): The sample plugins of the repository and what each one shows.
- [Plugin settings](topics/en/framework-settings.md) (`framework/settings`, en): Declare settings sections and fields, and read and watch their values.
- [Declarative shape palettes](topics/en/framework-shape-palettes.md) (`framework/shape-palettes`, en): Declare palettes of shapes to drop onto a graph, and use them as selection sources.
- [Packages and sharing them between plugins](topics/en/framework-shared-packages.md) (`framework/shared-packages`, en): Keep data and logic in packages outside plugins and share one instance between plugins.
- [Structuring a larger plugin](topics/en/framework-structuring-plugins.md) (`framework/structuring-plugins`, en): Split a growing plugin into env.ts, bindings.ts, handlers and a thin index.
- [Tables](topics/en/framework-tables.md) (`framework/tables`, en): Declare typed tables: columns, sorting, filters, editing rows, large data and sub-rows.
- [Enregistrer et rejouer des scénarios d'événements](topics/fr/framework-testing.md) (`framework/testing`, fr): Enregistrer, rejouer et tester des scénarios d'événements avec le kernel sans interface.
- [Toolbar widgets](topics/en/framework-toolbar-widgets.md) (`framework/toolbar-widgets`, en): Place an input, rather than a button, in a toolbar and bind it to a value.
- [Transactions and events](topics/en/framework-transactions.md) (`framework/transactions`, en): Primary events, the two-phase transaction commit, and why undo and redo belong to the plugin.
- [Transfer between views](topics/en/framework-transfer.md) (`framework/transfer`, en): Drag and drop, copy and paste between views, and frozen columns, export and import.
- [Translations in a plugin](topics/en/framework-translations.md) (`framework/translations`, en): Declare i18n messages for a plugin, translate keys and add plugin catalogues.
- [Trees, lists and declarative panels](topics/en/framework-trees-and-panels.md) (`framework/trees-and-panels`, en): Declare reactive trees and lists fed by a slice path, and the panels that host them.
- [Writing a plugin in TypeScript and JSX](topics/en/framework-typescript-plugins.md) (`framework/typescript-plugins`, en): The recommended way to write a plugin: TypeScript and JSX bundled by the shell tooling.
- [Shell UI components](topics/en/framework-ui-components.md) (`framework/ui-components`, en): Which shell component (toolbar, tree, table, graph, form) a plugin declares for what, and where each is documented.
- [The interface as a JSON file (ui.json)](topics/en/framework-ui-json.md) (`framework/ui-json`, en): Declare commands, menus, toolbars, panels, views, settings and translations of a plugin in ui.json.
- [UI studio](topics/en/framework-ui-studio.md) (`framework/ui-studio`, en): Edit a plugin's ui.json visually.
- [Value types](topics/en/framework-value-types.md) (`framework/value-types`, en): Register value types that tables, forms, widgets and settings use to display and edit values.
- [Work-area views and view engines](topics/en/framework-views.md) (`framework/views`, en): Register views that work-area tabs open, and the engines that render them.
- [Web and desktop differences](topics/en/framework-web-and-desktop.md) (`framework/web-and-desktop`, en): What changes for a plugin between the browser build and the Tauri desktop build.
<!-- topics:end -->
