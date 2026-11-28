/** A batch of an assistant the model refuses says which step, why, with names, and that nothing was created. */
import { expect, test } from "bun:test";
import { SCFLOW_MODULE, ensureGraph } from "scflow-graph-core";
import { createScflowTestRuntime } from "./helpers/runtime";
import { withGraphFollowUp } from "../plugins/scflow/src/actions";

type Row = Record<string, unknown>;
type Step = [string, Row];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

let count = 0;
async function setup() {
  const runtime = createScflowTestRuntime();
  const docId = `refused${++count}`;
  const locator = await runtime.createDocument(docId);
  await ensureGraph(runtime.mcl, locator);
  runtime.registerModelActions(withGraphFollowUp((SCFLOW_MODULE as unknown as { manifest: { actions: never[] } }).manifest.actions));
  /** What the framework does with the steps of an assistant; returns the refusal, if any. */
  const batch = async (steps: Step[]): Promise<Error | undefined> => {
    await runtime.history.begin(docId, "batch");
    try {
      for (const [id, params] of steps) await runtime.runStep(docId, id, params);
      await runtime.history.prepare(docId);
      await runtime.history.commit(docId);
      return undefined;
    } catch (error) {
      await runtime.history.rollback(docId);
      return error as Error;
    }
  };
  const all = async (schema: string) => (await runtime.mcl.runCommand(locator, { kind: "query", schema } as never)).after as Row[];
  const ready = await batch([
    ["scflow/create_actor_type", { name: { fr: "Site" }, domains: ["physical"] }],
    ["scflow/create_actor", { name: "Laboratoire", type: "Site" }],
    ["scflow/create_actor", { name: "ANSM", type: "Site" }],
  ]);
  if (ready) throw ready;
  return { runtime, docId, batch, all };
}

test("a rule checked at the end of a batch names the step, the instances and the rule in words", async () => {
  const f = await setup();
  const refusal = await f.batch([
    ["scflow/create_flow_type", { name: { fr: "Communication réglementaire" }, domain: "information" }],
    ["scflow/create_flow", { source: "Laboratoire", destination: "ANSM", type: "Communication réglementaire" }],
    ["scflow/create_actor", { name: "Imprimerie", type: "Site" }],
  ]);
  expect(refusal?.message).toStartWith('Step 2 (scflow/create_flow: source "Laboratoire", destination "ANSM", type "Communication réglementaire") is refused: ');
  expect(refusal?.message).toContain('the flow from "Laboratoire" to "ANSM" (flow type "Communication réglementaire") breaks the rule "flow_type_end_domain": the domain of its flow type must be among the domains of the actor types of both its source and its destination');
  expect(refusal?.message).toEndWith("Nothing was created or changed: the whole batch is undone.");
  expect(refusal?.message).not.toMatch(UUID);
  expect((refusal as Error & { code?: string }).code).toBe("rule_violation");
  expect(await f.all("scflow.flow")).toEqual([]);
  expect(await f.all("scflow.flow_type")).toEqual([]);
  expect(await f.all("scflow.actor")).toHaveLength(2);
});

test("a step that fails says which one, and a name taken says so", async () => {
  const f = await setup();
  const unknown = await f.batch([
    ["scflow/create_actor", { name: "Imprimerie", type: "Site" }],
    ["scflow/create_flow", { source: "Imprimerie", destination: "Nulle part" }],
  ]);
  expect(unknown?.message).toStartWith('Step 2 (scflow/create_flow: source "Imprimerie", destination "Nulle part") is refused: ');
  expect(unknown?.message).toContain('"Nulle part" designates no instance');
  expect(unknown?.message).toContain("Nothing was created or changed");
  expect(unknown?.message).not.toMatch(UUID);

  const taken = await f.batch([["scflow/create_actor", { name: "ANSM", type: "Site" }]]);
  expect(taken?.message).toStartWith('Step 1 (scflow/create_actor: name "ANSM", type "Site") is refused: the name of actor "ANSM" is already used by another actor in the same place.');
  expect(await f.all("scflow.actor")).toHaveLength(2);
});

test("a change that breaks a rule on an instance it did not return names that instance", async () => {
  const f = await setup();
  expect(await f.batch([["scflow/create_flow_type", { name: { fr: "Livraison" }, domain: "physical" }], ["scflow/create_flow", { source: "Laboratoire", destination: "ANSM", type: "Livraison" }]])).toBeUndefined();
  const refusal = await f.batch([["scflow/update_actor_type", { id: "Site", domains: ["information"] }]]);
  expect(refusal?.message).toContain('the flow from "Laboratoire" to "ANSM" (flow type "Livraison") breaks the rule "flow_type_end_domain"');
  expect(refusal?.message).not.toMatch(UUID);
});

test("outside the steps of an assistant, a refusal keeps the error of the model", async () => {
  const f = await setup();
  await f.runtime.history.begin(f.docId, "gesture");
  await f.runtime.runModelAction(f.docId, "scflow/create_flow_type", { name: { fr: "Info" }, domain: "information" });
  await f.runtime.runModelAction(f.docId, "scflow/create_flow", { source: "Laboratoire", destination: "ANSM", type: "Info" });
  await expect(f.runtime.history.prepare(f.docId)).rejects.toThrow(/^the transaction is refused/);
  await f.runtime.history.rollback(f.docId);
});
