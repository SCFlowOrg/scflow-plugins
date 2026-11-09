import type { TransientValue } from "./types.js";
/** `true` for the content of a placeholder that reads the clock, such as `now()` or `year(now())`. */
export declare function readsClock(content: string): boolean;
/**
 * Resolves every ${...} in `value` (recursively through arrays/objects).
 * A string that is *entirely* one placeholder returns the resolved value
 * unconverted (so `${now()}` on a date_time property yields a string, and a
 * hypothetical placeholder resolving to a number or object round-trips as
 * such); a string with a placeholder embedded in more text interpolates it
 * as a string. A placeholder whose content `keep` accepts stays as it is.
 */
export declare function substitutePlaceholders(value: TransientValue, context: Record<string, TransientValue>, keep?: (content: string) => boolean): TransientValue;
//# sourceMappingURL=placeholders.d.ts.map