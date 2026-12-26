import { expect, test } from "bun:test";
import { createScflowTestRuntime } from "./helpers/runtime";
import { executeModelAction, inspectDelete } from "scflow-graph-core";

type Row = Record<string, any>;

test("the delete impact names what it deletes, never by id", async () => {
  const core = createScflowTestRuntime();
  const locator = await core.createDocument("doc");
  const act = (id: string, params: Row) => executeModelAction<Row>(core.mcl, locator, id, params);
  const type = await act("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  const itemType = await act("scflow/create_item_type", { name: "Good", domain: "physical" });
  const lyon = await act("scflow/create_actor", { name: "Lyon", type: type.id });
  const paris = await act("scflow/create_actor", { name: "Paris", type: type.id });
  const item = await act("scflow/create_item", { name: "Bolt", type: itemType.id });
  const flow = await act("scflow/create_flow", { source: lyon.id, destination: paris.id, item: item.id });
  const impact = await inspectDelete(core.mcl, locator, [{ schema: "flow", ref: String(flow.id) }, { schema: "actor", ref: String(lyon.id) }]);
  expect(impact.targets.map((t) => t.label)).toEqual(["Lyon → Paris (Bolt)", "Lyon"]);

  // A route and a mode are named too: they go through the graph module, not scflow/inspect_delete_impact.
  const mode = await act("scflow/create_route_type", { name: "Road", domains: ["physical"] });
  const route = await act("scflow/create_route", { name: "Milk run", route_type: mode.id });
  const routes = await inspectDelete(core.mcl, locator, [{ schema: "route", ref: String(route.id) }, { schema: "route_type", ref: String(mode.id) }]);
  expect(routes.targets.map((t) => t.label)).toEqual(["Milk run", "Road"]);
});
