/**
 * Turns the value of a text parameter into a localized map.
 *
 * A plain string `s` becomes `{ en: s }`, because an action receives no active
 * language. A map of language to string is returned as a copy.
 *
 * @param value The value of the parameter, a string or a map of language to string.
 * @param param The name of the parameter, quoted in the error message.
 * @returns The localized map, never empty.
 * @throws When the value is missing, empty, or neither a string nor a map of strings.
 */
export declare function toLocalized(value: unknown, param: string): Record<string, string>;
