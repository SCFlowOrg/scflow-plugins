/**
 * A refused step of an assistant, in words: which step, why, with names and not
 * ids, and that nothing was kept. The model checks its rules when a batch is
 * prepared, after its last step, and names the instances by an id that the
 * rollback removes; while the transaction is still open, they can be read and
 * named. A rule has no message of its own in the model, so the ones of
 * `scflow:core` have their sentence here.
 */

type Row = Record<string, unknown>;

/** One action run for an assistant in the current transaction. */
export interface RunStep {
  action: string;
  params: Row;
  /** The id of what it returned, when it returned one instance. */
  result?: string;
}

/** The rows of a schema that have this id; empty when it cannot be read. */
export type ReadById = (schema: string, id: string) => Promise<Row[]>;

const RULES: Record<string, string> = {
  flow_route_source: "a flow that leaves a route travels on that route and reaches an actor",
  flow_route_destination: "a flow that reaches a route travels on that route and leaves an actor",
  route_stops_hold_flow_source: "the actor that a flow on a route leaves must be a stop of that route",
  route_stops_hold_flow_destination: "the actor that a flow on a route reaches must be a stop of that route",
  route_item_domain: "the domain of the item it carries must be among the domains of the type of its route",
  flow_item_type_domain: "the domain of the item it carries must be the domain of its flow type",
  route_flow_type_domain: "the domain of its flow type must be among the domains of the type of its route",
  held_item_domain: "the domain of the item must be among the domains of the type of its holder",
  transformation_line_holder: "its held item must be held by the holder of its transformation, or, for a route, by an actor of one of its stops",
  conversion_item_domain: "the two items of a conversion must be of the same domain",
  flow_same_item: "the two held items of a flow must carry the same item",
  flow_distinct_held_items: "a flow must link two different held items",
  conversion_same_holder: "the two held items of a conversion must belong to the same holder",
  conversion_distinct_held_items: "a conversion must link two different held items",
};

const NAMED = ["scflow.actor", "scflow.actor_type", "scflow.item", "scflow.item_type", "scflow.scope", "scflow.flow_type", "scflow.route", "scflow.route_type", "scflow.transformation", "scflow.transformation_type", "scflow.location", "graph.flow_graph"];
const LINKED = ["scflow.flow", "scflow.held_item", "scflow.conversion", "scflow.route_stop", "scflow.transformation_line"];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

const kindOf = (schema: string) => schema.slice(schema.lastIndexOf(".") + 1).replaceAll("_", " ");

const textOf = (name: unknown): string => {
  if (typeof name === "string") return name;
  const map = (name && typeof name === "object" ? name : {}) as Record<string, string>;
  return map.en || Object.values(map)[0] || "";
};

const keyOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value && typeof value === "object" && typeof (value as Row).id === "string" ? ((value as Row).id as string) : undefined;

/** What names instances by their id. */
function namer(read: ReadById) {
  const rowOf = async (schema: string, id: string): Promise<Row | undefined> => (await read(schema, id).catch(() => []))[0];
  /** The quoted name of the instance a relation names. */
  const nameOf = async (schema: string, value: unknown): Promise<string> => {
    const id = keyOf(value);
    const name = id ? textOf((await rowOf(schema, id))?.name) : "";
    return name ? `"${name}"` : "…";
  };
  /** The quoted name of the actor or route that holds something. */
  const holderName = async (value: unknown): Promise<string> => {
    const actor = await nameOf("scflow.actor", value);
    return actor === "…" ? nameOf("scflow.route", value) : actor;
  };
  const linked = async (schema: string, row: Row): Promise<string> => {
    // A flow and a conversion link held items: their holders and items are the ones of these.
    const heldOf = async (value: unknown): Promise<Row | undefined> => {
      const id = keyOf(value);
      return id ? await rowOf("scflow.held_item", id) : undefined;
    };
    if (schema === "scflow.flow") {
      const [from, to] = [await heldOf(row.from_held_item), await heldOf(row.to_held_item)];
      const details = [
        ...(keyOf(row.type) ? [`flow type ${await nameOf("scflow.flow_type", row.type)}`] : []),
        ...(keyOf(from?.item) ? [`item ${await nameOf("scflow.item", from?.item)}`] : []),
        ...(keyOf(row.route) ? [`route ${await nameOf("scflow.route", row.route)}`] : []),
      ];
      return `the flow from ${await holderName(from?.holder)} to ${await holderName(to?.holder)}${details.length ? ` (${details.join(", ")})` : ""}`;
    }
    if (schema === "scflow.held_item") return `the item ${await nameOf("scflow.item", row.item)} held by ${await holderName(row.holder)}`;
    if (schema === "scflow.conversion") {
      const [from, to] = [await heldOf(row.from_held_item), await heldOf(row.to_held_item)];
      return `the conversion of ${await nameOf("scflow.item", from?.item)} into ${await nameOf("scflow.item", to?.item)} at ${await holderName(from?.holder)}`;
    }
    if (schema === "scflow.route_stop") return `the stop of route ${await nameOf("scflow.route", row.route)} at ${await nameOf("scflow.actor", row.actor)}`;
    if (schema === "scflow.transformation_line") return `a line of transformation ${await nameOf("scflow.transformation", row.transformation)}`;
    return `a ${kindOf(schema)}`;
  };
  /** An instance of a known schema: `actor "Lyon"`, or what a nameless one links. */
  const instance = async (schema: string, id: string): Promise<string> => {
    const row = await rowOf(schema, id);
    if (!row) return `a ${kindOf(schema)}`;
    const name = textOf(row.name);
    return name ? `${kindOf(schema)} "${name}"` : linked(schema, row);
  };
  /** A text with each id replaced by what it names, or hidden. */
  const words = async (text: string): Promise<string> => {
    const labels = new Map<string, string>();
    for (const id of new Set(text.match(UUID) ?? [])) {
      for (const schema of [...NAMED, ...LINKED]) {
        const row = await rowOf(schema, id);
        if (!row) continue;
        const name = textOf(row.name);
        labels.set(id, name || await linked(schema, row));
        break;
      }
    }
    return text.replace(UUID, (id) => labels.get(id) ?? "…");
  };
  return { instance, words };
}

