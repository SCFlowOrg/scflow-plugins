/**
 * The text of a CSV file's bytes: UTF-8 (with or without a BOM), else Windows-1252,
 * which is what Excel writes in a Western locale ("CSV" and not "CSV UTF-8").
 */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
