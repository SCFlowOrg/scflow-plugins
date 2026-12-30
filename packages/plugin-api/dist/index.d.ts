import { ComponentType, ReactNode } from 'react';

declare class Observable<T> {
	private value;
	private listeners;
	constructor(value: T);
	get: () => T;
	set: (next: T) => void;
	update: (fn: (previous: T) => T) => void;
	subscribe: (listener: () => void) => (() => void);
}
/**
 * The types of a conversation with a language model (see `docs/ai.md`). Their
 * names are those of the `AiService` types of the framework, which re-exports
 * them.
 */
/** A call the model asks for. */
export interface AiToolCall {
	id: string;
	name: string;
	/** Raw JSON arguments as produced by the model. */
	arguments: string;
}
export interface AiMessage {
	role: "system" | "user" | "assistant" | "tool";
	content: string;
	/** Images attached to a user message, as data URLs (`data:image/...;base64,...`). */
	images?: string[] | undefined;
	/** Tool calls the assistant asked for (assistant messages). */
	toolCalls?: AiToolCall[] | undefined;
	/** Which call this message answers (tool messages). */
	toolCallId?: string | undefined;
}
/**
 * A tool the model may call, in the shape of an MCP tool definition, so the
 * AI tools of `@scfloworg/actions` fit as they are.
 */
export interface AiToolSpec {
	name: string;
	title?: string | undefined;
	description?: string | undefined;
	/** The parameters, a JSON Schema object. */
	inputSchema: Readonly<Record<string, unknown>>;
	annotations?: {
		readonly title?: string | undefined;
		readonly readOnlyHint?: boolean | undefined;
		readonly destructiveHint?: boolean | undefined;
	} | undefined;
}
/** The kind of model a request asks for (see `docs/ai.md#model-tiers`). */
export type AiModelTier = "fast" | "strong";
export interface AiChatRequest {
	/** Overrides the model of the connection, and of the tier. */
	model?: string | undefined;
	/** The tier whose model the connection names; its `model` when it names none. */
	tier?: AiModelTier | undefined;
	messages: AiMessage[];
	tools?: readonly AiToolSpec[] | undefined;
	temperature?: number | undefined;
	/** The length limit of the answer, sent under the name the model takes. */
	maxTokens?: number | undefined;
}
/** The tokens of one answer, when the provider gives them. */
export interface AiTokens {
	inputTokens?: number | undefined;
	outputTokens?: number | undefined;
}
/** A parameter the model refused, and the retry made without it. */
export interface AiRetry {
	parameter: string;
	/** The name sent instead, for the length limit. */
	replacedBy?: string | undefined;
	/** The message of the provider. */
	message: string;
}
export type AiChunk = {
	type: "text";
	text: string;
} | {
	type: "tool-call";
	call: AiToolCall;
} | {
	type: "done";
	finishReason?: string | undefined;
	usage?: AiTokens | undefined;
	retried?: AiRetry | undefined;
};
/** How to talk to a connection. */
export type AiTransportKind = "openai-compatible";
/** The user's own key, sent straight to the provider. */
export interface ByokConnection {
	kind: "byok";
	/** Base URL of the API, e.g. `https://api.openai.com/v1`. */
	baseUrl: string;
	apiKey: string;
	/** The model used when a request names none, and for a tier `models` leaves out. */
	model: string;
	/** The model of each tier (see `docs/ai.md#model-tiers`). */
	models?: Readonly<Partial<Record<AiModelTier, string>>> | undefined;
	/** `openai-compatible` by default. */
	transport?: AiTransportKind | undefined;
	/** Headers added to every request, e.g. those an aggregator asks for. */
	headers?: Readonly<Record<string, string>> | undefined;
}
export type AiConnection = ByokConnection;
export type AiConnectionKind = AiConnection["kind"];
/** The kinds of failure of a call to a model (see `docs/ai.md#errors`). */
export type AiErrorKind = "auth" | "rate-limit" | "context-length" | "unsupported-parameter" | "model-not-found" | "network" | "provider";
/** The report of one chat, given to `onUsage` at its end. */
export interface AiUsage extends AiTokens {
	/** The model the request named. */
	model: string;
	connection: AiConnectionKind;
	durationMs: number;
	/** `aborted` when the signal fired or the caller stopped reading. */
	outcome: "ok" | "aborted" | "error";
	/** The kind of the error, with `outcome: "error"`. */
	error?: AiErrorKind | undefined;
	retried?: AiRetry | undefined;
}
export type Platform = "web" | "desktop";
export interface FileFilter {
	/** Human readable name, e.g. "Text documents". */
	name: string;
	/** Extensions without the dot, e.g. ["txt", "md"]. */
	extensions: string[];
}
export interface LoadedFile {
	/** File name including extension, e.g. "notes.md". */
	name: string;
	/** Absolute path when the platform exposes one (desktop only). */
	path?: string | undefined;
	contents: string;
}
export interface OpenFileOptions {
	filters?: FileFilter[] | undefined;
}
export interface SaveFileOptions {
	suggestedName?: string | undefined;
	filters?: FileFilter[] | undefined;
}
export interface FileService {
	/** Ask the user for a text file. Resolves to null when they cancel. */
	openTextFile(options?: OpenFileOptions): Promise<LoadedFile | null>;
	/** Persist text. Resolves to the stored name/path, or null when cancelled. */
	saveTextFile(contents: string, options?: SaveFileOptions): Promise<{
		name: string;
		path?: string | undefined;
	} | null>;
	/**
	 * Persist binary data (spreadsheets, images) through a "save as" picker.
	 * Resolves to the stored name/path, or null when cancelled.
	 */
	saveBinaryFile?(data: Uint8Array, options?: SaveFileOptions & {
		mimeType?: string | undefined;
	}): Promise<{
		name: string;
		path?: string | undefined;
	} | null>;
	/**
	 * Overwrite a known location without asking the user. Desktop uses real
	 * paths; the web keeps the handle of a file picked this session. It may
	 * throw when the location is no longer writable — callers then fall back
	 * to `saveTextFile` ("save as").
	 */
	writeTextFile?(path: string, contents: string): Promise<void>;
	/**
	 * Read a file at a known location without asking the user. Only platforms
	 * that expose real paths implement it (desktop); used e.g. by plugin
	 * resource loading.
	 */
	readTextFile?(path: string): Promise<string>;
	readBinaryFile?(path: string): Promise<ArrayBuffer>;
	/**
	 * Files the OS asks the app to open (file association, "Open with",
	 * second launch). The listener first receives the files given at startup,
	 * then later requests. Desktop only. Returns an unsubscribe function.
	 */
	onOpenRequest?(listener: (paths: string[]) => void): () => void;
}
/** Small key/value store for user preferences and session state. */
export interface PreferencesService {
	get(key: string): Promise<string | null>;
	set(key: string, value: string): Promise<void>;
	remove(key: string): Promise<void>;
}
export interface NotificationService {
	notify(title: string, body?: string): Promise<void>;
}
/** Connection to a large language model. */
export interface AiConfig {
	/** Base URL of an OpenAI-compatible API, e.g. "https://api.openai.com/v1". */
	baseUrl: string;
	apiKey: string;
	/** The model of the `fast` tier, and of a request that names no tier. */
	model: string;
	/**
	 * The model of the `strong` tier; empty or absent (or equal to `model`)
	 * leaves one model for every tier (see `docs/ai.md#model-tiers` of
	 * `@scfloworg/ai`).
	 */
	strongModel?: string | undefined;
	/** Headers added to every request, e.g. the prompt id of the hosted service; absent for none. */
	headers?: Readonly<Record<string, string>> | undefined;
}
export interface AiService {
	/** Apply connection settings (called by the `ai` plugin). */
	configure(config: Partial<AiConfig>): void;
	getConfig(): AiConfig;
	/** False while the key, URL or model is missing. */
	isConfigured(): boolean;
	/**
	 * Usage report of each chat (model, tokens, duration, outcome, refused
	 * parameter), once at its end. Returns the unsubscribe function.
	 */
	onUsage?(listener: (usage: AiUsage) => void): () => void;
	/**
	 * Streamed completion; abort through `options.signal`. `request.tier`
	 * picks the fast or strong model of the configuration. Failures throw an
	 * `AiError` of `@scfloworg/ai` whose `kind` says what went wrong.
	 */
	chat(request: AiChatRequest, options?: {
		signal?: AbortSignal | undefined;
	}): AsyncIterable<AiChunk>;
}
/** One button of a choice dialog. */
export interface DialogChoice {
	id: string;
	/** Already translated. */
	label: string;
	variant?: "default" | "destructive" | "outline" | undefined;
}
/**
 * Modal questions asked by plugins ("save before closing?"). Labels arrive
 * translated; the answer is the chosen id, or `null` when dismissed.
 * Messages may contain `\n`; the shell renders them as separate lines.
 */
export interface DialogService {
	choose(options: {
		title: string;
		message?: string;
		choices: DialogChoice[];
	}): Promise<string | null>;
	/** Ask for one line of text; `null` when cancelled. */
	prompt(options: {
		title: string;
		message?: string;
		value?: string;
		confirmLabel?: string;
		cancelLabel?: string;
	}): Promise<string | null>;
	/** Ask for several typed values (an action's missing parameters); `null` when cancelled. */
	form?(options: {
		title: string;
		message?: string;
		fields: DialogField[];
		values?: Record<string, unknown>;
	}): Promise<Record<string, unknown> | null>;
}
/** One field of `DialogService.form`. */
export interface DialogField {
	key: string;
	/** Already translated, or the parameter name. */
	label: string;
	type: "string" | "number" | "boolean" | "enum";
	options?: string[];
	description?: string;
	required?: boolean;
}
/**
 * The full set of services available to the app.
 * Add a new capability by extending this interface, then implementing it in
 * every platform adapter — TypeScript will point at the gaps.
 */
export interface Services {
	platform: Platform;
	files: FileService;
	preferences: PreferencesService;
	notifications: NotificationService;
	ai: AiService;
	/** Absent in headless runs: callers then take the non-interactive path. */
	dialogs?: DialogService | undefined;
}
export interface SliceHandle<T extends object> {
	namespace: string;
	get(): T;
	/** Patch or replace the slice. Only event handlers should call this. */
	set(next: Partial<T> | ((previous: T) => T)): void;
	subscribe(listener: () => void): () => void;
	/** React hook: subscribe a component to this slice. */
	use(): T;
}
/** Where an event came from. Only events with an origin are "primary". */
export type EventOrigin = "ui" | "macro";
export interface TransactionInfo {
	id: string;
	/** The primary event that opened the transaction. */
	eventName: string;
	source: string;
	origin: EventOrigin;
	/**
	 * The event completes the change of the transaction before it (an automatic
	 * layout): undo reverts both as one step.
	 */
	followUp?: boolean;
	startedAt: number;
}
/**
 * Lifecycle, in order:
 *
 *   onBegin          (may be async)  — open your model transaction / snapshot
 *   handlers + cascades               — tracked, async included
 *   onPrepareCommit  (may be async)  — phase 1: flush I/O; throw to veto
 *   onCommit | onRollback  (sync)    — phase 2: finalize or undo
 *
 * The primary event is dispatched only once every `onBegin` has resolved, and
 * the store is published only once every `onPrepareCommit` has resolved.
 */
export interface TransactionHooks {
	/** Before any handler runs. A returned promise delays the dispatch. */
	onBegin?(info: TransactionInfo): void | Promise<void>;
	/**
	 * Every handler finished. Persist what you need (database, file…); throw or
	 * reject to veto — the whole transaction then rolls back, and every
	 * participant (including those that already prepared) gets `onRollback`.
	 */
	onPrepareCommit?(info: TransactionInfo): void | Promise<void>;
	/** All participants prepared; store writes are now published. */
	onCommit?(info: TransactionInfo): void;
	/** Something failed (begin, handler or prepare): writes were dropped. */
	onRollback?(info: TransactionInfo, error: unknown): void;
}
/** What `prepare` tells the bus to do with an event. */
export interface TransactionPlan {
	/** The transaction the event belongs to. */
	txId?: string | undefined;
	/** Dispatch only after this resolves (async `onBegin`); false = skip. */
	ready?: Promise<boolean> | undefined;
	/** A new primary event while another runs: the bus must not dispatch now. */
	queued?: boolean | undefined;
}
export interface AppEvent<P = unknown> {
	/** Sequence number, unique per session. */
	seq: number;
	/** Dot/slash namespaced event name, e.g. "notes/document.opened". */
	name: string;
	payload: P;
	/** Who emitted it: "shell", "core", or a plugin id. */
	source: string;
	/**
	 * Set when the event was triggered by a user action (or later, a macro).
	 * Such an event is "primary": it opens a transaction.
	 */
	origin?: EventOrigin | undefined;
	/** The transaction this event belongs to, when one is open. */
	txId?: string | undefined;
	timestamp: number;
}
/**
 * Named with an `App` prefix so it never collides with the DOM lib's global
 * `EventListener` when bundled into the public `@scfloworg/plugin-api` types.
 */
export type AppEventListener = (event: AppEvent) => void | Promise<void>;
/** What the bus needs from the transaction manager. */
export interface TransactionCoordinator {
	readonly currentId: string | undefined;
	prepare(event: {
		name: string;
		source: string;
		origin?: EventOrigin | undefined;
		followUp?: boolean | undefined;
	}, replay: () => void): TransactionPlan;
	enter(): void;
	exit(): void;
	track(promise: Promise<unknown>): void;
	fail(error: unknown): void;
}
declare class EventBus {
	private listeners;
	private seq;
	private transactions;
	/** Rolling history so panels can show a live event log. */
	readonly history: Observable<AppEvent<unknown>[]>;
	/** Wire the transaction manager. Called once by the kernel. */
	setTransactions(coordinator: TransactionCoordinator): void;
	/** Subscribe to one event name, or to "*" for everything. */
	on(name: string, listener: AppEventListener): () => void;
	once(name: string, listener: AppEventListener): () => void;
	emit<P>(name: string, payload?: P, source?: string, origin?: EventOrigin, followUp?: boolean): AppEvent<P>;
	clearHistory(): void;
}
declare const TOPIC_KINDS: readonly [
	"tutorial",
	"how-to",
	"reference",
	"explanation"
];
export type TopicKind = (typeof TOPIC_KINDS)[number];
declare const AUDIENCES: readonly [
	"user",
	"plugin-dev",
	"model-dev"
];
export type Audience = (typeof AUDIENCES)[number];
/** The metadata of a topic: the front matter of its file, never its body. */
export interface Topic {
	/** The namespace of the owner, a slash and a name; stable, never reused. */
	readonly id: string;
	readonly title: string;
	/** One or two sentences; also the search text. */
	readonly summary: string;
	readonly kind: TopicKind;
	readonly audience: Audience;
	/** One file per locale. */
	readonly locale: string;
	/** The help keys that open this topic from an interface. */
	readonly context: readonly string[];
	/** What the topic describes, as opaque values: the source that owns the topic checks them. */
	readonly uses: readonly string[];
	/** `true` for reference built from declarations. */
	readonly generated: boolean;
}
/**
 * Whatever owns documentation: an MCL module, a framework, a plugin. It lists
 * its topics, one entry per topic and locale, and reads their bodies.
 */
