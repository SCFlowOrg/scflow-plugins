/**
 * The text shown to the person when the model refuses a change. The error of
 * the engine names instances by their id; nobody should read an id, so the
 * refusals people can cause by typing get a sentence of their own.
 */

interface ErrorLike {
  code?: unknown;
  message?: unknown;
  details?: unknown;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** "The name "Lyon" is already used by another actor in the same place…": `schema` is the short or the qualified name. */
export function nameTakenMessage(name: string | undefined, schema: string): string {
  const kind = schema.slice(schema.lastIndexOf(".") + 1).replaceAll("_", " ") || "item";
  const which = name ? `The name "${name}"` : "This name";
  return `${which} is already used by another ${kind} in the same place. Names are unique among siblings: choose another name.`;
}

/** A refusal in words: a name already taken among siblings says so; any other text loses its ids. */
export function refusalMessage(error: unknown): string {
  const e = (error && typeof error === "object" ? error : {}) as ErrorLike;
  const message = error instanceof Error ? error.message : typeof e.message === "string" ? e.message : String(error);
  const details = (e.details && typeof e.details === "object" ? e.details : {}) as { rule?: unknown; schema?: unknown };
  if (e.code === "rule_violation" && details.rule === "name_scope") {
    return nameTakenMessage(/the name "(.*?)" is also used/.exec(message)?.[1], typeof details.schema === "string" ? details.schema : "item");
  }
  return message.replace(UUID, "…");
}
