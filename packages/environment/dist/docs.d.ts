/**
 * The documentation of an environment: the topics of its installed modules as a
 * source of `@scfloworg/docs` (see `docs/environment.md`, Documentation, and
 * Topic in `packages/core/docs/spec/meta-model.md`).
 */
import { type DocsSource } from "@scfloworg/docs";
import type { ModuleCatalogue } from "./catalogue.js";
/** The id of the source `env.docs`. */
export declare const MODULE_DOCS_SOURCE = "modules";
/**
 * The documentation source of the installed modules: one topic per entry of
 * `docs` of a manifest, in the order of the modules, then of their manifests.
 * It reads the catalogue at each call, so a module installed later gives its
 * topics once the catalogue of `@scfloworg/docs` refreshes. A module that comes
 * only embedded in a dataset is not installed and gives none, as for skills.
 */
export declare function createModuleDocsSource(modules: ModuleCatalogue): DocsSource;
//# sourceMappingURL=docs.d.ts.map