export interface DocsSource {
	/** Names the source in problems and results. */
	readonly id: string;
	list(): Promise<Topic[]>;
	/** The Markdown body, without front matter, of the topic in `locale` (the default locale when omitted). Fails when the source has none. */
	read(topicId: string, locale?: string): Promise<string>;
}
/** What narrows a lookup. The caller gives it; the package never decides an audience. */
export interface TopicFilter {
	/** One audience or several; omitted, every audience. */
	readonly audience?: Audience | readonly Audience[];
	/** The preferred locale; a topic without it comes in the default locale. */
	readonly locale?: string;
}
/** One hit of `search`. */
export interface SearchHit {
	readonly topic: Topic;
	readonly score: number;
	/** A short extract of the body around the first match, or the summary. */
	readonly snippet: string;
}
export interface SearchOptions extends TopicFilter {
	/** At most this many hits, 10 by default. */
	readonly limit?: number;
}
/** A defect `check` reports. */
export type DocsProblem = {
	readonly code: "duplicate_id";
	readonly id: string;
	readonly locale: string;
	readonly sources: readonly string[];
	readonly message: string;
} | {
	readonly code: "unresolved_link";
	readonly id: string;
	readonly locale: string;
	readonly link: string;
	readonly message: string;
} | {
	readonly code: "unresolved_help_key";
	readonly key: string;
	readonly message: string;
} | {
	readonly code: "ambiguous_help_key";
	readonly key: string;
	readonly topics: readonly string[];
	readonly message: string;
} | {
	readonly code: "unreadable_topic";
	readonly id: string;
	readonly locale: string;
	readonly source: string;
	readonly message: string;
};
export interface CheckOptions {
	/** The help keys the interface declares: each must resolve to one topic. Without it only keys that two topics claim are reported. */
	readonly helpKeys?: Iterable<string>;
}
/** The merge of the topics of several sources. */
export interface DocsCatalogue {
	/** The topics, one per id, in the locale asked or the default one, ordered by id. */
	topics(filter?: TopicFilter): Topic[];
	/** The topic `id` in `locale`, falling back to the default locale, else to any locale; `undefined` when unknown. */
	get(id: string, locale?: string): Topic | undefined;
	/** The topic whose `context` lists `key`: the first by id when several do. */
	resolveHelpKey(key: string, options?: TopicFilter): Topic | undefined;
	/** The Markdown body of the topic `id`, as `get` resolves its locale. Fails with `not_found`. */
	read(id: string, locale?: string): Promise<string>;
	/** Keyword search over titles, summaries and bodies, best first. */
	search(query: string, options?: SearchOptions): Promise<SearchHit[]>;
	/** Reports every duplicate id, unresolved `[[id]]` link and failing help key. An empty list means the catalogue is sound. */
	check(options?: CheckOptions): Promise<DocsProblem[]>;
	/** Lists the sources again, for a source that gained or lost topics. */
	refresh(): Promise<void>;
	/** Every entry, one per id and locale, ordered by id then locale: what the manifest holds. */
	all(): Topic[];
}
/**
 * Settings are declared, not hand-built: the shell renders a form from these
 * definitions. Values live in one persisted store slice ("settings"), indexed
 * by plugin id, so they survive a plugin being disabled or removed.
 */
export type SettingValue = string | number | boolean | Record<string, unknown>;
/**
 * The four primitives the shell renders itself, or the id of any registered
 * value type ("date", "duration", "acme:money"…) for a richer field.
 */
export type SettingType = "string" | "number" | "boolean" | "enum" | "color" | (string & {});
export interface SettingOption {
	value: string;
	/** i18n key or plain label. */
	label: string;
}
export interface SettingDefinition {
	key: string;
	type: SettingType;
	/** i18n key (or plain text) for the field label. */
	label: string;
	description?: string | undefined;
	default: SettingValue;
	/** Required for `enum`. */
	options?: SettingOption[] | undefined;
	/** Free-choice hints for `string` fields, shown as a dropdown while typing. */
	suggestions?: string[] | undefined;
	/** Mask a string setting in the dialog; storage and events remain unchanged. */
	secret?: boolean | undefined;
	/** Passed to the value type when `type` is a value type id. */
	config?: unknown;
	min?: number | undefined;
	max?: number | undefined;
	step?: number | undefined;
	/**
	 * For `number`: the field may be left empty, stored as `""` and read back
	 * as `""`, so a plugin can tell "no value" from any number.
	 */
	optional?: boolean | undefined;
	order?: number | undefined;
	/** Stored and read like any setting, never shown in the settings dialog. */
	hidden?: boolean | undefined;
}
export interface SettingsSection {
	id: string;
	pluginId: string;
	/** i18n key (or plain text) shown in the section list. */
	title: string;
	order: number;
	settings: SettingDefinition[];
	/** Optional hand-written panel rendered instead of the generated form. */
	component?: ComponentType | undefined;
}
export type SettingValues = Record<string, SettingValue>;
/** A plugin's typed view of its own settings. */
export interface SettingsHandle<T extends SettingValues = SettingValues> {
	get(): T;
	/** React hook: re-renders the component when a value changes. */
	use(): T;
	/** Patch values. Only event handlers should call this. */
	set(patch: Partial<T>): void;
	reset(): void;
}
export type Locale = "en" | "fr";
export type Messages = Record<string, string>;
/** One plugin's (or the shell's) messages, per locale. */
export type Catalog = Partial<Record<Locale, Messages>>;
export interface ScopedI18n {
	/** Current locale. */
	readonly locale: Locale;
	/** Translate a key. Keys are automatically prefixed with the plugin id. */
	t(key: string, params?: Record<string, string | number>): string;
	/** Fully qualified key, for command/panel titles resolved by the shell. */
	key(key: string): string;
	/** Add or replace this plugin's catalog at runtime. */
	registerCatalog(catalog: Catalog): void;
	formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions): string;
	formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
}
/**
 * Declarative value types.
 *
 * A "value type" knows how to *show* a value (short or detailed) and how to
 * *edit* it. The app and the plugins register types in the registry; forms,
 * lists, detail cards and toolbar widgets are then generated from the type
 * instead of duplicating rendering code everywhere.
 *
 * A type never writes state: its editor hands the new value back, and the
 * caller emits an event, like everything else in the app.
 */
export type ValueDisplaySize = "short" | "detailed";
/** Everything a `format()` implementation may need. */
export interface ValueFormatContext<C = unknown> {
	size: ValueDisplaySize;
	config?: C | undefined;
	locale: Locale;
	t: (key: string, params?: Record<string, string | number>) => string;
	formatDate: (value: Date | number, options?: Intl.DateTimeFormatOptions) => string;
	formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}
export interface ValueDisplayProps<V = unknown, C = unknown> {
	value: V;
	size: ValueDisplaySize;
	config?: C | undefined;
}
export interface ValueEditorProps<V = unknown, C = unknown> {
	value: V;
	config?: C | undefined;
	/** Every keystroke / selection: the draft value. */
	onChange: (next: V) => void;
	/** Validated (Enter, blur, picker closed): the value is ready to be used. */
	onCommit?: ((next: V) => void) | undefined;
	/**
	 * Also commit a step that is not typed (a number spinner click, an arrow
	 * key, the wheel) as soon as it happens. Forms and toolbar widgets ask for
	 * it; a table cell does not, since a commit closes its editor.
	 */
	commitSteps?: boolean | undefined;
	disabled?: boolean | undefined;
	autoFocus?: boolean | undefined;
	/** Accessible label, provided by the form / widget host. */
	label?: string | undefined;
	/** Text shown greyed while the value is empty (already translated). */
	placeholder?: string | undefined;
}
export interface ValueTypeDefinition<V = any, C = any> {
	/** Global id. Plugin types are prefixed with the plugin id ("notes:title"). */
	id: string;
	pluginId: string;
	/** i18n key (or plain text) for the type name. */
	name: string;
	description?: string | undefined;
	defaultValue: V;
	/** Text rendering, always available — it is the fallback for `Display`. */
	format: (value: V, context: ValueFormatContext<C>) => string;
	/** Richer rendering (badge, colour chip…). Falls back to `format`. */
	Display?: ComponentType<ValueDisplayProps<V, C>> | undefined;
	/** Editor. Falls back to a plain text input over `format`/`parse`. */
	Editor?: ComponentType<ValueEditorProps<V, C>> | undefined;
	/** Turn user text into a value (used by the fallback editor). */
	parse?: ((raw: string, config?: C) => V | undefined) | undefined;
	/** Returns an i18n key describing the problem, or undefined when valid. */
	validate?: ((value: V, config?: C) => string | undefined) | undefined;
}
/** One field of a generated form / list column. */
export interface FieldDefinition<C = unknown> {
	key: string;
	/** Value type id. */
	type: string;
	/** i18n key (or plain text). */
	label: string;
	description?: string | undefined;
	config?: C | undefined;
	required?: boolean | undefined;
	order?: number | undefined;
}
export interface ValueOption {
	value: string;
	/** i18n key or plain label. */
	label: string;
}
/** Config of the `enum` built-in type. */
export interface EnumConfig {
	options: ValueOption[];
	/**
	 * Read option labels as i18n keys (default `true`). Set `false` to show them
	 * as given, for options that are data such as entity names.
	 */
	translate?: boolean;
}
/**
 * Declarative command placement.
 *
 * A command is declared once (`registerCommand`), then *placed* in menus,
 * toolbars and context menus (`place`). Each placement may subscribe to a
 * state source so the menu entry or toolbar button reflects the store:
 * enabled/disabled, checked/unchecked, a different icon or title.
 *
 * The flow stays: click -> event -> handler -> store -> state source -> UI.
 */
export type IconComponent = ComponentType<{
	className?: string;
}>;
/** What a placement can reflect. Every field is optional. */
export interface CommandState {
	enabled?: boolean | undefined;
	/** When defined the entry renders as a checkbox item / pressed button. */
	checked?: boolean | undefined;
	icon?: IconComponent | undefined;
	/** i18n key overriding the command title. */
	title?: string | undefined;
	/** `false` removes the entry from this menu / toolbar (context-dependent entries). */
	visible?: boolean | undefined;
}
/** Where a placement is rendered: tab of the work area, context-menu target… */
export interface PlacementContext {
	tabId?: string | undefined;
	params?: Record<string, unknown> | undefined;
	[key: string]: unknown;
}
/** A subscribable source of `CommandState`, evaluated per placement. */
export interface CommandStateSource {
	subscribe(listener: () => void): () => void;
	get(context: PlacementContext): CommandState;
}
/** Anything with `get()` + `subscribe()`: a slice handle or an Observable. */
export interface Readable<T> {
	get(): T;
	subscribe(listener: () => void): () => void;
}
declare function fromSlice<T>(source: Readable<T>, derive: (value: T, context: PlacementContext) => CommandState): CommandStateSource;
declare const fromObservable: typeof fromSlice;
declare function combineStates(...sources: CommandStateSource[]): CommandStateSource;
export interface MenuDefinition {
	/** Global id, e.g. "file", "view" or "notes.document". */
	id: string;
	pluginId: string;
	/** i18n key. */
	title: string;
	order: number;
	/** Parent menu id: makes this a submenu. Top-level menus go in the menubar. */
	parent?: string | undefined;
	/**
	 * Not shown in the menubar: only opened as a context menu
	 * (`ui.ContextMenu`) or a toolbar dropdown (`place({ dropdown })`).
	 */
	standalone?: boolean | undefined;
	/** Separator grouping among sibling entries. */
	group?: string | undefined;
}
/** A subscribable source of a value, evaluated per placement context. */
export interface ValueSource<V = unknown> {
	subscribe(listener: () => void): () => void;
	get(context: PlacementContext): V;
}
declare function valueFrom<T, V>(source: Readable<T>, derive: (value: T, context: PlacementContext) => V): ValueSource<V>;
/**
 * An input rendered inside a toolbar instead of a button: it edits a value
 * with its value type and emits an event once validated.
 */
export interface ToolbarWidget<V = unknown> {
	/** Value type id, e.g. "text" or "notes:title". */
	valueType: string;
	/** Config passed to the type (enum options, allowed duration units…). */
	config?: unknown;
	/** Where the current value comes from. */
	value: ValueSource<V>;
	/** Event emitted on validation, with `{ value, context }`. */
	event: string;
	/** Default: "enter" (Enter or leaving the field). */
	commitOn?: "enter" | "change" | undefined;
	/** i18n key used as the accessible label / placeholder. */
	label?: string | undefined;
	/** Optional width class for the field, e.g. "w-56". */
	width?: string | undefined;
}
export interface CommandPlacement {
	id: string;
	pluginId: string;
	/** Empty for widget placements. */
	commandId: string;
	/** Target menu id (menubar menu, submenu or context menu). */
	menu?: string | undefined;
	/** Target toolbar id: "shell:main", "view:<viewId>", "panel:<contributionId>" or your own. */
	toolbar?: string | undefined;
	order: number;
	/** Adjacent entries with a different group are separated. */
	group?: string | undefined;
	/** Overrides the command payload; a function receives the placement context. */
	payload?: unknown | ((context: PlacementContext) => unknown);
	/** Overrides the command's default state source for this placement. */
	state?: CommandStateSource | undefined;
	/** Toolbar only: the button opens this menu instead of running the command. */
	dropdown?: string | undefined;
	/** Toolbar only: render an input instead of a button. */
	widget?: ToolbarWidget | undefined;
}
export interface PlacementInput {
	id?: string;
	/** Required for a command placement; omitted for a widget. */
	commandId?: string;
	menu?: string;
	toolbar?: string;
	order?: number;
	group?: string;
	payload?: unknown | ((context: PlacementContext) => unknown);
	state?: CommandStateSource;
	dropdown?: string;
	widget?: ToolbarWidget;
}
/**
 * Generic data transfer between views: drag & drop and copy / paste share one
 * format. The shell only carries `TransferItem`s described by the source view
 * and delivers them to the target view's declared `dropEvent`; the plugin that
 * receives them decides to accept, refuse or transform them.
 *
 * The drag is pointer-based (not HTML5 drag & drop) so it also starts from a
 * graph canvas; the clipboard is internal to the application.
 */
/** One transported element. */
export interface TransferItem {
	/** Plugin-defined kind, e.g. `"my-plugin/item"`. */
	kind: string;
	id: string;
	/** Shown while dragging. */
	label?: string | undefined;
	data?: Record<string, unknown> | undefined;
	source: {
		pluginId?: string | undefined;
		viewId?: string | undefined;
		tabId?: string | undefined;
		/** Declarative panel the item comes from (palettes). */
		panelId?: string | undefined;
		params?: Record<string, unknown> | undefined;
	};
}
/** `config.transfer` of a declarative table or graph view. */
export interface TransferConfig {
	/** Rows / nodes of this view can be dragged and copied as this kind. */
	export?: {
		kind: string;
	} | undefined;
	/** Kinds this view accepts on drop / paste. */
	accept?: string[] | undefined;
	/** Receives a {@link TransferDropPayload} merged with the view params. */
	dropEvent?: string | undefined;
}
/** What `dropEvent` receives (plus the tab params and `context`). */
export interface TransferDropPayload {
	items: TransferItem[];
	operation: "drop" | "paste";
	/** Graph coordinates of the drop point (graphs only). */
	position?: {
		x: number;
		y: number;
	} | undefined;
	/** Lane under the drop point, `null` for none (graphs only). */
	laneId?: string | null | undefined;
	/** Innermost node under the drop point (graphs only): the would-be parent. */
	targetNodeId?: string | undefined;
	/** Edge under the drop point (graphs only), when the point is not over a node. */
	targetEdgeId?: string | undefined;
}
/** JSON Schema (draft-07 subset) of an action's parameters. */
export interface ActionParametersSchema {
	type: "object";
	properties: Record<string, {
		type: "string" | "number" | "boolean" | "array" | "object";
		description?: string;
		enum?: readonly (string | number)[];
		default?: unknown;
		items?: Record<string, unknown>;
	}>;
	required?: readonly string[];
	additionalProperties?: boolean;
}
/** Workspace coordinates handed to an action; never domain data. */
export interface ActionExecutionContext {
	/** Document of the current selection, when there is one. */
	readonly docId?: string;
	/** Active work-area tab. */
	readonly viewId?: string;
	/** Current selection (`AppSelection`) at call time. */
	readonly selection?: unknown;
	/** Set for a cancellable batch; actions may listen to stop a long step. */
	readonly signal?: AbortSignal;
	[key: string]: unknown;
}
export interface ActionDefinition<TParams = Record<string, unknown>, TResult = unknown> {
	/** Unique id, `namespace/name`, both identifiers: "scflow/create_actor". */
	readonly id: string;
	/** i18n key (namespaced) or plain label. */
	readonly title: string;
	/** What the action does, for the AI and autocompletion. */
	readonly description: string;
	readonly parameters: ActionParametersSchema;
	/**
	 * `read` runs outside any transaction and never needs an approval;
	 * `action` (default) is a mutation: one transaction, one undo step.
	 */
	readonly kind?: "read" | "action";
	/** Whether the action may destroy data. */
	readonly destructive?: boolean;
	/** `hidden` keeps the action out of the AI tools. */
	readonly exposure?: "visible" | "hidden";
	run(params: TParams, context: ActionExecutionContext): Promise<TResult> | TResult;
}
/**
 * One macro step. `as` names its result so later steps can use it: `${name}`
 * or `${name.path.to.value}` in a string parameter is replaced by that result.
 * A placeholder that is the whole string keeps the type of the value.
 */
