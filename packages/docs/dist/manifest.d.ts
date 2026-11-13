import { type Topic } from "./topic.js";
/** The file name of a manifest. */
export declare const DOCS_MANIFEST_FILE = "docs-manifest.json";
/** The manifest of a source or a catalogue: the metadata of its topics, never their bodies. */
export interface DocsManifest {
    readonly version: 1;
    /** The id of the source that wrote it, when one did. */
    readonly source?: string;
    readonly topics: readonly Topic[];
}
/** Builds a manifest, its topics ordered by id then locale. */
export declare function buildManifest(topics: readonly Topic[], source?: string): DocsManifest;
/** The text of a manifest, JSON indented by two spaces with a final newline: stable, so a build diff shows only real changes. */
export declare function serializeManifest(manifest: DocsManifest): string;
/** Reads the text of a manifest and validates every topic. Fails with `invalid_topic`. */
export declare function parseManifest(text: string): DocsManifest;
//# sourceMappingURL=manifest.d.ts.map