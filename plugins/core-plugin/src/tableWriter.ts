/** Routes the edits of tables and forms to the actions their schema declares. */
import type { DocumentRuntime } from "document-runtime-core";
import { routeCreate, routeDelete, routeEdit } from "document-runtime-core/routing";

type Row = Record<string, unknown>;

export function createTableWriter(runtime: Pick<DocumentRuntime, "runDeclaredAction" | "routingManifests" | "actionParameters">) {
  const refused = (what: string, schema: string) => new Error(`${schema}: ${what} is not offered by its model`);
  /** Only the parameters the action declares, with no blank value of an empty form. */
  const inputOf = (docId: string, action: string, values: Row | undefined): Row => {
    const declared = runtime.actionParameters(docId, action);
    return Object.fromEntries(Object.entries(values ?? {}).filter(([key, value]) => value !== null && value !== "" && (!declared || declared.includes(key))));
  };
  return {
    async setProperty(docId: string, schema: string, id: string, key: string, value: unknown): Promise<void> {
      const route = routeEdit(runtime.routingManifests(), schema, key);
      if (!route) throw refused(`changing ${key}`, schema);
      await runtime.runDeclaredAction(docId, route.action, { id, [route.param]: value });
    },
    async createRow(docId: string, schema: string, values: Row | undefined): Promise<unknown> {
      const action = routeCreate(runtime.routingManifests(), schema);
      if (!action) throw refused("creating", schema);
      return runtime.runDeclaredAction(docId, action, inputOf(docId, action, values));
    },
    async deleteRows(docId: string, schema: string, ids: string[]): Promise<void> {
      const action = routeDelete(runtime.routingManifests(), schema);
      if (!action) throw refused("deleting", schema);
      for (const id of ids) await runtime.runDeclaredAction(docId, action, { id });
    },
  };
}

export type TableWriter = ReturnType<typeof createTableWriter>;
