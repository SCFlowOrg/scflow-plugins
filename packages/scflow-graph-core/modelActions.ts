import type { MclAccess } from "@scfloworg/core";
import { withHeldEnds } from "./hierarchy";

type Row = Record<string, unknown>;

/** The access of a document runtime, which also runs the actions of its modules. */
interface ActionRunner extends MclAccess {
  runAction(locator: string, id: string, params: unknown): Promise<unknown>;
}

/** The context of an action body: its writes are the action's, and it calls other actions by id. */
interface ActionBodyContext extends MclAccess {
  action: string;
  call(id: string, params?: unknown): Promise<unknown>;
}

const inActionBody = (mcl: MclAccess): mcl is ActionBodyContext => typeof (mcl as Partial<ActionBodyContext>).call === "function" && "action" in mcl;

/** Runs a business action by id, inside the transaction owned by the UI gesture or the calling action. */
export async function executeModelAction<T = Record<string, unknown>>(
  mcl: MclAccess,
  locator: string,
  id: string,
  params: Record<string, unknown>,
): Promise<T> {
  if (inActionBody(mcl)) return await mcl.call(id, params) as T;
  return await (mcl as ActionRunner).runAction(locator, id, params) as T;
}

/** The facet of `scflow:graph` on each schema it styles. */
const FACET_OF: Record<string, string> = {
  "scflow.actor_type": "graph_node_style",
  "scflow.item_type": "graph_item_style",
  "scflow.transformation_type": "graph_transformation_style",
  "scflow.scope": "graph_lane_style",
  "scflow.scope_type": "graph_scope_type_style",
  "scflow.flow_type": "graph_flow_style",
  "scflow.route_type": "graph_route_style",
};

interface WriteCommand {
  kind: "create" | "update" | "delete";
  schema: string;
  input?: Row | Row[];
  filters?: Row;
}

/** The ids a filter names outright, so that a write by id reads nothing. */
function namedIds(filters: Row | undefined): string[] | undefined {
  const only = (filter: Row) => (Object.keys(filter).length === 1 && typeof filter.id === "string" ? filter.id : undefined);
  if (!filters) return undefined;
  const alternatives = Object.keys(filters).length === 1 && Array.isArray(filters.or) ? (filters.or as Row[]) : [filters];
  const ids = alternatives.map(only);
  return ids.every((id) => id !== undefined) ? (ids as string[]) : undefined;
}

async function idsOf(mcl: MclAccess, locator: string, schema: string, filters: Row | undefined): Promise<string[]> {
  const named = namedIds(filters);
  if (named) return named;
  const { after } = await mcl.runCommand(locator, { kind: "query", schema, ...(filters ? { filters } : {}) } as never);
  return (after as Row[]).map((row) => String(row.id));
}

/** A write of a gesture, through the generated actions of the schema: one action per instance. */
async function writeThroughActions(mcl: MclAccess, locator: string, command: WriteCommand): Promise<Row[]> {
  const dot = command.schema.indexOf(".");
  const [namespace, name] = [command.schema.slice(0, dot), command.schema.slice(dot + 1)];
  const run = (id: string, params: Row) => executeModelAction<Row>(mcl, locator, id, params);
  if (command.kind === "create") {
    const inputs = Array.isArray(command.input) ? command.input : [command.input ?? {}];
    const out: Row[] = [];
    for (const input of inputs) out.push(await run(`${namespace}/create_${name}`, input));
    return out;
  }
  const ids = await idsOf(mcl, locator, command.schema, command.filters);
  const out: Row[] = [];
  for (const id of ids) {
    if (command.kind === "delete") {
      out.push(await run(`${namespace}/delete_${name}`, { id }));
      continue;
    }
    const input = (command.input ?? {}) as Row;
    const facet = FACET_OF[command.schema];
    out.push(facet && input.graph ? await run(`graph/update_${facet}`, { id, ...(input.graph as Row) }) : await run(`${namespace}/update_${name}`, { id, ...input }));
  }
  return out;
}

/** Runs a command: a read directly, and a write through actions, unless an action body is writing. */
export async function runRecords(mcl: MclAccess, locator: string, command: unknown): Promise<Row[]> {
  if ((command as { kind?: string }).kind !== "query" && !inActionBody(mcl)) return writeThroughActions(mcl, locator, command as WriteCommand);
  const { after } = await mcl.runCommand(locator, command as never);
  return readWithEnds(mcl, locator, command, [...(after as Row[])]);
}

/** The rows of a flow or a conversion with their derived ends: see `withHeldEnds`. */
export async function readWithEnds(mcl: MclAccess, locator: string, command: unknown, rows: Row[]): Promise<Row[]> {
  const { kind, schema } = command as { kind?: string; schema?: string };
  if (kind !== "query" || (schema !== "scflow.flow" && schema !== "scflow.conversion") || !rows.length) return rows;
  const { after: held } = await mcl.runCommand(locator, { kind: "query", schema: "scflow.item_at_actor" } as never);
  return withHeldEnds(rows, held as Row[], schema);
}
