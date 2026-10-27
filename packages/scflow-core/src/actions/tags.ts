import type { MclAccess, ModelActionDefinition } from "@scfloworg/core";
import { optionalStringList, refParam, tagsParam, type ParamProperty } from "./params.js";
import { namesOf, resolveRef, type Instance } from "./refs.js";

/** The schemas whose instances carry tags. */
export const TAGGABLE_SCHEMAS = ["actor", "flow", "item", "conversion"] as const;

/** A schema whose instances carry tags. */
export type TaggableSchema = (typeof TAGGABLE_SCHEMAS)[number];

/** Parameters of `scflow/add_tags`. */
export interface AddTagsParams {
  target: string;
  tags: string[];
  schema?: TaggableSchema;
}

/** Parameters of `scflow/remove_tags`. */
export interface RemoveTagsParams {
  target: string;
  tags: string[];
  schema?: TaggableSchema;
}

/** An entity and its tags, as the tag actions return it. */
export interface TaggedSummary {
  id: string;
  schema: TaggableSchema;
  tags: string[];
}

/** JSON Schema of the optional `schema` parameter. */
function schemaParam(): ParamProperty {
  return {
    type: "string",
    enum: [...TAGGABLE_SCHEMAS],
    description: "Kind of the target: actor, flow, item or conversion. Omit it to look the target up among the four.",
  } as unknown as ParamProperty;
}

/**
 * Reads the required list of tags.
 *
 * @returns The tags without duplicates.
 * @throws When the value is missing, is not a list of non-empty strings, or is empty.
 */
function requireTags(value: unknown): string[] {
  const tags = optionalStringList(value, "tags");
  if (tags === undefined) {
    throw new Error('parameter "tags": expected a list of non-empty strings');
  }
  if (tags.length === 0) {
    throw new Error('parameter "tags": give at least one tag');
  }
  return tags;
}

/** Reads the optional `schema` parameter. */
function optionalSchema(value: unknown): TaggableSchema | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || !(TAGGABLE_SCHEMAS as readonly string[]).includes(value)) {
    throw new Error(`parameter "schema": expected one of ${TAGGABLE_SCHEMAS.join(", ")}`);
  }
  return value as TaggableSchema;
}

/**
 * Finds the entity that `target` designates.
 *
 * With `schema`, only that kind is searched, as `resolveRef` does. Without it, the id is
 * tried in the four kinds, then the name in the kinds that have a `display_name`.
 */
async function resolveTarget(
  access: MclAccess,
  locator: string,
  target: unknown,
  schema: TaggableSchema | undefined,
): Promise<{ schema: TaggableSchema; instance: Instance }> {
  if (schema !== undefined) {
    return { schema, instance: await resolveRef(access, locator, schema, target, "target") };
  }
  if (typeof target !== "string" || target === "") {
    throw new Error('parameter "target": expected the id or the name of an actor, a flow, an item or a conversion');
  }

  const all: { schema: TaggableSchema; instance: Instance }[] = [];
  for (const kind of TAGGABLE_SCHEMAS) {
    const { after } = await access.runCommand(locator, { kind: "query", schema: kind });
    for (const instance of after as unknown as Instance[]) {
      all.push({ schema: kind, instance });
    }
  }

  const byId = all.find((entry) => entry.instance.id === target);
  if (byId) {
    return byId;
  }
  const byName = all.filter((entry) => namesOf(entry.instance).includes(target));
  if (byName.length === 1) {
    return byName[0];
  }
  if (byName.length === 0) {
    throw new Error(`parameter "target": no actor, flow, item or conversion "${target}" found`);
  }
  const candidates = byName.map((entry) => `${entry.schema} ${entry.instance.id}`).join(", ");
  throw new Error(`parameter "target": name "${target}" is ambiguous, it matches ${candidates}`);
}

/** The tags of an instance. */
function tagsOf(instance: Instance): string[] {
  return Array.isArray(instance.tags) ? (instance.tags as string[]) : [];
}

/** Writes the tags of an entity, unless they did not change, and summarizes it. */
async function writeTags(
  access: MclAccess,
  locator: string,
  entry: { schema: TaggableSchema; instance: Instance },
  tags: string[],
): Promise<TaggedSummary> {
  const current = tagsOf(entry.instance);
  if (tags.length !== current.length) {
    await access.runCommand(locator, {
      kind: "update",
      schema: entry.schema,
      filters: { id: entry.instance.id },
      input: { tags },
    });
  }
  return { id: entry.instance.id, schema: entry.schema, tags };
}

/** Appends tags to an entity; see `scflow/add_tags` in `docs/actions.md`. */
export const addTagsAction: ModelActionDefinition<AddTagsParams, TaggedSummary> = {
  id: "scflow/add_tags",
  title: "Add tags",
  description:
    "Appends tags to an actor, a flow, an item or a conversion without removing its existing tags, and returns { id, schema, tags }. " +
    "Tags that the entity already carries are skipped. The target is an id or a name (a flow, or a conversion without a name: an id only); " +
    "give schema when a name matches several kinds.",
  parameters: {
    type: "object",
    properties: {
      target: refParam("Id or name of the actor, the item or the conversion, or id of the flow."),
      tags: tagsParam("Tags to add, at least one."),
      schema: schemaParam(),
    },
    required: ["target", "tags"],
    additionalProperties: false,
  },
  async execute(access, locator, params) {
    const schema = optionalSchema(params.schema);
    const entry = await resolveTarget(access, locator, params.target, schema);
    const tags = requireTags(params.tags);

    const current = tagsOf(entry.instance);
    return writeTags(access, locator, entry, [...current, ...tags.filter((tag) => !current.includes(tag))]);
  },
};

/** Removes tags from an entity; see `scflow/remove_tags` in `docs/actions.md`. */
export const removeTagsAction: ModelActionDefinition<RemoveTagsParams, TaggedSummary> = {
  id: "scflow/remove_tags",
  title: "Remove tags",
  description:
    "Removes the given tags from an actor, a flow, an item or a conversion and returns { id, schema, tags }. " +
    "Tags that the entity does not carry are ignored. The target is an id or a name (a flow, or a conversion without a name: an id only); " +
    "give schema when a name matches several kinds.",
  parameters: {
    type: "object",
    properties: {
      target: refParam("Id or name of the actor, the item or the conversion, or id of the flow."),
      tags: tagsParam("Tags to remove, at least one."),
      schema: schemaParam(),
    },
    required: ["target", "tags"],
    additionalProperties: false,
  },
  async execute(access, locator, params) {
    const schema = optionalSchema(params.schema);
    const entry = await resolveTarget(access, locator, params.target, schema);
    const tags = requireTags(params.tags);

    return writeTags(access, locator, entry, tagsOf(entry.instance).filter((tag) => !tags.includes(tag)));
  },
};

/** The actions of the lot tags, in catalog order. */
export const TAG_ACTIONS = [addTagsAction, removeTagsAction] as const;
