/** Adapts model action parameter schemas to the framework action registry. */
export type JsonObjectSchema = {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required?: readonly string[];
  additionalProperties?: boolean;
};
const FRAMEWORK_TYPES = new Set(["string", "number", "boolean", "array", "object"]);

/**
 * The framework validates one JSON type per parameter. Union parameters
 * (`anyOf`, e.g. "string or language map") would always be refused, so they
 * leave the declared properties (extra parameters are then allowed), stay
 * required when they were, and are described in a note for the AI. The model
 * action validates them itself.
 */
export function toFrameworkParameters(schema: JsonObjectSchema): { schema: JsonObjectSchema; note: string } {
  const properties: JsonObjectSchema["properties"] = {};
  const notes: string[] = [];
  for (const [name, prop] of Object.entries(schema.properties ?? {})) {
    if (typeof prop.type === "string" && FRAMEWORK_TYPES.has(prop.type)) properties[name] = prop;
    else notes.push(`- ${name}: ${String(prop.description ?? "")} (${unionLabel(prop)})`);
  }
  if (notes.length === 0) return { schema, note: "" };
  const { additionalProperties: _drop, ...rest } = schema;
  return { schema: { ...rest, properties }, note: `Other parameters:\n${notes.join("\n")}` };
}
function unionLabel(prop: Record<string, unknown>): string {
  const variants = Array.isArray(prop.anyOf) ? (prop.anyOf as Record<string, unknown>[]) : [];
  return variants.map((v) => (v.type === "object" ? "map of language to string, e.g. {en, fr}" : String(v.type))).join(" or ") || "any";
}