export interface ActionStep {
	action: string;
	params?: Record<string, unknown>;
	as?: string;
}
/** Live progress of a batch; `currentAction` is the step running or next to run. */
export interface ActionBatchProgress {
	completed: number;
	total: number;
	currentAction?: string;
}
/** Cancellation, live reporting and shared result names of one batch. */
export interface ActionBatchOptions {
	/**
	 * Result names shared by several batches: the batch can refer to the names
	 * it holds (a step's `as` may shadow one) and, only once it has succeeded,
	 * adds its own. The caller decides how long it lives.
	 */
	scope?: Map<string, unknown>;
	signal?: AbortSignal;
	onProgress?: (progress: ActionBatchProgress) => void;
}
/** An action as an AI function-calling tool. */
export interface ActionAiTool {
	name: string;
	description: string;
	parameters: ActionParametersSchema;
	kind: "read" | "action";
	/** The action id this tool runs. */
	actionId: string;
}
export interface ActionRegistry {
	register(action: ActionDefinition<any, any>): void;
	registerAll(actions: readonly ActionDefinition<any, any>[]): void;
	/** Validate, resolve the context, run in one transaction, return the result. */
	execute<TResult = unknown>(actionId: string, params?: Record<string, unknown>, contextOverrides?: Partial<ActionExecutionContext>): Promise<TResult>;
	/** Run several actions in one transaction (one undo step); results in order. */
	executeBatch(steps: readonly ActionStep[], contextOverrides?: Partial<ActionExecutionContext>, options?: ActionBatchOptions): Promise<unknown[]>;
	getAll(): readonly ActionDefinition[];
	get(actionId: string): ActionDefinition | undefined;
	/** Every visible action as a function-calling tool (`/` becomes `-`). */
	getAiTools(): ActionAiTool[];
	/** Called whenever an action is added or removed. */
	subscribe(listener: () => void): () => void;
	/** The workspace context a run started now would get. */
	context(): ActionExecutionContext;
}
declare const GRAPH_DUMP_FORMAT = "scflow.graph";
/** A legend with every value source resolved and every text translated. */
export interface GraphDumpLegend {
	title?: string | undefined;
	position?: GraphLegendPosition | undefined;
	defaultVisible?: boolean | undefined;
	sections: Array<{
		id: string;
		title: string;
		items: GraphLegendItem[];
		defaultCollapsed?: boolean | undefined;
	}>;
}
export interface GraphDump {
	format: typeof GRAPH_DUMP_FORMAT;
	version: number;
	nodes: GraphNode[];
	edges: Array<GraphEdge & {
		id: string;
	}>;
	lanes: GraphLane[];
	laneOrientation?: GraphLaneOrientation | undefined;
	annotations: GraphAnnotation[];
	legend?: GraphDumpLegend | undefined;
}
export type GraphDumpParseResult = {
	ok: true;
	dump: GraphDump;
	warnings: string[];
} | {
	ok: false;
	errors: string[];
};
export type GraphLegendPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";
/** Plugin-owned symbols; the shell never infers a legend from graph data. */
export interface GraphLegendItem {
	id: string;
	label: string;
	description?: string;
	kind?: "node" | "edge" | "color";
	shape?: GraphNodeShape;
	icon?: GraphNodeIcon;
	color?: string;
	lineStyle?: GraphEdgeLineStyle;
	/** Stroke width of an edge symbol (1..12, default 2). */
	width?: number;
	/** Arrows of an edge symbol, as on an edge (default `forward`). */
	arrows?: GraphEdgeArrows;
	/** @deprecated Use `arrows: "both"`. */
	bidirectional?: boolean;
}
export interface GraphLegendSection {
	id: string;
	title: string;
	items: GraphLegendItem[] | ValueSource<GraphLegendItem[]>;
	defaultCollapsed?: boolean;
	/** False displays item labels and descriptions literally. */
	translate?: boolean;
}
export interface GraphLegendDefinition {
	title?: string;
	sections: GraphLegendSection[] | ValueSource<GraphLegendSection[]>;
	position?: GraphLegendPosition;
	defaultVisible?: boolean;
}
export interface GraphLegendState {
	visible: boolean;
	position: GraphLegendPosition;
	collapsed: Record<string, boolean>;
}
export interface GraphPosition {
	x: number;
	y: number;
}
export type GraphNodeShape = "none" | "round-rectangle" | "rectangle" | "ellipse" | "diamond" | "hexagon";
/**
 * `outline`: small line pictogram inside the node (default).
 * `silhouette`: filled shape; with `shape: "none"` it becomes the whole node body.
 * With `shape: "none"` and no variant set, a name that has a silhouette defaults
 * to `silhouette` (and the label to `below`); an explicit value always wins.
 */
export type GraphNodeIconVariant = "outline" | "silhouette";
export type GraphNodeIcon = {
	name: string;
	variant?: GraphNodeIconVariant | undefined;
} | {
	url: string;
	variant?: GraphNodeIconVariant | undefined;
};
export type GraphNodeLabelPosition = "inside" | "above" | "below";
export type GraphEdgeRouting = "straight" | "taxi" | "curved";
/**
 * Axis of a taxi edge's middle segment. `horizontal` leaves/enters on the
 * left/right sides, `vertical` on top/bottom. Default `auto`: Cytoscape picks
 * the axis from the relative position of the two nodes.
 */
export type GraphEdgeTaxiDirection = "auto" | "horizontal" | "vertical";
/** Which ends of an edge carry an arrow. */
export type GraphEdgeArrows = "forward" | "backward" | "both" | "none";
/** Stroke pattern of an edge line. */
export type GraphEdgeLineStyle = "solid" | "dashed" | "dotted";
/**
 * How an edge is drawn: `line` (default), a stroke with triangle arrowheads,
 * or `block`, a filled arrow as wide as `width` with its label inside.
 */
export type GraphEdgeVariant = "line" | "block";
/** Where a line edge's label sits: `center` (default, horizontal) or `along` the line. */
export type GraphEdgeLabelPlacement = "center" | "along";
export interface GraphNode {
	id: string;
	label: string;
	/** Secondary line shown under the label (location, role…). */
	subtitle?: string | undefined;
	/** Optional CSS colour applied to the node body. */
	color?: string | undefined;
	/** Standard shape rendered by the shell. */
	shape?: GraphNodeShape | undefined;
	/** Shared shell icon name or an image URL. */
	icon?: GraphNodeIcon | undefined;
	/** Where the label is rendered relative to the node body. */
	labelPosition?: GraphNodeLabelPosition | undefined;
	/** Body width in graph units (default: the standard node width). */
	width?: number | undefined;
	/** Body height in graph units (default: grows with the wrapped label). */
	height?: number | undefined;
	/** Label size in graph pixels (8..32, default 13); the node grows to fit it. */
	fontSize?: number | undefined;
	position?: GraphPosition | undefined;
	x?: number | undefined;
	y?: number | undefined;
	laneId?: string | undefined;
	/**
	 * Containing node (compound graph). The parent's box is drawn around its
	 * children; nesting may be several levels deep. Unknown ids and cycles are
	 * ignored (the node is shown at top level). Children inherit the lane of
	 * their top-most ancestor that has one.
	 */
	parentId?: string | null | undefined;
	/**
	 * Shows an open/close button on the node (compound containers). The owner
	 * decides what closing means: usually it stops sending the children.
	 */
	collapsible?: boolean | undefined;
	/** Current state of the open/close button (true = closed). */
	collapsed?: boolean | undefined;
	/** Number shown on a closed node's button (e.g. hidden descendants). */
	hiddenCount?: number | undefined;
	/**
	 * Makes the node a junction: a point of the drawing where the edges of one
	 * relation meet, holding no business object. The graph derives its position
	 * from the nodes it joins and ignores `position`, size and label; it cannot
	 * be dragged or selected, and placement and fit ignore it. Without `edgeId`
	 * the junction joins its own edges. With `edgeId` it sits on that edge and
	 * shows only while the edge is hovered or selected or a link is being drawn,
	 * unless an edge ends on it.
	 */
	junction?: {
		edgeId?: string | undefined;
	} | undefined;
	kind?: string | undefined;
	payload?: Record<string, unknown> | undefined;
}
export interface GraphEdge {
	id?: string | undefined;
	source: string;
	target: string;
	label?: string | undefined;
	/**
	 * Shared shell icon name or an image URL, drawn at the middle of the edge,
	 * before its label, in the colour of the edge.
	 */
	icon?: GraphNodeIcon | undefined;
	/** Optional CSS colour applied to the line and its arrows. */
	color?: string | undefined;
	kind?: string | undefined;
	routing?: GraphEdgeRouting | undefined;
	/** Stroke pattern (default solid). */
	lineStyle?: GraphEdgeLineStyle | undefined;
	/**
	 * Stroke width in graph pixels (zoom scales it). Default 2, clamped to
	 * 1..12; the owner maps its own data (volume, capacity) to a width.
	 */
	width?: number | undefined;
	/** `block` draws a filled arrow (width 8..64, default 24); default `line`. */
	variant?: GraphEdgeVariant | undefined;
	/** CSS colour of a block edge's contour (none when absent). */
	outlineColor?: string | undefined;
	/** Space in graph pixels left between each end and its node (default 0). */
	gap?: number | undefined;
	/** Label of a line edge: horizontal on the middle (default) or rotated along it. */
	labelPlacement?: GraphEdgeLabelPlacement | undefined;
	/**
	 * Label size in graph pixels (8..32). Default 10 on a line; on a block
	 * arrow, half its width (9..20) when absent.
	 */
	fontSize?: number | undefined;
	/**
	 * @deprecated Use `arrows: "both"`. Still drawn when `arrows` is absent;
	 * graph dumps convert it to `arrows` when read.
	 */
	bidirectional?: boolean | undefined;
	/** Arrow at the target (`forward`, default), the source, both or none. */
	arrows?: GraphEdgeArrows | undefined;
	/**
	 * Edges sharing a chain id are highlighted together on tap and hover; the
	 * route handle stays on the tapped edge.
	 */
	chainId?: string | undefined;
	/**
	 * Ids of the nodes each end of this edge may be dropped on. The selected edge
	 * shows a handle near an end that lists at least one node.
	 */
	reconnect?: {
		source?: string[] | undefined;
		target?: string[] | undefined;
	} | undefined;
	/**
	 * Slot (0-based) among the straight / taxi edges between the same two nodes,
	 * instead of the automatic order of the edges.
	 */
	parallelIndex?: number | undefined;
	/** Relative position of a taxi edge's middle segment, from 0 to 1. */
	taxiTurn?: number | undefined;
	/** Axis/direction of a taxi edge (ignored for other routings). */
	taxiDirection?: GraphEdgeTaxiDirection | undefined;
	/** Signed bend of a curved edge in graph pixels (default 40; ignored otherwise). */
	curveDistance?: number | undefined;
	payload?: Record<string, unknown> | undefined;
}
/**
 * What an annotation is attached to. The graph never changes it: only plugin
 * handlers do. `lane` anchors at the lane's top-left corner, `node` at the
 * node centre, `edge` at the rendered middle of the edge, `canvas` at 0,0.
 */
export type GraphAnnotationTarget = {
	type: "canvas";
} | {
	type: "lane" | "node" | "edge";
	id: string;
};
/**
 * Free text shown on the graph. `text` accepts `**bold**`, `*italic*`,
 * line breaks and any Unicode emoji. Its position is `offset` relative to the
 * anchor of `target`, so it follows the element it is attached to.
 */
export interface GraphAnnotation {
	id: string;
	text: string;
	target?: GraphAnnotationTarget | undefined;
	offset: GraphPosition;
	/** `callout` (default): tinted card; `plain`: text only. */
	style?: "plain" | "callout" | undefined;
	/** Text justification inside the note (default `left`). */
	align?: "left" | "center" | "right" | undefined;
	/** Optional CSS colour of the card (callout) or of the text (plain). */
	color?: string | undefined;
	/** Maximum width in graph units (default 220). */
	width?: number | undefined;
	payload?: Record<string, unknown> | undefined;
}
/**
 * Direction of every lane of a graph: `vertical` lanes are columns with their
 * header on top and group side by side; `horizontal` lanes are rows with their
 * header on the left and group one above the other.
 */
export type GraphLaneOrientation = "vertical" | "horizontal";
/**
 * Grid of a graph, given by the plugin that owns it. While `enabled`, dragged
 * and resized nodes, in a container or not, lane edges and the positions
 * applied through `ctx.graphs.applyPositions` snap to the multiples of
 * `cellSize`; a container follows its content. The owner stores only the
 * snapped positions it receives.
 */
