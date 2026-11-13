/** The kinds of topic, after the four kinds of documentation. */
export declare const TOPIC_KINDS: readonly ["tutorial", "how-to", "reference", "explanation"];
export type TopicKind = (typeof TOPIC_KINDS)[number];
/** The audiences of a topic: who reads it. The caller asks for the ones it wants. */
export declare const AUDIENCES: readonly ["user", "plugin-dev", "model-dev"];
export type Audience = (typeof AUDIENCES)[number];
/** The locale a topic is written in when it says nothing, and the fallback of every lookup. */
export declare const DEFAULT_LOCALE = "en";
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
/** Whether `id` is a topic id: `namespace/name`, the name possibly with more `/` segments. */
export declare function isTopicId(id: unknown): id is string;
/**
 * Checks a plain object as a topic and returns it normalized: `locale` defaults
 * to `DEFAULT_LOCALE`, `context` and `uses` to empty, `generated` to `false`.
 * Fails with `invalid_topic`, naming `where` when it is given.
 */
export declare function validateTopic(value: unknown, where?: string): Topic;
/**
 * The topic ids a Markdown body links to with `[[id]]` (or `[[id|label]]`):
 * once each, in order, ignoring code spans and fenced code.
 */
export declare function topicLinks(body: string): string[];
//# sourceMappingURL=topic.d.ts.map