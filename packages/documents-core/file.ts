/**
 * The file a document is saved to: one JSON envelope owned by the
 * `documents` plugin. `data` belongs to the plugin of the document type,
 * `extensions` to any other plugin adding its own data to the same file,
 * `views` and `viewState` to the shell's presentation memory.
 */
import type { DocumentView } from "./index";

export const DOCUMENT_FILE_FORMAT = "app-document";
export const DOCUMENT_FILE_VERSION = 1;

export interface DocumentFile {
  format: typeof DOCUMENT_FILE_FORMAT;
  version: number;
  type: string;
  title: string;
  data: unknown;
  views: DocumentView[];
  viewState?: Record<string, unknown> | undefined;
  extensions?: Record<string, unknown> | undefined;
}

export function serializeDocumentFile(file: Omit<DocumentFile, "format" | "version">): string {
  const out: DocumentFile = {
    format: DOCUMENT_FILE_FORMAT,
    version: DOCUMENT_FILE_VERSION,
    type: file.type,
    title: file.title,
    data: file.data ?? null,
    views: file.views,
    ...(file.viewState ? { viewState: file.viewState } : {}),
    ...(file.extensions && Object.keys(file.extensions).length
      ? { extensions: file.extensions }
      : {}),
  };
  return JSON.stringify(out, null, 2);
}

function sanitizeViews(value: unknown): DocumentView[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    const key = record["key"];
    const typeId = record["typeId"];
    if (typeof key !== "string" || typeof typeId !== "string" || seen.has(key)) return [];
    seen.add(key);
    const params = record["params"];
    return [
      {
        key,
        typeId,
        ...(params && typeof params === "object" && !Array.isArray(params)
          ? { params: params as Record<string, unknown> }
          : {}),
        ...(typeof record["title"] === "string" ? { title: record["title"] } : {}),
      },
    ];
  });
}

/** The envelope, or `null` when the text is not one (legacy or foreign file). */
export function parseDocumentFile(text: string): DocumentFile | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record["format"] !== DOCUMENT_FILE_FORMAT || typeof record["type"] !== "string") return null;
  const viewState = record["viewState"];
  const extensions = record["extensions"];
  return {
    format: DOCUMENT_FILE_FORMAT,
    version: typeof record["version"] === "number" ? record["version"] : DOCUMENT_FILE_VERSION,
    type: record["type"],
    title: typeof record["title"] === "string" ? record["title"] : "",
    data: record["data"],
    views: sanitizeViews(record["views"]),
    ...(viewState && typeof viewState === "object"
      ? { viewState: viewState as Record<string, unknown> }
      : {}),
    ...(extensions && typeof extensions === "object" && !Array.isArray(extensions)
      ? { extensions: extensions as Record<string, unknown> }
      : {}),
  };
}