export interface GraphGrid {
	enabled: boolean;
	/** Side of a square cell, in graph units (clamped to 4..400). */
	cellSize: number;
	/**
	 * Whether the dots are drawn (default `true`). With `false` the grid still
	 * snaps, with the same cell size, but draws nothing.
	 */
	visible?: boolean | undefined;
}
export interface GraphLane {
	id: string;
	title: string;
	x: number;
	y: number;
	width: number;
	height: number;
	/** Optional colour applied to the lane header. */
	color?: string | undefined;
	/**
	 * Group this lane belongs to. Lanes sharing a group id sit side by side,
	 * move as one block and share their height; widening one shifts the lanes
	 * on its right. A group has no frame or title of its own.
	 */
	group?: GraphLaneGroupRef | undefined;
	kind?: string | undefined;
	payload?: Record<string, unknown> | undefined;
}
export interface GraphLaneGroupRef {
	id: string;
}
export interface GraphLaneGeometry {
	id: string;
	x: number;
	y: number;
	width: number;
	height: number;
}
/** Final position of a node, exactly as the graph displayed it at release. */
export interface GraphNodePlacement {
	id: string;
	position: GraphPosition;
}
/** Lane geometry and node offsets produced by resizing a (grouped) lane. */
export interface GraphLaneResizeLayout {
	lanes: GraphLaneGeometry[];
	nodeMoves: Array<{
		id: string;
		delta: GraphPosition;
	}>;
	/**
	 * Absolute node positions shown at release (set by the graph on commit).
	 * Prefer them over `nodeMoves`: applying them twice changes nothing.
	 */
	nodePositions?: GraphNodePlacement[] | undefined;
}
/** Lane geometry and membership after a Shift-drag (`groupId: null` = ungrouped). */
export interface GraphLaneGroupLayout {
	lanes: Array<GraphLaneGeometry & {
		groupId: string | null;
	}>;
	nodeMoves: Array<{
		id: string;
		delta: GraphPosition;
	}>;
	/** Absolute node positions shown at release; prefer them over `nodeMoves`. */
	nodePositions?: GraphNodePlacement[] | undefined;
}
export interface GraphProps {
	legend?: GraphLegendDefinition | undefined;
	/** Shell context for per-tab legend preferences and dynamic items. */
	legendContext?: PlacementContext | undefined;
	nodes: GraphNode[];
	edges: GraphEdge[];
	lanes?: GraphLane[] | undefined;
	selectedId?: string | null | undefined;
	/** Several selected nodes or edges; wins over `selectedId`. */
	selectedIds?: readonly string[] | undefined;
	readonly?: boolean | undefined;
	emptyText?: string | undefined;
	className?: string | undefined;
	/** Change this counter to frame every node and lane ("fit all"). */
	fitRequest?: number | undefined;
	/** Direction of every lane (default `vertical`). */
	laneOrientation?: GraphLaneOrientation | undefined;
	/** Grid that gestures snap to (default none); drawn faintly while on. */
	grid?: GraphGrid | undefined;
	/**
	 * A node was dropped. `laneId` is the lane under the drop point, `null` for
	 * none (and for a node inside a container, which follows its container).
	 * After the call the graph is redrawn from the owner's data: a move the owner
	 * did not store is undone on screen. An owner that stores later returns a
	 * promise, and the redraw waits for it.
	 */
	onNodeMove?: ((nodeId: string, position: GraphPosition, laneId: string | null, 
	/**
	 * `parentId`: container after the drop (a node inside one stays in it
	 * unless Ctrl/Cmd is held; then, and for a node outside any, the
	 * innermost node under the drop point, `null` for none).
	 * `nodePositions`: absolute positions of the leaf descendants of a
	 * moved container, which followed it.
	 */
	move: {
		parentId: string | null;
		nodePositions: GraphNodePlacement[];
	}) => void) | undefined;
	/**
	 * A node was resized with its handles. `box` is the new body: centre
	 * (`x`, `y`, same convention as positions) and size, to store as is.
	 */
	onNodeResize?: ((nodeId: string, box: {
		x: number;
		y: number;
		width: number;
		height: number;
	}) => void) | undefined;
	/**
	 * A lane was moved. Its nodes follow visually; `move.nodePositions` gives
	 * their absolute positions as displayed at release (apply them as is),
	 * `move.delta` / `move.nodeIds` remain for relative bookkeeping.
	 */
	onLaneMove?: ((laneId: string, position: GraphPosition, move: {
		delta: GraphPosition;
		nodeIds: string[];
		nodePositions: GraphNodePlacement[];
	}) => void) | undefined;
	/**
	 * A lane was resized. `layout` lists every lane geometry to apply (for a
	 * grouped lane: common height, lanes on the right shifted) and the node
	 * offsets that keep nodes inside their shifted lanes.
	 */
	onLaneResize?: ((laneId: string, size: {
		width: number;
		height: number;
	}, layout: GraphLaneResizeLayout) => void) | undefined;
	/** A lane group was moved as one block by its header. */
	onLaneGroupMove?: ((groupId: string, move: {
		delta: GraphPosition;
		laneIds: string[];
		nodeIds: string[];
		/** Absolute lane positions shown at release. */
		lanePositions: Array<GraphPosition & {
			id: string;
		}>;
		/** Absolute node positions shown at release. */
		nodePositions: GraphNodePlacement[];
	}) => void) | undefined;
	/**
	 * A lane was Shift-dragged: groups were created, extended, merged or split.
	 * `layout` lists every lane geometry and membership to apply, plus the node
	 * offsets; the plugin applies it as is.
	 */
	onLaneGroupChange?: ((laneId: string, layout: GraphLaneGroupLayout) => void) | undefined;
	onEdgeCreate?: ((edge: {
		source: string;
		target: string;
	}) => void) | undefined;
	/** Annotations drawn over the graph, attached to a node, edge, lane or nothing. */
	annotations?: GraphAnnotation[] | undefined;
	/** An annotation was dragged: its new offset (its target never changes). */
	onAnnotationMove?: ((annotationId: string, offset: GraphPosition) => void) | undefined;
	/** An annotation was clicked (pressed and released without dragging). */
	onAnnotationSelect?: ((annotationId: string) => void) | undefined;
	/** The open/close button of a `collapsible` node was clicked: requested state. */
	onNodeToggle?: ((nodeId: string, collapsed: boolean) => void) | undefined;
	/** Side of the hover link handle, read when it appears (default right). */
	linkHandleSide?: (() => "left" | "right" | undefined) | undefined;
	/** An end handle of the selected edge was dropped on a node listed in its `reconnect`. */
	onEdgeEndDrop?: ((edgeId: string, end: "source" | "target", nodeId: string) => void) | undefined;
	onEdgeRouteChange?: ((edgeId: string, route: {
		taxiTurn?: number;
		curveDistance?: number;
	}) => void) | undefined;
	/**
	 * Node tap (null = empty canvas). `ids` is the whole node selection after
	 * Ctrl/Cmd-tap (toggle) or a Shift-drag box on the canvas.
	 */
	onSelect?: ((id: string | null, ids?: string[]) => void) | undefined;
	/** Tap on an edge that has an id; without it edges are not selectable. */
	onEdgeSelect?: ((edgeId: string, edgeIds?: string[]) => void) | undefined;
	/** The pointer is over an edge (`null` when it leaves it). */
	onEdgeHover?: ((edgeId: string | null) => void) | undefined;
	/** Shell internal: receives a finder of the edge under a graph point. */
	edgeAtRef?: {
		current: ((position: GraphPosition) => string | undefined) | null;
	} | undefined;
	/** Click on a lane header, without dragging it. */
	onLaneSelect?: ((laneId: string) => void) | undefined;
	/**
	 * Direct text edits (double-click or F2 on the element, F2 only on a lane). The graph shows the
	 * text it was given and only reports the edited one: the owner stores it,
	 * for the current language when it keeps several. Without the callback the
	 * element is not editable (nor in a `readonly` graph).
	 */
	onNodeTextChange?: ((nodeId: string, text: string) => void) | undefined;
	/**
	 * A node was double-clicked, on a `readonly` graph too. With it, a double-click
	 * on a node opens instead of editing its text (F2 still edits).
	 */
	onNodeOpen?: ((nodeId: string) => void) | undefined;
	onEdgeOpen?: ((edgeId: string) => void) | undefined;
	/**
	 * The icon of an edge was clicked, on a `readonly` graph too; the edge is
	 * neither selected nor opened. Without it a click on the icon acts on the edge.
	 */
	onEdgeIconClick?: ((edgeId: string) => void) | undefined;
	onEdgeTextChange?: ((edgeId: string, text: string) => void) | undefined;
	onAnnotationTextChange?: ((annotationId: string, text: string) => void) | undefined;
	onLaneTextChange?: ((laneId: string, text: string) => void) | undefined;
	/** Shell internal: receives a function opening the text editor of an element id (F2). */
	editRequestRef?: {
		current: ((id: string) => boolean) | null;
	} | undefined;
	/** Shell internal: receives a reader of the rendered nodes (positions and sizes). */
	renderedNodesRef?: {
		current: (() => Array<{
			id: string;
			position: GraphPosition;
			width: number;
			height: number;
		}>) | null;
	} | undefined;
	/** Shell internal: receives a converter from client to graph coordinates. */
	toGraphRef?: {
		current: ((clientX: number, clientY: number) => GraphPosition) | null;
	} | undefined;
	/**
	 * Alt+press on a node: the node does not move inside the graph, the caller
	 * may start a transfer out of it instead. `done` re-enables node dragging.
	 */
	onNodeExportStart?: ((nodeId: string, point: {
		clientX: number;
		clientY: number;
	}, done: () => void) => void) | undefined;
}
export interface GraphDefinition {
	legend?: GraphLegendDefinition | undefined;
	nodes: ValueSource<GraphNode[]>;
	edges: ValueSource<GraphEdge[]>;
	lanes?: ValueSource<GraphLane[]> | undefined;
	selectedId?: ValueSource<string | null | undefined> | undefined;
	/** Several selected nodes / edges; wins over `selectedId`. */
	selectedIds?: ValueSource<readonly string[] | null | undefined> | undefined;
	/** Counter source: each change fits the whole graph. */
	fitRequest?: ValueSource<number> | undefined;
	/** Direction of every lane; the owner stores it and transposes its lanes when it changes. */
	laneOrientation?: ValueSource<GraphLaneOrientation> | undefined;
	/** Grid source; the owner stores its cell size and switch. */
	grid?: ValueSource<GraphGrid | null | undefined> | undefined;
	readonly?: boolean | undefined;
	/** Shown while the graph is empty; a source may answer differently per graph, "" showing nothing. */
	emptyText?: string | ValueSource<string | null | undefined> | undefined;
	className?: string | undefined;
	/** Emitted with `{ nodeId, position, laneId, parentId, nodePositions }`. */
	moveEvent?: string | undefined;
	/**
	 * Emitted with `{ nodeId, x, y, width, height }` after a node is resized with
	 * the handles shown on the selected node. Without it no handle is drawn.
	 */
	nodeResizeEvent?: string | undefined;
	laneMoveEvent?: string | undefined;
	/** Emitted with `{ laneId, context }` on a lane-header click (not a drag). */
	laneSelectEvent?: string | undefined;
	laneResizeEvent?: string | undefined;
	/** Emitted with `{ groupId, delta, laneIds, nodeIds, lanePositions, nodePositions }`. */
	laneGroupMoveEvent?: string | undefined;
	/** Emitted with `{ laneId, layout }` after a Shift-drag of a lane. */
	laneGroupEvent?: string | undefined;
	/**
	 * Emitted with `{ nodePositions }` (absolute) when a plugin calls
	 * `ctx.graphs.applyPositions` on this view, e.g. an automatic layout.
	 */
	positionsEvent?: string | undefined;
	createEdgeEvent?: string | undefined;
	edgeRouteEvent?: string | undefined;
	/** Emitted with `{ edgeId, end, nodeId }` when an end of an edge is dropped on a node of its `reconnect`. */
	edgeEndEvent?: string | undefined;
	selectEvent?: string | undefined;
	/** Emitted with `{ edgeId, edgeIds, chainId? }` when an edge is tapped. */
	edgeSelectEvent?: string | undefined;
	/**
	 * Menu id opened by a right-click on an edge; its commands receive
	 * `{ edgeId, edgeIds }` (the selected edges when the clicked one is selected).
	 */
	edgeContextMenu?: string | undefined;
	/** Emitted with `{ nodeIds, edgeIds, annotationIds }` on Delete over the focused graph. */
	removeEvent?: string | undefined;
	/** Drag & drop / copy-paste of nodes (Alt+drag a node to take it out). */
	transfer?: TransferConfig | undefined;
	annotations?: ValueSource<GraphAnnotation[]> | undefined;
	/** Emitted with `{ annotationId, offset }` after an annotation is dragged. */
	annotationMoveEvent?: string | undefined;
	/** Emitted with `{ annotationId }` when an annotation is clicked without dragging. */
	annotationSelectEvent?: string | undefined;
	/** Emitted with `{ nodeId }` when a node is double-clicked; F2 still edits its text. */
	nodeOpenEvent?: string | undefined;
	/** Emitted with `{ nodeId, text }` after a node label is edited in place. */
	nodeTextEvent?: string | undefined;
	/** Emitted with `{ edgeId }` when an edge is double-clicked; F2 still edits its text. */
	edgeOpenEvent?: string | undefined;
	/** Emitted with `{ edgeId }` when an edge's icon is clicked, not the edge. */
	edgeIconEvent?: string | undefined;
	/** Emitted with `{ edgeId, text }` after an edge label is edited in place. */
	edgeTextEvent?: string | undefined;
	/** Emitted with `{ annotationId, text }` after a note is edited in place. */
	annotationTextEvent?: string | undefined;
	/** Emitted with `{ laneId, text }` after a lane title is edited in place. */
	laneTextEvent?: string | undefined;
	/** Emitted with `{ nodeId, collapsed }` when a node's open/close button is clicked. */
	nodeToggleEvent?: string | undefined;
}
export interface GraphDeclarativeProps extends GraphDefinition {
	context?: PlacementContext | undefined;
}
export interface FormField<C = unknown> {
	/** Key of the value inside the record. */
	key: string;
	/** Registered value type id ("text", "date", "color"…). */
	type: string;
	/** i18n key (or plain text) shown next to the widget. */
	label: string;
	/** i18n key (or plain text) shown under the label. */
	description?: string | undefined;
	/**
	 * Shown greyed in the empty field: usually the default the owner applies
	 * when the value is absent ("10", "auto"). Display only, never committed.
	 * In `ui.json`, a key-like text (`placeholder.auto`) is a plugin i18n key;
	 * anything else (`10`, `0.5`, `auto`) is shown as written.
	 */
	placeholder?: string | undefined;
	/** Config handed to the value type. */
	config?: C | undefined;
	/** Shown, never edited. */
	readonly?: boolean | undefined;
	/** Editable when several records are selected (default true). */
	multi?: boolean | undefined;
	order?: number | undefined;
}
export interface FormProps {
	fields: FormField[];
	/** The record being edited; null / undefined means "no selection". */
	values?: Record<string, unknown> | null | undefined;
	/** Validated value of one property. */
	onCommit?: ((key: string, value: unknown) => void) | undefined;
	/** "enter" (default) commits on Enter or blur; "change" on every keystroke. */
	commitOn?: "enter" | "change" | undefined;
	/** i18n key (or plain text) shown when there is no record. */
	emptyText?: string | undefined;
	disabled?: boolean | undefined;
	className?: string | undefined;
}
export interface FormDefinition {
	fields: FormField[];
	/** Where the edited record comes from, e.g. the selected task. */
	values: ValueSource<Record<string, unknown> | null | undefined>;
	/** Panel title while this form is the active alternative of `forms`. */
	title?: string | undefined;
	/** Event emitted on validation, with `{ key, value, context }`. */
	event?: string | undefined;
	commitOn?: "enter" | "change" | undefined;
	emptyText?: string | undefined;
	className?: string | undefined;
}
/**
 * A form contributed to the shell's properties panel for one selection kind.
 * Several plugins may contribute to the same kind: each form is a section.
 *
 * `values` is evaluated with `{ selection: { kind, ids, context }, ...context }`
 * and returns one record per selected id (an array), or a single record.
 * A validation emits `event` with `{ key, value, ids, kind, context, ...context }`.
 */
