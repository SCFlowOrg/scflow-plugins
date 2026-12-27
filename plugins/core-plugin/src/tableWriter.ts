/** Routes the edits of tables and forms to the actions their schema declares. */
import type { DocumentRuntime } from "document-runtime-core";
import { emptyValue, routeCreate, routeDelete, routeEdit } from "document-runtime-core/routing";
import { nameConflict, nameScopesOf } from "names-core";
import { nameTakenMessage } from "./refusal";

type Row = Record<string, unknown>;

type Runtime = Pick<DocumentRuntime, "runDeclaredAction" | "routingManifests" | "actionParameters" | "mcl" | "locatorOf" | "installedManifests">;

export function createTableWriter(runtime: Runtime, frozen: ReadonlyMap<string, string> = new Map()) {
  const refused = (what: string, schema: string) => new Error(`${schema}: ${what} is not offered by its model`);
  /** Only the parameters the action declares, with no blank value of an empty form. */
  const inputOf = (docId: string, action: string, values: Row | undefined): Row => {
    const declared = runtime.actionParameters(docId, action);
    return Object.fromEntries(Object.entries(values ?? {}).filter(([key, value]) => value !== null && value !== "" && (!declared || declared.includes(key))));
  };
  /**
   * The engine refuses a name shared among siblings only when the transaction
   * ends, with the ids of both instances. Asking first lets the person read
   * which name is taken; the engine's rule stays the authority.
   */
  const checkNameFree = async (docId: string, schema: string, candidate: Row): Promise<void> => {
    const scopes = nameScopesOf((await runtime.installedManifests()) as never);
    const qualified = Object.keys(scopes).find((name) => name === schema || name.endsWith(`.${schema}`));
    if (!qualified) return;
    // Actors and routes share their names (`holder`).
    const holders = ["scflow.actor", "scflow.route"];
    const peers = holders.includes(qualified) ? holders : [qualified];
    const rows = (await Promise.all(peers.map(async (name) =>
      (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: name } as never)).after as Row[]))).flat();
    // The rows the scope of a name goes through, such as the scopes of an actor.
    const related = (await Promise.all(Object.keys(scopes).filter((name) => name !== qualified).map(async (name) =>
      (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: name } as never)).after as Row[]))).flat();
    const clash = nameConflict(rows, scopes[qualified]!, candidate, related);
    if (clash !== undefined) throw new Error(nameTakenMessage(clash, qualified));
  };
  return {
    async setProperty(docId: string, schema: string, id: string, key: string, value: unknown): Promise<void> {
      const reason = frozen.get(`${schema}.${key}`);
      if (reason) throw new Error(reason);
      const route = routeEdit(runtime.routingManifests(), schema, key);
      if (!route) throw refused(`changing ${key}`, schema);
      const scopes = nameScopesOf((await runtime.installedManifests()) as never);
      const qualified = Object.keys(scopes).find((name) => name === schema || name.endsWith(`.${schema}`));
      if (qualified && (key === "name" || scopes[qualified]!.some((relation) => relation === key || relation.startsWith(`${key}.`)))) {
        const [current] = (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: qualified, filters: { id } } as never)).after as Row[];
        await checkNameFree(docId, schema, { ...current, id, [key]: value });
      }
      const written = value === undefined ? emptyValue(runtime.routingManifests(), schema, key) : value;
      await runtime.runDeclaredAction(docId, route.action, { id, [route.param]: written });
    },
    async createRow(docId: string, schema: string, values: Row | undefined): Promise<unknown> {
      const action = routeCreate(runtime.routingManifests(), schema);
      if (!action) throw refused("creating", schema);
      await checkNameFree(docId, schema, values ?? {});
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
