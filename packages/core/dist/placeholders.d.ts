import type { TransientValue } from "./types.js";
/**
 * Resolves every ${...} in `value` (recursively through arrays/objects).
 * A string that is *entirely* one placeholder returns the resolved value
 * unconverted (so `${now()}` on a date_time property yields a string, and a
 * hypothetical placeholder resolving to a number or object round-trips as
 * such); a string with a placeholder embedded in more text interpolates it
 * as a string.
 */
export declare function substitutePlaceholders(value: TransientValue, context: Record<string, TransientValue>): TransientValue;