export interface PropertyFormDefinition {
	id: string;
	pluginId: string;
	/** Selection kind, e.g. "graph-lab:node". */
	selection: string;
	/** Section title (i18n key); the panel title uses the first section's. */
	title?: string | undefined;
	/** Section title (i18n key) when several items are selected. */
	titleMany?: string | undefined;
	/** Fixed, or a value source evaluated with the selection, like `values`. */
	fields: FormField[] | ValueSource<FormField[]>;
	values: ValueSource<ReadonlyArray<Record<string, unknown> | null | undefined> | Record<string, unknown> | null | undefined>;
	event?: string | undefined;
	commitOn?: "enter" | "change" | undefined;
	order?: number | undefined;
	/**
	 * Tab of the right panel that shows the section, as an i18n key that is also its title; absent is the
	 * properties tab. Forms giving the same key share the tab.
	 */
	tab?: string | undefined;
}
/** A reactive typed value rendered by the shell in a declarative surface. */
export interface DeclarativeValueDefinition {
	type: string;
	value: ValueSource<unknown>;
	config?: unknown;
	size?: ValueDisplaySize | undefined;
	hideWhenFalsy?: boolean | undefined;
	className?: string | undefined;
}
/** A reusable shape template; the receiving plugin decides how to create it. */
export interface PaletteItem {
	id: string;
	label: string;
	shape?: GraphNodeShape;
	color?: string;
	icon?: GraphNodeIcon;
	description?: string;
	data?: Record<string, unknown>;
	/** Preview an edge instead of a node, with the look of a graph edge; `shape` and `icon` are then ignored. */
	edge?: Pick<GraphEdge, "color" | "lineStyle" | "variant" | "width" | "arrows">;
}
export interface PaletteSection {
	/** Stable id: the panel keeps the section's collapsed state under it. */
	id: string;
	/** i18n key, or literal text when `translate` is false. */
	title: string;
	/** Items, or a source re-read whenever it notifies. */
	items: PaletteItem[] | ValueSource<PaletteItem[]>;
	transfer: {
		export: {
			kind: string;
		};
	};
	defaultCollapsed?: boolean;
	/** Click without dragging emits { id, data, sectionId, context }. */
	selectEvent?: string;
	/** Header add button emits { sectionId, context } and reveals the section. */
	addEvent?: string;
	/** i18n key for the add button tooltip. */
	addTitle?: string;
	/**
	 * F2 on a card edits its label in place and emits
	 * `{ id, text, sectionId, context }`. Only with `translate: false`, where
	 * labels are data; a translated label is a key and stays read-only.
	 */
	textEvent?: string;
	/**
	 * Double-click on a card emits `{ id, data, sectionId, context }`, instead of
	 * editing its label (F2 still edits).
	 */
	openEvent?: string;
	/** False displays the title and item labels/descriptions literally; defaults to true. */
	translate?: boolean;
}
export interface PaletteFilterOption {
	id: string;
	/** Displayed literally, including options supplied by data. */
	label: string;
	color?: string;
}
export interface PaletteFilters {
	options: PaletteFilterOption[] | ValueSource<PaletteFilterOption[]>;
	selectedIds?: ValueSource<readonly string[] | null | undefined>;
	/** Emits { selectedIds, filterId, checked, context }; the owner updates state. */
	changeEvent?: string;
	mode?: "multiple" | "single";
}
export interface PaletteDefinition {
	filters?: PaletteFilters;
	/**
	 * Fixed sections, or a source of runtime section contracts re-read whenever
	 * it notifies (so a plugin can project sections from the active document).
	 */
	sections: PaletteSection[] | ValueSource<PaletteSection[]>;
	selectedIds?: ValueSource<readonly string[] | null | undefined>;
	/** Compact grid: 2 (default) or 3 columns. */
	columns?: number;
	emptyText?: string;
	className?: string;
}
export interface TreeItem {
	id: string;
	/** i18n key or plain text. */
	label: string;
	icon?: IconComponent | undefined;
	/** i18n key or plain text, shown as the row tooltip. */
	description?: string | undefined;
	/** i18n key or plain text, shown as a small badge before the trailing mark. */
	badge?: string | undefined;
	/** Small marker aligned right, e.g. "•" for a modified document. */
	trailing?: string | undefined;
	/** Payload of the click event and context of the right-click menu. */
	payload?: Record<string, unknown> | undefined;
	disabled?: boolean | undefined;
	/** Sub-items: the declaration becomes a foldable tree. */
	children?: TreeItem[] | undefined;
	/** Right-click menu for this row only, overriding the tree's `contextMenu`. */
	contextMenu?: string | undefined;
	/** Tree node folded open on first render. */
	defaultExpanded?: boolean | undefined;
	/** Small inline button at the end of the row; emits the tree event with its payload. */
	action?: TreeItemAction | undefined;
}
export interface TreeItemAction {
	icon: IconComponent;
	/** i18n key or plain text: tooltip and accessible name. */
	label: string;
	payload: Record<string, unknown>;
}
export interface TreeDefinition {
	/** Where the rows come from, e.g. `valueFrom(slice, (state) => …)`. */
	items: ValueSource<TreeItem[]>;
	/** Id of the highlighted row. */
	selectedId?: ValueSource<string | null | undefined> | undefined;
	/** Event emitted on row click, with the item's payload. */
	event?: string | undefined;
	/** Menu id opened on right-click, with the item's payload as context. */
	contextMenu?: string | undefined;
	/** i18n key shown when there is no item. */
	emptyText?: string | undefined;
	className?: string | undefined;
}
export interface TreeProps extends TreeDefinition {
	/** Extra context merged into the payload of the context menu. */
	context?: PlacementContext | undefined;
}
export type ListDefinition = TreeDefinition;
export type ListProps = TreeProps;
/** A panel made of shell components only: a toolbar and/or a tree/list/graph. */
export interface PanelDefinition {
	/**
	 * Toolbar rendered above the tree. `true` uses the panel's own toolbar id
	 * (`panel:<pluginId>:<contributionId>`); a string targets another toolbar.
	 */
	toolbar?: boolean | string | undefined;
	/** Preferred declaration. */
	tree?: TreeDefinition | undefined;
	/** Backward-compatible alias: list = one-level tree. */
	list?: ListDefinition | undefined;
	/** Positioned nodes, directed edges and optional swimlanes. */
	graph?: GraphDefinition | undefined;
	/** Properties of the selected record, one widget per property. */
	form?: FormDefinition | undefined;
	/** Mutually exclusive forms: the first with a record is shown and titles the panel. */
	forms?: FormDefinition[] | undefined;
	/** A reactive value rendered through the registered value-type system. */
	value?: DeclarativeValueDefinition | undefined;
	/** Compact shape templates grouped in collapsible sections. */
	palette?: PaletteDefinition | undefined;
}
export interface TableColumn<C = unknown> {
	/** Key of the value inside a row. */
	key: string;
	/** Registered value type id ("text", "date", "notes:priority"…). */
	type: string;
	/** i18n key (or plain text) shown in the header. */
	title: string;
	/** i18n key (or plain text) shown as the header tooltip. */
	description?: string | undefined;
	/** Config handed to the value type (enum options, duration units…). */
	config?: C | undefined;
	/** Cells become editable on double-click / Enter. */
	editable?: boolean | undefined;
	/** Tailwind width class, e.g. "w-64". */
	width?: string | undefined;
	/** Resolved pixel width (set by the shell from the saved layout). */
	pixelWidth?: number | undefined;
	order?: number | undefined;
	/** false = no filter for this column. Defaults to filterable. */
	filterable?: boolean | undefined;
	/**
	 * Frozen on the left while scrolling horizontally. Declared value is the
	 * default; the user's per-view layout overrides it.
	 */
	pinned?: boolean | undefined;
}
/**
 * Filter operators. `contains` matches the text of the value, `in` one of the
 * listed values (enum options), `between` an inclusive numeric/date range
 * (`value: [min, max]`, either bound may be null), `equals` a strict value.
 */
export type TableFilterOp = "contains" | "in" | "between" | "equals";
/** One column filter; plain JSON so the view state can persist it. */
export interface TableFilter {
	key: string;
	op: TableFilterOp;
	value: unknown;
}
/** Filter editor kind a column gets, inferred from its type and config. */
export type TableFilterKind = "text" | "number" | "date" | "enum" | "boolean";
export interface TableRow {
	/** Row identifier. Another field can be used through `idKey`. */
	id?: string;
	[key: string]: unknown;
}
/** User layout of one column: kept by the shell's view-state service. */
export interface TableColumnLayout {
	key: string;
	/** false = hidden by the user. */
	visible?: boolean | undefined;
	/** Width in pixels, set by dragging the header edge. */
	width?: number | undefined;
	/** Frozen on the left; overrides the column's declared `pinned`. */
	pinned?: boolean | undefined;
}
/** User layout of a whole table. Plain JSON, stored by the owning plugin. */
export interface TableViewState {
	columns?: TableColumnLayout[] | undefined;
	/** false = hide the input row of a creatable table. Defaults to visible. */
	createRowVisible?: boolean | undefined;
	/** Column the user sorted by clicking its header. */
	sort?: TableSort | undefined;
	/** Parent rows the user unfolded (hierarchical tables). */
	expanded?: string[] | undefined;
	/** Column filters, combined with AND. */
	filters?: TableFilter[] | undefined;
	/** true = show the filter row under the header. */
	filterRowVisible?: boolean | undefined;
}
/** Sort order requested by a header click. */
export interface TableSort {
	key: string;
	direction: "asc" | "desc";
}
/** One window of rows asked to a {@link TableDataProvider}. */
export interface TableRowRequest {
	offset: number;
	limit: number;
	sort?: TableSort | undefined;
	/** Active filters: a provider applies them itself (AND). */
	filters?: TableFilter[] | undefined;
}
export interface TableRowResponse {
	/** Rows `offset .. offset + rows.length`, already sorted. */
	rows: TableRow[];
	/** Total number of rows (known or estimated). */
	total: number;
}
/**
 * Paged, possibly asynchronous rows (a database, a server…). The table only
 * asks the window it shows, and sorting is delegated through `request.sort`.
 * `subscribe` tells the table its cached pages are stale.
 */
export interface TableDataProvider {
	getRows(request: TableRowRequest, context: PlacementContext): Promise<TableRowResponse> | TableRowResponse;
	subscribe?(listener: () => void): () => void;
}
/** What a `tables` binding may be: rows, or a paged provider. */
export type TableRowsBinding = ValueSource<TableRow[]> | ValueSource<TableRow[] | TableDataProvider> | TableDataProvider;
export interface TableProps {
	columns: TableColumn[];
	rows: TableRow[];
	/** Field holding the row identifier. Defaults to "id". */
	idKey?: string | undefined;
	/** Called with the validated value of an editable cell. */
	onCommit?: ((rowId: string, columnKey: string, value: unknown) => void) | undefined;
	/**
	 * Row click (selection, opening a document…). Reported for every column,
	 * including editable ones: a single click selects, a double click edits.
	 */
	onRowClick?: ((rowId: string) => void) | undefined;
	/** Identifier of the current row: highlighted, like a selection. */
	activeId?: string | null | undefined;
	/** Several current rows (multi-selection); wins over `activeId`. */
	activeIds?: readonly string[] | undefined;
	/**
	 * Multi-selection: a click reports the next set of rows (Ctrl/Cmd-click
	 * toggles one, Shift-click extends a range, Ctrl+A takes every row).
	 * When given it replaces `onRowClick`.
	 */
	onSelectionChange?: ((rowIds: string[], clickedId: string) => void) | undefined;
	/**
	 * Show the input row on top: the editable columns are filled there and the
	 * `+` button reports the collected values. The table creates nothing itself.
	 */
	creatable?: boolean | undefined;
	/** Show the checkboxes and the trash button (Delete key also works). */
	deletable?: boolean | undefined;
	/** Called with the values typed in the input row. */
	onCreate?: ((values: Record<string, unknown>) => void) | undefined;
	/** Called with the identifiers of the checked rows. */
	onDelete?: ((rowIds: string[]) => void) | undefined;
	/** i18n key (or plain text) shown when there is no row. */
	emptyText?: string | undefined;
	/** Extra classes for the table container (sizing, scrolling). */
	className?: string | undefined;
	/**
	 * User layout (column order, hidden columns, widths). Provided by the
	 * shell's view-state service when the table lives in a work-area tab.
	 */
	layout?: TableViewState | undefined;
	/** Reports a layout the user changed, so the shell can remember it. */
	onLayoutChange?: ((next: TableViewState) => void) | undefined;
	/**
	 * Paged mode: number of rows the table scrolls through, `rowAt(i)` gives the
	 * loaded row (undefined = still loading, drawn as a placeholder) and
	 * `onVisibleRange` asks the owner to load a window. Without them `rows` is
	 * the whole, already sorted list.
	 */
	rowCount?: number | undefined;
	rowAt?: ((index: number) => TableRow | undefined) | undefined;
	onVisibleRange?: ((start: number, end: number) => void) | undefined;
	/** true while the first page is loading (no empty text yet). */
	loading?: boolean | undefined;
	/** Sort shown in the header; header clicks call `onSortChange`. */
	sort?: TableSort | undefined;
	onSortChange?: ((sort: TableSort | undefined) => void) | undefined;
}
/**
 * Manifest-side table: the rows and the current row come from value sources
 * (evaluated with the placement context, so a work-area tab can pass its own
 * `params`), and every gesture emits the declared event.
 */
export interface TableDefinition {
	/** Fixed, or a value source when the columns depend on the view's document. */
	columns: TableColumn[] | ValueSource<TableColumn[]>;
	/** Rows in memory, or a paged {@link TableDataProvider} (sync or async). */
	rows: ValueSource<TableRow[] | TableDataProvider> | ValueSource<TableRow[]>;
	idKey?: string | undefined;
	activeId?: ValueSource<string | null | undefined> | undefined;
	/** Current rows of a multi-selection; wins over `activeId`. */
	activeIds?: ValueSource<readonly string[] | null | undefined> | undefined;
	creatable?: boolean | undefined;
	deletable?: boolean | undefined;
	emptyText?: string | undefined;
	className?: string | undefined;
	/** Emitted with `{ ...params, values, context }`. */
	createEvent?: string | undefined;
	/** Emitted with `{ ...params, rowIds, context }`. */
	deleteEvent?: string | undefined;
	/** Emitted with `{ ...params, rowId, key, value, context }`. */
	commitEvent?: string | undefined;
	/**
	 * Emitted with `{ ...params, rowId, rowIds, context }`: `rowId` is the
	 * clicked row, `rowIds` the whole selection after Ctrl / Shift / Ctrl+A.
	 */
	selectEvent?: string | undefined;
	/** Drag & drop / copy-paste of rows. */
	transfer?: TransferConfig | undefined;
	/** Sub-rows unfolded under each parent row. */
	children?: TableChildren | undefined;
	/** Show the Export button (CSV / Excel of the shown rows and columns). */
	export?: boolean | TableExportConfig | undefined;
	/** Show the Import button; the plugin applies the mapped rows. */
	import?: TableImportConfig | undefined;
}
export interface TableExportConfig {
	/** File name without extension (i18n key or plain text). */
	fileName?: string | undefined;
}
/**
 * Import of CSV / Excel rows. The shell parses the file, lets the user map
 * its columns and converts the values with the column types; the plugin
 * receives `{ ...params, rows, columns, context }` ({@link TableImportPayload})
 * and decides to create or update.
 */
export interface TableImportConfig {
	event: string;
	/** Column that identifies existing rows (e.g. "id"), offered in mapping. */
	keyColumn?: string | undefined;
}
export interface TableImportPayload {
	/** Converted values keyed by column key; unmapped columns are absent. */
	rows: Record<string, unknown>[];
	/** Column keys the user mapped. */
	columns: string[];
}
/**
 * Sub-rows of a hierarchical table. `rows` is evaluated with the placement
 * context plus `parentId`, only for unfolded parents. Child rows use the
 * parent's columns (by key). Events default to the parent's, and always
 * carry `parentId`.
 */
export interface TableChildren {
	rows: ValueSource<TableRow[]>;
	/** Row field telling a parent has children (number > 0 or true). */
	hasChildren?: string | undefined;
	/** Column key filled by the "+ sub-item" input of an unfolded parent. */
	createKey?: string | undefined;
	createEvent?: string | undefined;
	commitEvent?: string | undefined;
	deleteEvent?: string | undefined;
	/** Emitted with `{ ...params, parentId, rowId, rowIds }` for child clicks. */
	selectEvent?: string | undefined;
}
export interface TableDeclarativeProps extends TableDefinition {
	context?: PlacementContext | undefined;
}
/** Plugin-owned methodology, loaded only when the model requests it. */
export interface AiSkill {
	/** Stable local id, qualified as `<pluginId>:<id>` for the model. */
	id: string;
	/** Owner i18n key or literal title. */
	title: string;
	/** Owner i18n key or literal description, including when to use the skill. */
	description: string;
	/** Plugin-relative Markdown resource path. */
	file: string;
}
/**
 * A skill offered by a host plugin (e.g. a module skill handed over by the
 * application's environment). Its id is module-qualified, `namespace/name`,
 * so it never clashes with plugin skills (`<pluginId>:<id>`).
 */
