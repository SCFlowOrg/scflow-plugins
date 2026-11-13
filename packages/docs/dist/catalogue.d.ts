import { type Audience, type Topic } from "./topic.js";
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
export interface CatalogueOptions {
    /** The fallback locale, `en` by default. */
    readonly defaultLocale?: string;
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
 * Merges the topics of `sources`. A topic id with the same locale from two
 * sources is a duplicate: the first source keeps it, and `check` reports it.
 * Lists every source once here; call `refresh` to list them again.
 */
export declare function createCatalogue(sources: readonly DocsSource[], options?: CatalogueOptions): Promise<DocsCatalogue>;
//# sourceMappingURL=catalogue.d.ts.map