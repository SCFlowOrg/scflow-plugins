/** The rule a breach of the bundle check breaks. */
export type BundleRule = "import" | "dynamic_import" | "import_meta" | "export" | "no_default_export" | "forbidden_global" | "global" | "random";
/** One breach of the bundle check. */
export interface BundleFinding {
    readonly rule: BundleRule;
    readonly message: string;
    /** The line of the breach, from 1, when it has one. */
    readonly line?: number;
}
/**
 * The globals a bundle may use: the parts of ECMAScript that read nothing of the
 * host. `Math` is allowed without `random`, which the check refuses on its own.
 */
export declare const ALLOWED_GLOBALS: ReadonlySet<string>;
/**
 * Checks the code of a bundle and returns its breaches, empty for a bundle that
 * passes. A bundle is one ES module whose only export is the default one, with
 * no import, no dynamic import, no `import.meta`, no `eval` or `Function`, no
 * `Math.random`, and no free name other than an allowed global. Code that does
 * not parse throws the error of the parser.
 */
export declare function checkBundle(code: string): BundleFinding[];
/** The breaches as one message, one per line. */
export declare function formatFindings(findings: readonly BundleFinding[]): string;
//# sourceMappingURL=check.d.ts.map