export interface AiHostSkill {
	/** Qualified id, e.g. `scflow/image_to_model`. */
	id: string;
	/** Literal title shown when the skill is activated. */
	title: string;
	/** Literal description, including when to use the skill. */
	description: string;
	/** Action ids the skill relies on; it is offered only if all of them are. */
	uses: string[];
}
/** A host plugin's skills and how to read one skill's Markdown body. */
export interface AiSkillCatalog {
	skills: AiHostSkill[];
	/** Returns the Markdown body of a catalogue skill, on demand. */
	load(id: string): Promise<string>;
}
/** Code-side bindings a manifest can reference by name. */
export interface ManifestBindings {
	/** The plugin slice the `from: "slice"` selectors read. */
	slice?: Readable<Record<string, unknown>>;
	icons?: Record<string, IconComponent>;
	states?: Record<string, CommandStateSource>;
	values?: Record<string, ValueSource<unknown>>;
	items?: Record<string, ValueSource<TreeItem[]>>;
	/** Rows of a declarative table, usually derived from domain data. */
	tables?: Record<string, TableRowsBinding>;
	graphNodes?: Record<string, ValueSource<GraphNode[]>>;
	graphEdges?: Record<string, ValueSource<GraphEdge[]>>;
	graphLanes?: Record<string, ValueSource<GraphLane[]>>;
	payloads?: Record<string, unknown | ((context: PlacementContext) => unknown)>;
	components?: Record<string, ComponentType>;
	/** `run` functions of the actions the manifest declares. */
	actions?: Record<string, ActionDefinition["run"]>;
}
/** The tab an engine instance renders inside. */
export interface ViewEngineContext {
	tabId: string;
	params: Record<string, unknown>;
	/** Id of the declared view (e.g. the schema a shared table source serves). */
	viewId?: string;
	/** Plugin that declared the view. */
	pluginId?: string;
	/** Extra placement keys the shell may add. */
	[key: string]: unknown;
}
export interface ViewEngineProps<TConfig = unknown> {
	/** The view's `config`, already resolved by the shell when it knows the type. */
	config: TConfig;
	context: ViewEngineContext;
	/** Code-side bindings, for engines resolving their own data selectors. */
	bindings?: ManifestBindings | undefined;
}
export interface ViewEngine<TConfig = unknown, TState = unknown> {
	/** Matched against a view's `type`. */
	id: string;
	/** Owning plugin, when the engine comes from one. */
	pluginId?: string | undefined;
	Component: ComponentType<ViewEngineProps<TConfig>>;
	/** Presentation state of one tab, ready to store as JSON. */
	captureState?: (tabId: string) => TState | undefined;
	/** Reapply a snapshot to a tab that is being reopened. */
	restoreState?: (tabId: string, state: TState) => void;
	/** Called when the tab closes. */
	cleanup?: (tabId: string) => void;
}
/** A view as the manifest declares it, once the shell has resolved its config. */
export interface ViewDeclaration<TConfig = unknown> {
	type: string;
	config: TConfig;
}
/** Places in the chrome a plugin can render into. */
export type Surface = "topBar" | "leftSidebar" | "rightPanel" | "bottomPanel" | "statusBar";
export interface Contribution {
	id: string;
	pluginId: string;
	surface: Surface;
	/** Shown as the panel/tab title. Omit for bare top bar or status bar items. */
	title?: string | undefined;
	/** Reactive title overriding `title` while it returns a string. */
	titleSource?: {
		subscribe(listener: () => void): () => void;
		get(): string | undefined;
	} | undefined;
	icon?: ComponentType<{
		className?: string;
	}> | undefined;
	order: number;
	component: ComponentType;
	/** The contribution renders its own toolbar: the panel header skips it. */
	ownToolbar?: boolean | undefined;
	/** Help key: F1 in this panel opens the documentation topic that lists it. */
	help?: string | undefined;
}
/** A document view rendered inside a work-area tab. */
export interface ViewDefinition {
	id: string;
	pluginId: string;
	/** View engine rendering it, for declarative views ("table", "map"…). */
	type?: string | undefined;
	component: ComponentType<{
		tabId: string;
		params: Record<string, unknown>;
	}>;
	/** Document type this view belongs to (declared in ui.json). */
	document?: string | undefined;
	/** Namespaced i18n key for menus, when declared. */
	title?: string | undefined;
	/** Created automatically for a new document of its type. */
	default?: boolean | undefined;
	/** Several instances per document; defaults to false for tables, true otherwise. */
	multiple?: boolean | undefined;
	/** Help key: F1 in this view opens the documentation topic that lists it. */
	help?: string | undefined;
}
export interface Command {
	id: string;
	pluginId: string;
	/** i18n key. */
	title: string;
	/** e.g. "mod+s" — "mod" is Cmd on macOS, Ctrl elsewhere. */
	shortcut?: string | undefined;
	/** Event emitted when the command runs. */
	event: string;
	payload?: unknown;
	/** Default icon for toolbar placements. */
	icon?: IconComponent | undefined;
	/** Default state source, inherited by every placement (and the palette). */
	state?: CommandStateSource | undefined;
	/** Keep the command out of the command palette (placement-only actions). */
	hidden?: boolean | undefined;
}
/** Shape of the data a plugin stores, declared for tooling and inspection. */
export interface ModelDefinition {
	id: string;
	pluginId: string;
	description?: string | undefined;
	fields: Record<string, string>;
}
export type ServiceOverrides = Partial<Omit<Services, "platform">>;
export type GraphArrangeMode = "align" | "space";
export interface GraphViewNode extends GraphNode {
	position: GraphPosition;
	width: number;
	height: number;
}
export interface GraphViewSnapshot {
	tabId: string;
	viewId: string | undefined;
	params: Record<string, unknown>;
	nodes: GraphViewNode[];
	edges: GraphEdge[];
	lanes: GraphLane[];
	/** Direction of the lanes (absent = vertical). */
	laneOrientation?: GraphLaneOrientation | undefined;
}
/** Placement context of a view toolbar: `{ tabId, params }`. */
export interface GraphViewTarget {
	tabId?: string | undefined;
	params?: Record<string, unknown> | undefined;
}
export interface GraphViewsApi {
	/**
	 * What a node measures when it declares no size, and the gap a placement
	 * keeps between two nodes, edge to edge, in graph units: the values the
	 * renderer uses, so a layout can plan without measuring.
	 */
	readonly nodeSize: {
		readonly width: number;
		readonly height: number;
		readonly gap: number;
	};
	/** What an open graph shows, or null when no graph is mounted for this tab. */
	snapshot(target: GraphViewTarget): GraphViewSnapshot | null;
	/**
	 * A JSON-able picture of what a graph shows (nodes with rendered positions,
	 * edges with stable ids, lanes, annotations, resolved legend), independent
	 * of the plugin that owns the data. Without `tabId` it reads the active tab.
	 * Null when no graph is mounted there.
	 */
	dump(target?: GraphViewTarget): GraphDump | null;
	/** Validate dump text or an already parsed value; never throws. */
	parseDump(input: unknown): GraphDumpParseResult;
	/** The canonical text of a dump (indented JSON, trailing newline). */
	formatDump(dump: GraphDump): string;
	/**
	 * Send absolute node positions to the view's `positionsEvent`, applied by
	 * its owner in one transaction. While the view's grid is on, nodes other than
	 * containers are snapped to it first. Returns false when the view declares no
	 * event.
	 */
	applyPositions(target: GraphViewTarget, nodePositions: GraphNodePlacement[]): boolean;
	/**
	 * Align the centres of these nodes, or space them evenly, in the direction
	 * the selection already has (a row or a column). The result goes through
	 * `applyPositions`: one transaction, on the grid while it is on. Returns false
	 * with too few nodes (2 to align, 3 to space) or no positions event.
	 */
	arrange(target: GraphViewTarget, nodeIds: readonly string[], mode: GraphArrangeMode): boolean;
	/** Offer a capability for a graph view type (`viewId`). */
	provide<T>(capability: string, viewId: string, implementation: T): () => void;
	/** Capability implementations by view id. */
	providers<T>(capability: string): Map<string, T>;
	/** Notified when providers change. */
	subscribeProviders(listener: () => void): () => void;
	/**
	 * Notified (with the tab id) after a mounted graph rendered a change of its
	 * structure: nodes added/removed, edges, nesting or lanes. Position-only
	 * updates never notify, so a listener may apply positions safely.
	 */
	subscribeTopology(listener: (tabId: string) => void): () => void;
	/** Completed user node moves and lane resizes only; applying layout positions never notifies. */
	subscribeNodeMoves(listener: (tabId: string) => void): () => void;
}
export interface AppSelection {
	/** Namespaced kind, e.g. "graph-lab:node". */
	kind: string;
	ids: string[];
	/** Owner data travelling with the selection (docId…), merged in commits. */
	context?: Record<string, unknown> | undefined;
}
export interface SelectionApi {
	/**
	 * Publish the selection of a scope: one entry, or several (compound
	 * selection, e.g. an edge and the flow it represents). null, an empty array
	 * or entries without ids clear it.
	 */
	set(scope: string | ScopeLike, selection: AppSelection | readonly AppSelection[] | null): void;
	/** Primary (first) entry of a scope. */
	get(scope: string | ScopeLike): AppSelection | null;
	/** Every entry of a scope. */
	getAll(scope: string | ScopeLike): AppSelection[];
	/** Primary entry of the active work-area tab. */
	current: Readable<AppSelection | null>;
	/** Every entry of the active work-area tab. */
	currentAll: Readable<AppSelection[]>;
	/** Every scope, e.g. to highlight a view's own selection. */
	subscribe(listener: () => void): () => void;
	/** Drop ids of a kind from every scope (deleted entities). */
	prune(kind: string, ids: string[]): void;
	/** Scope key of a view context or of an event payload carrying one. */
	scopeOf(value: unknown): string;
}
/**
 * A view context (`{ tabId }`), a side panel (`{ panel }`) or an event
 * payload carrying `context`. Panel scopes (`panel:<pluginId>.<panelId>`)
 * let a declarative side panel — a palette — publish a selection without an
 * open work-area view; the properties panel follows the most recent source.
 */
export type ScopeLike = {
	tabId?: unknown;
	panel?: unknown;
	context?: {
		tabId?: unknown;
	} | undefined;
};
declare const LOG_LEVELS: readonly [
	"off",
	"error",
	"warn",
	"info",
	"debug",
	"trace"
];
export type LogLevel = (typeof LOG_LEVELS)[number];
export interface Logger {
	error(...args: unknown[]): void;
	warn(...args: unknown[]): void;
	info(...args: unknown[]): void;
	debug(...args: unknown[]): void;
	/** Very fine-grained flow: only printed at the "trace" level. */
	trace(...args: unknown[]): void;
	/** A child scope, e.g. `log.child("table")` -> `[graph-lab/table]`. */
	child(scope: string): Logger;
	/** The level currently set in the general settings. */
	level(): LogLevel;
	/** True when a message of that level would be printed. */
	enabled(level: Exclude<LogLevel, "off">): boolean;
	/** Follow level changes (e.g. to attach a debug view). Returns an unsubscribe. */
	onLevelChange(listener: (level: LogLevel) => void): () => void;
}
export type SplitOrientation = "horizontal" | "vertical";
export interface TabGroupNode {
	type: "group";
	id: string;
	tabIds: string[];
	activeTabId: string | null;
}
export interface TabSplitNode {
	type: "split";
	id: string;
	orientation: SplitOrientation;
	sizes: [
		number,
		number
	];
	children: [
		WorkAreaNode,
		WorkAreaNode
	];
}
export type WorkAreaNode = TabGroupNode | TabSplitNode;
export interface TabViewState {
	/** Stable tab id the plugin uses (kept so the plugin's own events match). */
	id: string;
	viewId: string;
	title: string;
	/** Work-area group the tab lived in, so side-by-side splits come back. */
	groupId?: string | undefined;
	/** Event the shell emits instead of closing the tab itself. */
	closeEvent?: string | undefined;
	/** The tab that was selected in its group. */
	active?: boolean | undefined;
	/** Tab parameters besides the scope key (plain JSON), e.g. which view instance. */
	params?: Record<string, unknown> | undefined;
}
/** Presentation state of one view, as its engine produced it. */
export interface ViewSnapshot {
	/** Engine the state came from ("table", "graph", "map"…). */
	type?: string | undefined;
	state?: unknown;
}
/** Everything the shell remembers for one entity. Plain JSON. */
export interface ScopeViewState {
	version: number;
	/**
	 * Scope key the tab ids were built from. A document reopened from a file
	 * gets a new key, so restore rewrites the ids and the plugin's own
	 * `tab.update` / `tab.close` events keep matching.
	 */
	scopeKey?: string | undefined;
	tabs: TabViewState[];
	/**
	 * Per tab id, so two views of the same kind (two task tables) keep their own
	 * layout. Older files keyed by view id are still read.
	 */
	views: Record<string, ViewSnapshot>;
	/** How those tabs were arranged: groups, split orientations and sizes. */
	layout?: WorkAreaNode | undefined;
}
/** The plugin-facing surface of the service. */
export interface ViewStateApi {
	/** Snapshot of the open views of one entity, ready to store as JSON. */
	capture(scopeKey: string, options?: {
		paramKey?: string;
	}): ScopeViewState;
	/** Reopen and reconfigure those views. False when nothing was restored. */
	restore(scopeKey: string, state: unknown, options?: {
		paramKey?: string;
	}): boolean;
	/** Add a view engine (`map`, `calendar`…) usable by any view declaration. */
	registerEngine<TConfig, TState>(engine: ViewEngine<TConfig, TState>): () => void;
}
/** A view created inside a document: `tasks:2` is the second tasks view. */
export interface DocumentView {
	/** `<typeId>:<n>`, unique inside the document. */
	key: string;
	typeId: string;
	/** Extra tab parameters given by the view-type provider (e.g. an entity). */
	params?: Record<string, unknown> | undefined;
	/** Free title chosen by the user; default is `<document>:<key>`. */
	title?: string | undefined;
}
/** What is persisted about an open document: never its data. */
export interface DocumentMeta {
	id: string;
	/** Document type id, owned by one plugin (`note`…). */
	typeId: string;
	title: string;
	path?: string | undefined;
	dirty?: boolean | undefined;
	undoDepth?: number | undefined;
	redoDepth?: number | undefined;
	views: DocumentView[];
}
export interface DocumentsModel {
	documents: DocumentMeta[];
	activeDocId: string | null;
	/** View last activated per document, for the tree highlight. */
	activeViewKey?: Record<string, string> | undefined;
}
/** A plugin callback may answer now or later: `documents` always awaits it. */
export type MaybePromise<T> = T | Promise<T>;
export interface DocumentsReadable<T> {
	get(): T;
	subscribe(listener: () => void): () => void;
}
/**
 * A plugin's transactional store, driven by `documents` around every user
 * transaction. `D` is opaque and JSON-serializable. Order per transaction:
 * `begin` → (handlers edit, or `revert(delta)` for undo/redo) → `prepare`
 * (may throw to veto) → `commit` | `rollback`. The delta `prepare` returns
 * for a transaction containing `revert(d)` must be the inverse of `d`.
 * Stacks only change at commit.
 */
