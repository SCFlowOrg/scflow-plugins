import { describe, expect, it } from "vitest";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS, createFlow, getCommonFlowDomains } from "../src/index.js";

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

describe("createFlow", () => {
  it("creates one flow from the source to the destination, and returns it", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical", "information"]);
    const destination = await createActor(mcl, locator, ["physical", "information"]);

    const flow = await createFlow(mcl, locator, { source, destination });

    expect(flow).toMatchObject({ source, destination });
    expect(flow).not.toHaveProperty("domain");
    expect(await queryFlows(mcl, locator)).toHaveLength(1);
  });

  it("creates a flow that is not bidirectional unless asked", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["physical"]);

    const plain = await createFlow(mcl, locator, { source, destination });
    const both = await createFlow(mcl, locator, { source, destination, bidirectional: true });

    expect(plain.bidirectional).toBe(false);
    expect(both.bidirectional).toBe(true);
  });

  it("gives the name, the description and the tags it is given", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["physical"]);

    const flow = await createFlow(mcl, locator, {
      source,
      destination,
      display_name: { en: "Lane", fr: "Voie" },
      description: { en: "Weekly lane" },
      tags: ["express"],
    });

    expect(flow).toMatchObject({
      display_name: { en: "Lane", fr: "Voie" },
      description: { en: "Weekly lane" },
      tags: ["express"],
    });
  });

  it("does not check the flow domains of the two actors", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["service"]);

    const flow = await createFlow(mcl, locator, { source, destination });

    expect(flow).toMatchObject({ source, destination });
    expect(await queryFlows(mcl, locator)).toHaveLength(1);
  });

  it("creates a new flow at each call, without reusing the existing ones", async () => {
    const { mcl, locator } = await setup();
    const source = await createActor(mcl, locator, ["physical"]);
    const destination = await createActor(mcl, locator, ["physical"]);

    await createFlow(mcl, locator, { source, destination });
    await createFlow(mcl, locator, { source, destination });

    expect(await queryFlows(mcl, locator)).toHaveLength(2);
  });

  it("refuses an unknown actor and creates nothing", async () => {
    const { mcl, locator } = await setup();
    const actor = await createActor(mcl, locator, ["physical"]);

    await expect(createFlow(mcl, locator, { source: actor, destination: "missing" })).rejects.toThrow();
    await expect(createFlow(mcl, locator, { source: "missing", destination: actor })).rejects.toThrow();
    expect(await queryFlows(mcl, locator)).toHaveLength(0);
  });
});
