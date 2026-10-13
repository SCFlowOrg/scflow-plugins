import { describe, expect, it } from "vitest";
import { createTestDocument } from "@scfloworg/core-plugin-core/testing";
import { SCHEMAS } from "../src/index.js";

async function setup() {
  return createTestDocument(SCHEMAS);
}

describe("SCFLOW schemas", () => {
  it("exports the scalar types and the schemas of the model", () => {
    expect(SCHEMAS.scalar_types.map((t) => t.name)).toEqual(["flow_domain", "transformation_role"]);
    expect(SCHEMAS.schemas.map((s) => s.name)).toEqual([
      "flow_network",
      "actor_type",
      "flow_type",
      "item_type",
      "actor",
      "flow",
      "item",
      "item_at_actor",
      "item_on_flow",
      "transformation",
      "transformation_line",
      "scope",
    ]);
  });

  it("creates an actor_type with one or more domains", async () => {
    const { mcl, locator } = await setup();
    const { after } = await mcl.runCommand(locator, {
      kind: "create",
      schema: "actor_type",
      input: { name: "warehouse", domains: ["physical", "information"] },
    });
    expect(after[0]).toMatchObject({ name: "warehouse", domains: ["physical", "information"] });
  });

  it("refuses an actor_type without any domain", async () => {
    const { mcl, locator } = await setup();
    await expect(
      mcl.runCommand(locator, {
        kind: "create",
        schema: "actor_type",
        input: { name: "warehouse", domains: [] },
      }),
    ).rejects.toThrow();
  });

  it("refuses a domain outside the four flow domains", async () => {
    const { mcl, locator } = await setup();
    await expect(
      mcl.runCommand(locator, {
        kind: "create",
        schema: "flow_type",
        input: { name: "shipment", domain: "magic" },
      }),
    ).rejects.toThrow();
  });

  it("creates a flow_type and an item_type with one domain each", async () => {
    const { mcl, locator } = await setup();
    const flowType = await mcl.runCommand(locator, {
      kind: "create",
      schema: "flow_type",
      input: { name: "shipment", domain: "physical" },
    });
    const itemType = await mcl.runCommand(locator, {
      kind: "create",
      schema: "item_type",
      input: { name: "pallet", domain: "physical" },
    });
    expect(flowType.after[0]).toMatchObject({ name: "shipment", domain: "physical" });
    expect(itemType.after[0]).toMatchObject({ name: "pallet", domain: "physical" });
  });

  it("holds a single flow_network per dataset", async () => {
    const { mcl, locator } = await setup();
    await mcl.runCommand(locator, {
      kind: "create",
      schema: "flow_network",
      input: { name: "main" },
    });
    await expect(
      mcl.runCommand(locator, {
        kind: "create",
        schema: "flow_network",
        input: { name: "second" },
      }),
    ).rejects.toThrow();
  });
});