export interface DocumentHistory<D = unknown> {
	begin(docId: string, label?: string): Promise<void>;
	/** Phase 1, may throw to veto. `delta` = what changed since begin (null if nothing). */
	prepare(docId: string): Promise<{
		changed: boolean;
		delta: D | null;
	}>;
	/** Phase 2, must not fail. */
	commit(docId: string): Promise<void>;
	/** Discard every change since begin. */
	rollback(docId: string): Promise<void>;
	/** Apply the inverse of `delta` in the current transaction. Throws `stale_delta` if the state doesn't match. */
	revert(docId: string, delta: D): Promise<void>;
}
/** A kind of document one plugin owns (a note, a project…). */
export interface DocumentTypeDefinition {
	id: string;
	/** i18n key (already namespaced) or plain text, shown in "New". */
	title: string;
	/** Extensions offered by the file dialogs. */
	extensions?: string[] | undefined;
	/** Default file extension for "Save as" (no dot), e.g. "note.json". */
	defaultExtension?: (() => string) | undefined;
	/** Put a new, empty document in memory. */
	create(docId: string): MaybePromise<void>;
	/** The `type` of the file, as `publisher:type`. Default: `id`. */
	fileType?: string | undefined;
	/**
	 * Top-level file sections this type owns. Default: `["data"]`, which holds a
	 * dataset; a type with other content declares its own key. With one section
	 * `load` and `save` use its value, with several an object by key.
	 */
	sections?: string[] | undefined;
	/** Sections of the `data` of an `app-document` file, when not the only section. */
	convertData?: ((data: unknown) => Record<string, unknown>) | undefined;
	/** Data version of an open document, `<major>.<minor>`, saved in the section `ui`. */
	dataVersion?: ((docId: string) => string | undefined) | undefined;
	/** Whether the references of a view still hold; asked when the data version changed. */
	viewExists?: ((docId: string, view: DocumentView) => boolean) | undefined;
	/**
	 * Put a document read from a file in memory, from its sections. `text` is the
	 * whole file as it was read, absent when the data does not come from a file.
	 */
	load(docId: string, data: unknown, text?: string): MaybePromise<void>;
	/** What goes into its sections when saving. */
	save(docId: string): MaybePromise<unknown>;
	/**
	 * Read a file written before the envelope existed. Return `null` when the
	 * text is not one of yours.
	 */
	parseLegacy?: ((text: string) => MaybePromise<{
		data: unknown;
		title?: string | undefined;
	} | null>) | undefined;
	/**
	 * Transactional store driving undo / redo with deltas. Preferred over
	 * `snapshot` / `restore` when present.
	 */
	history?: DocumentHistory | undefined;
	/** Fallback: everything undo restores (JSON). Omit both to opt out. */
	snapshot?: ((docId: string) => MaybePromise<unknown>) | undefined;
	restore?: ((docId: string, snapshot: unknown) => MaybePromise<void>) | undefined;
	/** Drop the in-memory data of a closed document. */
	dispose(docId: string): MaybePromise<void>;
	/** View types created for a brand new document (e.g. `["editor"]`). */
	defaultViews?: string[] | undefined;
}
/** A kind of view that can be created inside documents. */
export interface ViewTypeDefinition {
	/** Unique id, used in view keys: `tasks` gives `tasks:1`, `tasks:2`… */
	id: string;
	/** Registered work-area view (`<pluginId>:<viewId>`). */
	viewId: string;
	/** i18n key (already namespaced) or plain text, shown in "New view". */
	title: string;
	/** View engine (`table`, `graph`, `map`…): groups the type in the document tree. */
	engine?: string | undefined;
	/** Several instances per document. Default: false for tables, true otherwise. */
	multiple?: boolean | undefined;
}
/** What one view type offers for one document. */
export interface ViewTypeOffer {
	typeId: string;
	/** Extra tab params (an entity name…), also used to label the entry. */
	params?: Record<string, unknown> | undefined;
	/** Menu label override (i18n key or text). */
	title?: string | undefined;
}
/** Decides, per document, which view types to offer. */
export interface ViewTypeProvider {
	viewTypesFor(document: DocumentMeta): ViewTypeOffer[];
	/** Notify when the offers may have changed (an entity appeared…). */
	subscribe?: ((listener: () => void) => () => void) | undefined;
}
/** Extra data another plugin stores in the same file. */
export interface DocumentExtension {
	/** The key of its section in the file. */
	id: string;
	save(document: DocumentMeta): MaybePromise<unknown>;
	load(document: DocumentMeta, value: unknown): MaybePromise<void>;
	dispose?: ((docId: string) => MaybePromise<void>) | undefined;
}
export interface DocumentsApi {
	/** Open documents, active one, views: reactive. */
	model: DocumentsReadable<DocumentsModel>;
	registerDocumentType(type: DocumentTypeDefinition): () => void;
	registerViewTypes(types: ViewTypeDefinition[], provider?: ViewTypeProvider): () => void;
	registerExtension(extension: DocumentExtension): () => void;
	/** Mark a document modified outside a user transaction. */
	markDirty(docId: string): void;
	/** The document of a view context (`params.docId`), else the active one. */
	docIdOf(context?: Record<string, unknown> | undefined): string | null;
}
/**
 * Context meters: a plugin that knows the document model reports its size
 * (objects, bytes) so Managed AI can record anonymous complexity metrics.
 * `ai` stays ignorant of the document model; it only sums what meters report.
 */
export interface AiContextSize {
	objects?: number;
	bytes?: number;
}
/** Reports the current size of the document context; may be async. */
export type AiContextMeter = () => AiContextSize | Promise<AiContextSize>;
/**
 * What a host plugin hands `ai` to let assistants read documentation: the
 * merged catalogue, or a function giving the current one (the catalogue of
 * `ctx.docs.catalogue()` changes when a plugin adds a source).
 */
export type AiDocsCatalog = DocsCatalogue | (() => Promise<DocsCatalogue>);
/** An assistant's opt-in: `true` reads `user` topics; or name the audiences it asks for. */
export type AiDocsOption = boolean | {
	audience?: Audience | Audience[];
};
/** A JSON value. */
export type TraceJson = null | boolean | number | string | TraceJson[] | {
	[key: string]: TraceJson;
};
/** The plugin that owns a state captures it, and restores it for a replay. */
export interface TraceStateProvider {
	id: string;
	version: number;
	/** The same content gives the same order and the same keys. */
	capture(): Promise<TraceJson>;
	/** Absent: the trace can be read, not replayed. Overwrites data. */
	restore?(state: TraceJson): Promise<void>;
}
/** Workspace coordinates a call ran with: an action may depend on them. */
export interface AiTraceContext {
	docId?: string;
	viewId?: string;
	selection?: unknown;
}
/** One step of an `actions_batch` call, with its canonical action id. */
export interface AiTraceStep {
	action: string;
	params?: Record<string, unknown>;
	as?: string;
}
export interface AiTraceBase {
	assistantId: string;
	sessionId: string;
}
export interface AiQuestionEvent extends AiTraceBase {
	type: "question";
	text: string;
	images?: string[];
	/** Sent by a conversation script. */
	script: boolean;
	/** The user asked for the strong model from the start. */
	strong: boolean;
	/** Why the assistant refused it; the model never saw it. */
	refused?: string;
}
export interface AiModelCallEvent extends AiTraceBase {
	type: "model-call";
	tier: AiModelTier;
	models: {
		fast: string;
		strong?: string;
	};
	/** The messages sent, the composed system prompt first. */
	messages: AiMessage[];
	tools: AiToolSpec[];
	skills: string[];
	instructions: string;
	answer: string;
	calls: AiToolCall[];
	durationMs: number;
	/** As reported by the AI service, when it reports. */
	usage?: AiUsage;
	outcome: "ok" | "error" | "aborted";
	error?: string;
}
export interface AiToolCallEvent extends AiTraceBase {
	type: "tool-call";
	callId: string;
	tool: string;
	kind: "read" | "action";
	/** Set when the tool runs one registry action. */
	actionId?: string;
	/** The arguments as the model wrote them. */
	rawArguments: string;
	/** Parsed; absent when the text is not a JSON object. */
	arguments?: Record<string, unknown>;
	/** Steps of an `actions_batch` call. */
	steps?: AiTraceStep[];
	/** Calls approved together and run as ONE batch share it. */
	batch?: string;
	/** Absent for a call that did not run. */
	context?: AiTraceContext;
	/** `auto`: a read, run without approval. */
	decision: "auto" | "approved" | "rejected" | "stopped" | "not-run";
	outcome: "done" | "failed" | "interrupted" | "not-run";
	result?: unknown;
	error?: string;
	/** Index of the step of a batch that failed; the earlier ones were rolled back. */
	failedStep?: number;
	durationMs?: number;
}
export interface AiIncidentEvent extends AiTraceBase {
	type: "incident";
	incident: "escalation" | "retry" | "stop" | "turn-limit";
	detail?: string;
}
export type AiTraceEvent = AiQuestionEvent | AiModelCallEvent | AiToolCallEvent | AiIncidentEvent;
export type AiObserver = (event: AiTraceEvent) => void;
/** Portable conversation scripts: recorded answers are never replayed. */
export interface ScriptTurn {
	question: string;
	answer: string;
}
export interface ConversationScript {
	title: string;
	instructions: string;
	turns: ScriptTurn[];
}
export interface ParsedScript {
	title: string;
	instructions: string;
	questions: string[];
}
declare function formatScript(script: ConversationScript): string;
declare function parseScript(markdown: string): ParsedScript;
/**
 * AI assistant — the framework's LLM entry point.
 *
 * It owns the connection settings, the conversation engine, the sessions and a
 * tool registry (MCP-style) other plugins fill in. It contributes NO panel of
 * its own: a plugin that wants an assistant calls `createAssistant()` and the
 * shell renders the reusable conversation component in that plugin's panel.
 * Read tools run right away; action tools wait for the user's approval, unless
 * the user turned auto mode on for the assistant.
 *
 * Flow, as everywhere else: UI -> event -> handler -> store -> UI refresh.
 */
/** A tool the model may call, declared by any plugin. */
export interface AiTool {
	name: string;
	description: string;
	/** JSON schema of the arguments. */
	parameters: Record<string, unknown>;
	/** `read` runs immediately; `action` needs the user's approval. */
	kind: "read" | "action";
	/** Optional human-friendly formatting of the arguments for the approval card. */
	formatSummary?: (args: Record<string, unknown>) => string;
	execute: (args: Record<string, unknown>, context?: AiToolExecutionContext) => unknown | Promise<unknown>;
}
/** Cancellation and live progress available to an approved tool. */
export interface AiToolExecutionContext {
	readonly signal?: AbortSignal;
	readonly onProgress?: (progress: ActionBatchProgress) => void;
}
/** What a plugin asks for when it creates its own assistant. */
export interface AssistantOptions {
	/** Unique within the calling plugin, e.g. "help". */
	assistantId: string;
	/** i18n key of the panel title (the calling plugin's own catalog). */
	title: string;
	/** Name of a shared icon, e.g. "sparkles". */
	icon?: string;
	/** Defaults to the left sidebar. */
	surface?: Surface;
	order?: number;
	/** Instructions for this assistant; falls back to the AI settings. */
	systemPrompt?: string;
	/** Only these tools are offered to the model; omit for all of them. */
	toolNames?: string[];
	/** Opt-in panel controls, disabled by default. */
	instructions?: boolean;
	scripts?: boolean;
	/** Keep conversations across app runs (default true); false = session-only. */
	persist?: boolean;
	/**
	 * Offer `ctx.actions` as tools: true = every action, or a list of action
	 * ids. Off by default. `read` actions run right away, others need approval.
	 */
	useActions?: boolean | string[];
	/** Owner-provided Markdown skills; no additional tools or permissions. */
	skills?: AiSkill[];
	/**
	 * Offer host skills (see `registerSkillCatalog`): true = every host skill,
	 * or a list of qualified ids. Off by default. A host skill is offered only
	 * when every action it `uses` is offered through `useActions`.
	 */
	useSkills?: boolean | string[];
	/**
	 * Offer the documentation read tool `read_docs` over the catalogue a host
	 * registered (see `registerDocsCatalog`): true = topics for `user`, or
	 * `{ audience }` to ask for others. Off by default. A read tool: it runs
	 * right away, widens no tool and bypasses no approval.
	 */
	useDocs?: AiDocsOption;
	/**
	 * Precondition of the assistant, read before every message. While it returns
	 * `{ ok: false, reason }` the panel disables the input and the Send button
	 * and shows `reason` (plain text: translate it in the function) in place of
	 * the empty-panel hint; `ai.ask` and script playback are refused with the
	 * same reason and nothing reaches the model. Omit it to always accept.
	 */
	available?: () => AssistantAvailability;
	/**
	 * Signals that `available` may now answer differently. Called once when the
	 * assistant is created, it returns its unsubscribe function. Without it the
	 * panel re-evaluates `available` only when it renders.
	 */
	subscribeAvailability?: (listener: () => void) => () => void;
}
export type AssistantAvailability = {
	ok: true;
} | {
	ok: false;
	reason: string;
};
export interface Assistant {
	/** Reusable conversation component, already bound to this assistant. */
	Conversation: ComponentType;
	/** Contribution id of the panel, e.g. "ai-help:help". */
	panelId: string;
	dispose(): void;
}
/** The name of the instance of `schema` whose key is `id`, or `undefined`: how a card shows an object instead of its uuid. */
export type AiLabeler = (schema: string, id: string) => string | undefined | Promise<string | undefined>;
export interface AiApi {
	/**
	 * Register how the objects a parameter refers to (`ref` in its schema) are
	 * named in the approval cards. Removed by the returned function.
	 */
	registerLabeler(pluginId: string, labeler: AiLabeler): () => void;
	/** Register tools from code. */
	registerTools(pluginId: string, tools: AiTool[]): () => void;
	/**
	 * Register the `tools` declared in a plugin manifest, binding each `handler`
	 * name to a function — the declarative half lives in `ui.json`.
	 */
	registerManifestTools(pluginId: string, manifest: unknown, handlers: Record<string, AiTool["execute"]>): () => void;
	/** Everything currently registered, for inspection. */
	listTools(): Array<Omit<AiTool, "execute">>;
	/**
	 * Register a host skill catalogue (e.g. the skills of installed modules) and
	 * its loader. Assistants opt in with `useSkills`. Ids are module-qualified
	 * (`namespace/name`) and unique across catalogues; registering again replaces
	 * the plugin's catalogue. Removed by the returned function or when the
	 * plugin is deactivated.
	 */
	registerSkillCatalog(pluginId: string, catalog: AiSkillCatalog): () => void;
	/**
	 * Report the size of the document context (`{ objects?, bytes? }`, sync or
	 * async) so Managed AI can record anonymous complexity metrics. Meters are
	 * summed; a failing meter or a non-finite number is ignored; registering
	 * again replaces the plugin's meter. Removed by the returned function or
	 * when the plugin is deactivated.
	 */
	registerContextMeter(pluginId: string, meter: AiContextMeter): () => void;
	/**
	 * Hand `ai` a documentation catalogue (`@scfloworg/docs`), or a function
	 * giving the current one. Assistants opt in with `useDocs` and read it with
	 * the `read_docs` tool, filtered by the audience they ask for. One host at a
	 * time; removed by the returned function or when the plugin is deactivated.
	 * Documentation is not a skill: nothing is loaded into the prompt.
	 */
	registerDocsCatalog(pluginId: string, catalogue: AiDocsCatalog): () => void;
	/**
	 * Observe what every assistant receives, sends to the model and executes.
	 * Events hold no API key, session token or request header. Returns the
	 * unsubscribe function.
	 */
	observe(observer: AiObserver): () => void;
	/**
	 * Register how to capture (and restore) a state the plugin owns, for AI
	 * traces. Ids are unique; registering again replaces the plugin's provider of
	 * that id. Removed by the returned function or when the plugin is deactivated.
	 */
	registerStateProvider(pluginId: string, provider: TraceStateProvider): () => void;
	listStateProviders(): TraceStateProvider[];
	/**
	 * Run a registered tool by its name, outside a conversation and without
	 * approval: how a trace replay reads a checkpoint.
	 */
	runTool(name: string, args: Record<string, unknown>): Promise<unknown>;
	/**
	 * Create an assistant owned by the calling plugin: its panel, its toolbar
	 * commands and its conversations. Pass the caller's own `ctx` so the panel
	 * disappears when that plugin is disabled.
	 */
	createAssistant(ctx: PluginContext, options: AssistantOptions): Assistant;
	/**
	 * Create every assistant declared under `assistants` in a plugin's `ui.json`,
	 * including its `actions` (panel buttons that send a prompt). Other commands
	 * go in the panel toolbar with a normal placement: `"toolbar": "panel:<id>"`.
	 */
	registerManifestAssistants(ctx: PluginContext, manifest: unknown): Assistant[];
	/** Open an assistant (`"<pluginId>:<id>"`) and send it a message. */
	ask(assistantId: string, text: string): void;
	getInstructions(panelId: string): string;
	setInstructions(panelId: string, text: string): void;
	formatScript: typeof formatScript;
	parseScript: typeof parseScript;
	/** Export the active conversation, omitting tool records. */
	exportScript(panelId: string): string;
	/** Load questions into a new session without executing them; use script next/all events to run. */
	replayScript(panelId: string, markdown: string): void;
}
/**
 * Curated colour swatches offered by the built-in colour editor. Colours stay
 * plain `#rrggbb` strings everywhere; this module only proposes a consistent,
 * diagram-friendly set (status tones, then category tones).
 */
