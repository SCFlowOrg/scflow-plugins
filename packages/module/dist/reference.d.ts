/**
 * The reference topics of a module, generated from its declarations (Reference
 * in `docs/module-packages.md`, ADR-0014): the concepts from the descriptions
 * of its schemas and the action catalogue from its action declarations. It
 * reads no file, so a build script, a test and a browser use the same text.
 */
import type { ModuleManifest, ModuleTopic } from "@scfloworg/core";
/** A generated topic: its entry for `docs` in the manifest, and its Markdown body. */
export interface GeneratedTopic {
    topic: ModuleTopic;
    body: string;
}
/** The reference topics of `manifest`: the concepts (audience `user`), then the actions (audience `model-dev`). */
export declare function generateReference(manifest: ModuleManifest): GeneratedTopic[];
//# sourceMappingURL=reference.d.ts.map