/**
 * The canonical form of JSON, in which the run log holds parameters and
 * results and a replay compares steps: the keys of every object sorted, no
 * white space. As in `JSON.stringify`, a property whose value is `undefined`
 * or a function is left out, and such a value in an array becomes `null`.
 * `undefined` itself gives `null`.
 */
export declare function canonicalJson(value: unknown): string;
/** A deep copy of JSON data, through its JSON text. */
export declare function copyJson<T>(value: T): T;
//# sourceMappingURL=json.d.ts.map