export interface ColorSwatch {
	readonly value: string;
	/** i18n key of the swatch name. */
	readonly name: string;
}
/**
 * A titled group of swatches. Plugins may declare their own groups through the
 * color field config (`ColorFieldConfig.groups`) to rename or replace the
 * built-in "status" / "category" sets; `title` is an i18n key.
 */
export interface ColorSwatchGroup {
	readonly id: string;
	readonly title: string;
	readonly swatches: readonly ColorSwatch[];
}
/** Config of a `color` form field: overrides the swatch groups of the picker. */
export interface ColorFieldConfig {
	readonly groups?: readonly ColorSwatchGroup[] | undefined;
}
/** Documentation: plugins add a source; the help panel reads the merged catalogue. */
export interface DocsApi {
	/** Add the topics this plugin owns. Removed when the plugin is disabled. */
	registerSource(source: DocsSource): () => void;
	/** Merged catalogue of every registered source (built-in and plugins); a later call sees later sources. */
	catalogue(): Promise<DocsCatalogue>;
}
/**
 * Typed registry of plugin APIs: `ctx.useApi(id)` returns `PluginApis[id]`.
 * A plugin publishing an API adds itself by module augmentation:
 *
 *   declare module "@app/kernel/plugin-api" {
 *     interface PluginApis { "my-plugin": MyApi }
 *   }
 */
export interface PluginApis {
	documents: DocumentsApi;
	ai: AiApi;
}
/** Components the shell supplies to the kernel (they live in the chrome). */
export interface ShellUi {
	/** Renders the placements of a toolbar id anywhere in plugin UI. */
	Toolbar: ComponentType<{
		id: string;
		context?: PlacementContext;
		className?: string;
	}>;
	/** Right-click on the children opens the given menu with this context. */
	ContextMenu: ComponentType<{
		menuId: string;
		context?: PlacementContext;
		children: ReactNode;
	}>;
}
/** Ready-made components a plugin can use inside its own UI. */
export interface PluginUi extends ShellUi {
	/** Table built from typed columns; the plugin passes the rows. */
	Table: ComponentType<TableProps>;
	/** Tree built from a declaration (items, selection, menu, folding). */
	Tree: ComponentType<TreeProps>;
	/** Backward-compatible alias: a list is a one-level tree. */
	List: ComponentType<ListProps>;
	/** Graph with positioned nodes, directed edges and coloured editable swimlanes. */
	Graph: ComponentType<GraphProps>;
	/** Properties of the selected record, one widget per property. */
	Form: ComponentType<FormProps>;
}
/**
 * Declarative interface loaded from a JSON file next to the plugin: commands,
 * menus, toolbars, placements, panels, settings fields and translations.
 */
export interface UiManifestApi {
	/** Load and apply a manifest sitting next to the plugin, e.g. "ui.json". */
	load(path: string): Promise<void>;
	/** Apply a manifest already in memory. */
	apply(manifest: unknown): void;
	/**
	 * Register what a manifest cannot express: the slice its selectors read,
	 * plus named icons, states, values, tree/list sources, payloads and components.
	 */
	define(bindings: ManifestBindings): void;
	/** Typed handle on the settings section declared by the manifest. */
	settings<T extends SettingValues = SettingValues>(): SettingsHandle<T>;
	/**
	 * Every manifest currently applied, keyed by plugin id, with the binding
	 * names each plugin registered in code. Read-only material for tools that
	 * inspect or edit an interface (the UI studio).
	 */
	manifests: Readable<Record<string, unknown>>;
	/**
	 * Preview an edited manifest for another plugin: it replaces that plugin's
	 * own file and the plugin restarts. `null` drops the preview.
	 */
	preview(pluginId: string, manifest: unknown | null): Promise<void>;
	/**
	 * Contribute a form to the shell's properties panel for one selection kind
	 * (also declarable in ui.json as `propertyForms`). Returns its remover.
	 */
	registerPropertyForm(form: Omit<PropertyFormDefinition, "pluginId">): () => void;
}
/**
 * Where a plugin's resources live. Derived from its source:
 * - `url`: sibling files of the module URL (also used for built-ins, served
 *   from `/plugins/<id>/`).
 * - `file`: a real folder on disk (desktop).
 * - `none`: a web file install — the browser cannot see the folder, so each
 *   load asks the user to pick the file.
 */
export type PluginResourceBase = {
	type: "url";
	baseUrl: string;
} | {
	type: "file";
	dir: string;
} | {
	type: "none";
}
/** In-memory files — used by headless tests to hand a plugin its ui.json. */
 | {
	type: "memory";
	files: Record<string, string>;
};
/**
 * Loads files located next to the plugin (JSON, text, binary). Paths are
 * relative to the plugin's own folder — absolute paths/URLs and `..` escapes
 * are rejected.
 */
export interface PluginResources {
	loadJson(path: string): Promise<unknown>;
	loadText(path: string): Promise<string>;
	loadBinary(path: string): Promise<ArrayBuffer>;
	/** A URL usable in <img>, <audio>… (object URL for non-URL sources). */
	loadUrl(path: string): Promise<string>;
}
export interface HandlerContext<P = unknown> {
	event: AppEvent<P>;
	payload: P;
	/** Emit a follow-up event. It joins the current transaction. */
	emit: (name: string, payload?: unknown) => void;
	/** Platform services, including any plugin overrides. */
	services: Services;
	bus: EventBus;
	/** The transaction this handler runs in, when there is one. */
	tx: {
		id?: string | undefined;
		origin?: EventOrigin | undefined;
		/** Abort the transaction: every store write is dropped. */
		fail: (error: unknown) => void;
	};
}
export type EventHandler<P = unknown> = (context: HandlerContext<P>) => void | Promise<void>;
/**
 * The toolkit handed to a plugin's `setup()`. Everything a plugin can do goes
 * through this object; it is scoped to the plugin, so a plugin can only read
 * and write its own store slice.
 */
export interface PluginContext {
	pluginId: string;
	/** Translations scoped to this plugin (keys are prefixed with its id). */
	i18n: ScopedI18n;
	/** Other plugins this plugin declares it needs. */
	dependsOn?: string[];
	/**
	 * Console logger tagged with the plugin id. What gets printed follows the
	 * log level of the general settings (off / error / warn / info / debug /
	 * trace), so debugging traces can be left in place.
	 */
	log: Logger;
	/** Listen to an event without changing state (logging, side effects). */
	on<P = unknown>(name: string, listener: (event: AppEvent<P>) => void): void;
	/**
	 * Emit an event. Never mutate state directly from the UI — emit instead.
	 * Pass `{ origin: "ui" }` for a user action so it opens a transaction.
	 * Add `followUp: true` when that transaction completes the change of the one
	 * before it (an automatic layout): one undo then reverts both.
	 */
	emit(name: string, payload?: unknown, options?: {
		origin?: EventOrigin;
		followUp?: boolean;
	}): void;
	/**
	 * React to transactions: snapshot your model on begin, keep it on commit,
	 * restore it on rollback. Removed when the plugin is disabled.
	 */
	onTransaction(hooks: TransactionHooks): () => void;
	/** The one place state is allowed to change: a handler for an event name. */
	registerHandler<P = unknown>(name: string, handler: EventHandler<P>): void;
	/**
	 * A named action, shown in the command palette, optional shortcut. `icon`
	 * and `state` are the defaults for every placement of the command.
	 */
	registerCommand(command: Omit<Command, "pluginId">): void;
	/**
	 * Declare a menu: top-level in the menubar (no `parent`), a submenu
	 * (`parent` set) or a context menu (opened through `ui.ContextMenu`).
	 * Menu ids are global; prefix yours with the plugin id.
	 */
	registerMenu(menu: {
		id: string;
		/** i18n key. */
		title: string;
		order?: number;
		/** Parent menu id: makes this a submenu of a menubar menu. */
		parent?: string;
		/** Context menu / toolbar dropdown only: never listed in the menubar. */
		standalone?: boolean;
		group?: string;
	}): () => void;
	/**
	 * Place a command in a menu (`menu`) or a toolbar (`toolbar`). The optional
	 * `state` source drives enabled / checked / icon for this placement only.
	 * Returns a function that removes the placement.
	 */
	place(placement: PlacementInput): () => void;
	/**
	 * Toolbar and context-menu hosts for use inside plugin components, plus the
	 * declarative manifest loader (`ctx.ui.load("ui.json")`).
	 */
	ui: PluginUi & UiManifestApi;
	/** React namespace for plugins that build UI without a bundler. */
	react: typeof import("react");
	/** Shortcut for React.createElement. */
	h: typeof import("react").createElement;
	/** React hooks exposed to plugins without a bundler. */
	hooks: {
		/** Subscribe a component to a slice handle. */
		useSliceValue<T extends object>(handle: SliceHandle<T>): T;
		/** Translate function that re-renders when the locale changes. */
		useT(): (key: string, params?: Record<string, string | number>) => string;
	};
	/** State-source helpers for command/toolbar state and values. */
	states: {
		fromSlice: typeof fromSlice;
		fromObservable: typeof fromObservable;
		combineStates: typeof combineStates;
		valueFrom: typeof valueFrom;
	};
	/** Shared icon components a plugin can use for commands and panels. */
	icons: Record<string, ComponentType<{
		className?: string;
	}>>;
	/**
	 * Open graph views: read what a graph shows (`snapshot`) and send absolute
	 * node positions back to its owner (`applyPositions`). `provide` /
	 * `providers` let plugins exchange capabilities per graph view type
	 * without depending on each other.
	 */
	graphs: GraphViewsApi;
	/**
	 * Selections, one per work-area tab. Publish what the user selected in a
	 * view (`set(payload, { kind, ids, context })`, the event payload of a
	 * view gesture carries its tab); the properties panel shows the active
	 * tab's selection with the forms registered for its kind.
	 */
	selection: SelectionApi;
	/**
	 * Semantic, parameterised actions: register business operations with a
	 * JSON Schema, run them (validated, one transaction = one undo step) from
	 * code, macros, the AI or `"action:<id>"` event names in ui.json.
	 */
	readonly actions: ActionRegistry;
	/** Documentation sources and the merged catalogue (help panel, F1). */
	readonly docs: DocsApi;
	/**
	 * Render into a surface of the chrome. Returns a function that removes the
	 * contribution again, so a plugin can show or hide a panel at runtime.
	 */
	contribute(options: {
		id: string;
		surface: Surface;
		/** Your own component. Omit it and pass `panel` for a declarative panel. */
		component?: ComponentType;
		/** Declarative panel built from shell components (toolbar + tree/list). */
		panel?: PanelDefinition;
		title?: string;
		icon?: ComponentType<{
			className?: string;
		}>;
		order?: number;
		/** Help key: F1 in this panel opens the topic whose `context` lists it. */
		help?: string;
	}): () => void;
	/** Register a document view that work-area tabs can open. */
	registerView(options: {
		id: string;
		/** Engine rendering it, when the view is declarative. */
		type?: string | undefined;
		component: ViewDefinition["component"];
		/** Document type this view belongs to; the documents plugin offers it. */
		document?: string | undefined;
		/** Namespaced i18n key for the "New view" menu. */
		title?: string | undefined;
		/** Created automatically for a new document of its type. */
		default?: boolean | undefined;
		/** Several instances per document; defaults to false for tables, true otherwise. */
		multiple?: boolean | undefined;
		/** Help key: F1 in this view opens the topic whose `context` lists it. */
		help?: string | undefined;
	}): void;
	/** Replace a platform service, e.g. a different file load/save. */
	provideService(overrides: ServiceOverrides): void;
	/** Declare the shape of the data this plugin keeps in its slice. */
	defineModel(model: Omit<ModelDefinition, "pluginId">): void;
	/**
	 * Declare a value type: how a value of this kind is displayed (short /
	 * detailed) and edited. The id is prefixed with the plugin id.
	 */
	registerValueType<V, C>(type: Omit<ValueTypeDefinition<V, C>, "pluginId">): () => void;
	/** This plugin's own persisted state + model data. */
	/** `serialize` filters what is saved, e.g. to keep some entries session-only. */
	slice<T extends object>(initial: T, options?: {
		persist?: boolean;
		serialize?: (state: T) => object;
	}): SliceHandle<T>;
	/**
	 * Declare this plugin's settings. The shell builds the form in the settings
	 * dialog from the definitions; pass `component` to render your own panel above the fields.
	 * Values are stored outside the plugin slice, so they survive a disable.
	 */
	defineSettings<T extends SettingValues = SettingValues>(options: {
		id?: string;
		/** i18n key for the section title; defaults to the plugin name. */
		title?: string;
		order?: number;
		settings: SettingDefinition[];
		component?: ComponentType;
	}): SettingsHandle<T>;
	/** Read-only access to platform services (files, preferences, notifications). */
	getServices(): Services;
	/**
	 * Read-only view of what is currently installed: commands, panels, menus,
	 * placements and settings sections. Used by tools that describe the app
	 * (the AI help plugin), never to mutate anything.
	 */
	installed: {
		commands: Readable<Command[]>;
		contributions: Readable<Contribution[]>;
		menus: Readable<MenuDefinition[]>;
		placements: Readable<CommandPlacement[]>;
		settingsSections: Readable<SettingsSection[]>;
		views: Readable<ViewDefinition[]>;
	};
	/** Load files located next to the plugin (JSON, text, binary). */
	resources: PluginResources;
	/**
	 * Presentation memory owned by the shell: which work-area tabs were open for
	 * one of your entities and how their tables were arranged. Capture it when
	 * you write your file, hand it back when you read it — the object is opaque
	 * JSON, you never have to understand its contents.
	 */
	views: ViewStateApi;
	/**
	 * Expose a public API for plugins that declare this one in `dependsOn`.
	 * Must be called during setup.
	 */
	provideApi<T>(api: T): void;
	/**
	 * Access the public API of a plugin this plugin depends on.
	 * Returns undefined if the dependency is missing, disabled or exposes nothing.
	 * Ids listed in `PluginApis` are typed automatically (`useApi("documents")`).
	 */
	useApi<K extends keyof PluginApis>(id: K): PluginApis[K] | undefined;
	useApi<T>(id: string): T | undefined;
	/**
	 * Expose a bundled package (data + logic) as THE shared instance. Dependent
	 * plugins mark the package as `shared` in their plugin.json; the builder
	 * then rewrites their imports of the package to a lazy bridge that reads
	 * the instance registered here. Call during setup.
	 */
	providePackage(name: string, implementation: object): void;
}
export interface PluginDefinition {
	id: string;
	name: string;
	version?: string | undefined;
	description?: string | undefined;
	/** Plugin ids this plugin requires to be active before it starts. */
	dependsOn?: string[];
	/** Help key of the plugin itself (its entry in the plugin manager, its settings). */
	help?: string | undefined;
	/** Translations for this plugin, registered while it is active. */
	messages?: Catalog | undefined;
	setup: (context: PluginContext) => void | Promise<void>;
	dispose?: () => void | Promise<void>;
}
export type PluginSource = {
	type: "builtin";
} | {
	type: "url";
	url: string;
} | {
	type: "file";
	name: string;
	code: string;
	path?: string | undefined;
};
export interface PluginRecord {
	id: string;
	name: string;
	version?: string | undefined;
	description?: string | undefined;
	dependsOn?: string[] | undefined;
	help?: string | undefined;
	source: PluginSource;
	enabled: boolean;
	status: "active" | "disabled" | "error";
	error?: string | undefined;
}

export {};
