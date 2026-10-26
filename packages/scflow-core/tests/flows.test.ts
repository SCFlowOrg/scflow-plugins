import { describe, expect, it } from "vitest";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS, createFlowsBetween, getCommonFlowDomains } from "../src/index.js";

async function setup() {
  return createTestDocument(SCHEMAS);
}

type Mcl = Awaited<ReturnType<typeof setup>>["mcl"];

/** Creates an actor whose type belongs to the given flow domains; returns the actor id. */
async function createActor(mcl: Mcl, locator: string, domains: string[]): Promise<string> {
  const type = await mcl.runCommand(locator, {
    kind: "create",
    schema: "actor_type",
    input: { display_name: { en: "Type" }, domains },
  });
  const actor = await mcl.runCommand(locator, {
    kind: "create",
    schema: "actor",
    input: { display_name: { en: "Actor" }, type: type.after[0].id },
  });
  return actor.after[0].id as string;
}

async function queryFlows(mcl: Mcl, locator: string) {
  const { after } = await mcl.runCommand(locator, { kind: "query", schema: "flow" });
  return after;
}

describe("getCommonFlowDomains", () => {
  it("lists the flow domains common to the two actors", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "information", "financial"]);
    const destination = await createActor(mcl, locator, ["physical", "information", "service"]);

    const domains = await getCommonFlowDomains(mcl, locator, { source, destination });

    expect([...domains].sort()).toEqual(["information", "physical"]);
  });

  it("lists a single domain when the actors have one in common", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "financial"]);
    const destination = await createActor(mcl, locator, ["financial", "service"]);

    expect(await getCommonFlowDomains(mcl, locator, { source, destination })).toEqual(["financial"]);
  });

  it("returns an empty list when the actors share no flow domain", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["service"]);

    expect(await getCommonFlowDomains(mcl, locator, { source, destination })).toEqual([]);
  });

  it("creates nothing", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["physical"]);

    await getCommonFlowDomains(mcl, locator, { source, destination });

    expect(await queryFlows(mcl, locator)).toHaveLength(0);
  });

  it("refuses an unknown actor", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);

    await expect(getCommonFlowDomains(mcl, locator, { source, destination: "missing" })).rejects.toThrow();
  });
});

describe("createFlowsBetween", () => {
  it("creates one flow per flow domain common to the two actors", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "information", "financial"]);
    const destination = await createActor(mcl, locator, ["physical", "information", "service"]);

    const flows = await createFlowsBetween(mcl, locator, { source, destination });

    expect(flows.map((f) => f.domain).sort()).toEqual(["information", "physical"]);
    for (const flow of flows) {
      expect(flow).toMatchObject({ source, destination });
    }
    expect(await queryFlows(mcl, locator)).toHaveLength(2);
  });

  it("creates flows that are not bidirectional unless asked", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "information"]);
    const destination = await createActor(mcl, locator, ["physical", "information"]);

    const plain = await createFlowsBetween(mcl, locator, { source, destination });
    const both = await createFlowsBetween(mcl, locator, { source, destination, bidirectional: true });

    expect(plain.map((f) => f.bidirectional)).toEqual([false, false]);
    expect(both.map((f) => f.bidirectional)).toEqual([true, true]);
  });

  it("creates only the flows of the given domains", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "information"]);
    const destination = await createActor(mcl, locator, ["physical", "information"]);

    const flows = await createFlowsBetween(mcl, locator, { source, destination, domains: ["information"] });

    expect(flows.map((f) => f.domain)).toEqual(["information"]);
    expect(await queryFlows(mcl, locator)).toHaveLength(1);
  });

  it("ignores a given domain that the two actors do not share", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "financial"]);
    const destination = await createActor(mcl, locator, ["physical", "service"]);

    const flows = await createFlowsBetween(mcl, locator, { source, destination, domains: ["physical", "service"] });

    expect(flows.map((f) => f.domain)).toEqual(["physical"]);
  });

  it("creates a flow when the two actors have a single flow domain in common", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "financial"]);
    const destination = await createActor(mcl, locator, ["financial", "service"]);

    const flows = await createFlowsBetween(mcl, locator, { source, destination });

    expect(flows).toHaveLength(1);
    expect(flows[0]).toMatchObject({ domain: "financial", source, destination });
    expect(await queryFlows(mcl, locator)).toHaveLength(1);
  });

  it("creates no flow when the two actors share no flow domain", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["service"]);

    const flows = await createFlowsBetween(mcl, locator, { source, destination });

    expect(flows).toEqual([]);
    expect(await queryFlows(mcl, locator)).toHaveLength(0);
  });

  it("refuses an unknown actor", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);

    await expect(createFlowsBetween(mcl, locator, { source, destination: "missing" })).rejects.toThrow();
  });
});
