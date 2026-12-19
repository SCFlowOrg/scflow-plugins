/** A command of a test, run as the application runs it: a read directly, a write through the actions of its schema. */
import { executeModelAction, runRecords } from "../../packages/scflow-graph-core/modelActions";
import { withDefaultItem, withDefaultScopeType } from "./runtime";

type Row = Record<string, any>;

/** The schemas whose `graph` input is the style facet; on the graph schemas it is the owning graph. */
const STYLED = new Set(["scflow.actor_type", "scflow.item_type", "scflow.transformation_type", "scflow.scope", "scflow.scope_type", "scflow.flow_type", "scflow.route_type"]);

async function create(mcl: any, locator: string, schema: string, input: Row): Promise<Row> {
  // A held item has no generated create: `crud.create` of its schema is scflow/hold_item.
  if (schema === "scflow.item_at_actor") return executeModelAction<Row>(mcl, locator, "scflow/hold_item", input);
  // A flow always carries an item: a fixture that names none gets the default one.
  if (schema === "scflow.flow") return (await runRecords(mcl, locator, { kind: "create", schema, input: await withDefaultItem(mcl, locator, input) }))[0] as Row;
  // A lane always has a scope type: a fixture that names none gets the default one.
  if (schema === "scflow.scope" && !input.graph) return (await runRecords(mcl, locator, { kind: "create", schema, input: await withDefaultScopeType(mcl, locator, input) }))[0] as Row;
  if (!STYLED.has(schema) || !input.graph) return (await runRecords(mcl, locator, { kind: "create", schema, input }))[0] as Row;
  const { graph, ...fields } = input;
  const [row] = await runRecords(mcl, locator, { kind: "create", schema, input: fields });
  // The style of a type is a facet, set by its own action after the type exists.
  await runRecords(mcl, locator, { kind: "update", schema, filters: { id: (row as Row).id }, input: { graph } });
  const { after } = await mcl.runCommand(locator, { kind: "query", schema, filters: { id: (row as Row).id } });
  return after[0];
}

export async function writeRecords(mcl: any, locator: string, command: any): Promise<{ after: any[] }> {
  if (command.kind === "create") {
    const inputs: Row[] = Array.isArray(command.input) ? command.input : [command.input ?? {}];
    const after: Row[] = [];
    for (const input of inputs) after.push(await create(mcl, locator, command.schema, input));
    return { after };
  }
  // The item of a flow is set once, by its own action.
  if (command.kind === "update" && command.schema === "scflow.flow" && command.input?.item) {
    return { after: [await executeModelAction<Row>(mcl, locator, "scflow/set_flow_item", { id: command.filters.id, item: command.input.item })] };
  }
  return { after: (await runRecords(mcl, locator, command)) as any[] };
}