/** A value of a parameter, as the assistant wrote it: a localized name by its text. */
function shownValue(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  const text = value && typeof value === "object" && !Array.isArray(value) ? textOf(value) : "";
  return text ? `"${text}"` : JSON.stringify(value);
}

function stepText(step: RunStep, index: number): string {
  const params = Object.entries(step.params).map(([key, value]) => `${key} ${shownValue(value)}`).join(", ");
  return `Step ${index + 1} (${step.action}${params ? `: ${params}` : ""})`;
}

interface Violation {
  rule: string;
  schema: string;
  key: string;
}

interface ErrorLike {
  code?: unknown;
  message?: unknown;
  details?: { violations?: Violation[] };
}

async function violationText(violation: Violation, message: string, names: ReturnType<typeof namer>): Promise<string> {
  const subject = await names.instance(violation.schema, violation.key);
  const own = RULES[violation.rule];
  if (own) return `${subject} breaks the rule "${violation.rule}": ${own}`;
  if (violation.rule === "name_scope") return `the name of ${subject} is already used by another ${kindOf(violation.schema)} in the same place`;
  // The engine's own reason, such as the properties another instance shares.
  const reason = new RegExp(`breaks the rule "${violation.rule}": (.*?)(?: \\(and \\d+ more\\))?$`, "s").exec(message)?.[1];
  const same = /has the same (.*)$/.exec(reason ?? "")?.[1];
  const why = same ? `another ${kindOf(violation.schema)} already has the same ${same}` : reason;
  return `${subject} breaks the rule "${violation.rule}"${why ? `: ${await names.words(why)}` : ""}`;
}

/**
 * The error of a refused batch, with the code of the one given. `failed` is the
 * index of the step that threw; absent for a refusal found when the batch is
 * checked, whose step is the one that returned the refused instance, if any.
 */
export async function explainRefusal(error: unknown, steps: readonly RunStep[], read: ReadById, failed?: number): Promise<Error> {
  const e = (error && typeof error === "object" ? error : {}) as ErrorLike;
  const message = error instanceof Error ? error.message : typeof e.message === "string" ? e.message : String(error);
  const names = namer(read);
  const violations = e.details?.violations ?? [];
  let index = failed;
  for (const violation of violations) {
    if (index !== undefined) break;
    const found = steps.findIndex((step) => step.result === violation.key || step.params.id === violation.key);
    if (found >= 0) index = found;
  }
  const reasons = violations.length
    ? (await Promise.all(violations.slice(0, 3).map((violation) => violationText(violation, message, names)))).join("; ") + (violations.length > 3 ? ` (and ${violations.length - 3} more)` : "")
    : await names.words(message);
  const subject = index === undefined
    ? `The batch is refused when it is checked, after its ${steps.length} step(s)`
    : `${await names.words(stepText(steps[index]!, index))} is refused`;
  const explained = new Error(`${subject}: ${reasons.replace(/\.$/, "")}. Nothing was created or changed: the whole batch is undone.`, { cause: error });
  return Object.assign(explained, { code: e.code, details: e.details });
}
