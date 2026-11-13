/** Every code a `DocsError` carries, each with the condition that raises it. */
export declare const DocsErrorCode: {
    /** A topic, its front matter or a manifest is not valid. */
    readonly invalid_topic: "invalid_topic";
    /** An id names no topic of the catalogue (or none the caller may see). */
    readonly not_found: "not_found";
    /** The input of the read tool is not valid. */
    readonly invalid_parameters: "invalid_parameters";
};
/** The name of one code of `DocsErrorCode`. */
export type DocsErrorCodeName = keyof typeof DocsErrorCode;
/** The error this package throws: `code` names the cause. */
export declare class DocsError extends Error {
    readonly code: DocsErrorCodeName;
    constructor(code: DocsErrorCodeName, message?: string);
}
/** Builds a `DocsError`; `message` defaults to the code. */
export declare function docsError(code: DocsErrorCodeName, message?: string): DocsError;
//# sourceMappingURL=errors.d.ts.map