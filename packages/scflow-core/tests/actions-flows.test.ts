import { describe, expect, it } from "vitest";
import { ACTIONS } from "../src/index.js";
import { setupActions as setup } from "./actions-helpers.js";

/** Creates two actors, "Source" and "Target", whose types have the given flow domains. */
async function withActors(sourceDomains: string[], targetDomains: string[]) {
  const ctx = await setup();
  await ctx.run("scflow/create_actor_type", { name: "From", domains: sourceDomains });
  await ctx.run("scflow/create_actor_type", { name: "To", domains: targetDomains });
  const source = await ctx.run("scflow/create_actor", { name: "Source", type: "From" });
  const target = await ctx.run("scflow/create_actor", { name: "Target", type: "To" });
  return { ...ctx, source, target };
}

describe("flow actions", () => {
  it("are declared with scoped unique ids", () => {
    const ids = ACTIONS.map((action) => action.id);

    expect(ids).toContain("scflow/connect_actors");
    expect(ids).toContain("scflow/delete_flow");
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("scflow/connect_actors", () => {
  it("creates one flow per common domain between actors given by name", async () => {
    const { run, query, source, target } = await withActors(
      ["physical", "information", "financial"],
      ["physical", "information", "service"],
    );

    const flows = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
    });

    expect(flows.map((flow) => flow.domain).sort()).toEqual(["information", "physical"]);
    for (const flow of flows) {
      expect(typeof flow.id).toBe("string");
      expect(flow).toMatchObject({ source: source.id, destination: target.id });
    }
    expect(await query("flow")).toHaveLength(2);
  });

  it("accepts actor ids", async () => {
    const { run, source, target } = await withActors(["physical"], ["physical"]);

    const flows = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: source.id,
      destination: target.id,
    });

    expect(flows).toHaveLength(1);
  });

  it("restricts the flows to the given domains", async () => {
    const { run, query } = await withActors(["physical", "information"], ["physical", "information"]);

    const flows = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      domains: ["information"],
    });

    expect(flows.map((flow) => flow.domain)).toEqual(["information"]);
    expect(await query("flow")).toHaveLength(1);
  });

  it("fails and creates nothing when a given domain is not common to the two actors", async () => {
    const { run, query } = await withActors(["physical", "information"], ["physical", "service"]);

    await expect(
      run("scflow/connect_actors", { source: "Source", destination: "Target", domains: ["physical", "information"] }),
    ).rejects.toThrow(/domains.*information/);

    expect(await query("flow")).toHaveLength(0);
  });

  it("refuses an empty or unknown list of domains", async () => {
    const { run, query } = await withActors(["physical"], ["physical"]);

    await expect(
      run("scflow/connect_actors", { source: "Source", destination: "Target", domains: [] }),
    ).rejects.toThrow(/domains/);
    await expect(
      run("scflow/connect_actors", { source: "Source", destination: "Target", domains: ["magic"] }),
    ).rejects.toThrow(/domains/);

    expect(await query("flow")).toHaveLength(0);
  });

  it("creates bidirectional flows when asked, one-way flows otherwise", async () => {
    const { run, query } = await withActors(["physical", "information"], ["physical", "information"]);

    const plain = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      domains: ["physical"],
    });
    const both = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      domains: ["information"],
      bidirectional: true,
    });

    expect(plain).toEqual([expect.objectContaining({ domain: "physical", bidirectional: false })]);
    expect(both).toEqual([expect.objectContaining({ domain: "information", bidirectional: true })]);
    expect((await query("flow", { id: both[0].id }))[0].bidirectional).toBe(true);
  });

  it("refuses a bidirectional parameter that is not a boolean and creates nothing", async () => {
    const { run, query } = await withActors(["physical"], ["physical"]);

    await expect(
      run("scflow/connect_actors", { source: "Source", destination: "Target", bidirectional: "yes" }),
    ).rejects.toThrow(/bidirectional/);
    expect(await query("flow")).toHaveLength(0);
  });

  it("gives its name to every created flow, and no name when omitted", async () => {
    const { run, query } = await withActors(["physical", "information"], ["physical", "information"]);

    const unnamed = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      domains: ["physical"],
    });
    const named = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      name: { en: "Lane", fr: "Voie" },
    });

    expect(unnamed[0]).not.toHaveProperty("display_name");
    expect(named).toHaveLength(2);
    for (const flow of named) {
      expect(flow.display_name).toEqual({ en: "Lane", fr: "Voie" });
      expect((await query("flow", { id: flow.id }))[0].display_name).toEqual({ en: "Lane", fr: "Voie" });
    }
  });

  it("stores a plain string name as English", async () => {
    const { run } = await withActors(["physical"], ["physical"]);

    const flows = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
      name: "Lane",
    });

    expect(flows[0].display_name).toEqual({ en: "Lane" });
  });

  it("refuses a name that is neither a string nor a map and creates nothing", async () => {
    const { run, query } = await withActors(["physical"], ["physical"]);

    await expect(
      run("scflow/connect_actors", { source: "Source", destination: "Target", name: 42 }),
    ).rejects.toThrow(/name/);
    expect(await query("flow")).toHaveLength(0);
  });

  it("returns an empty list when the actors share no domain", async () => {
    const { run, query } = await withActors(["physical"], ["service"]);

    const flows = await run<Record<string, unknown>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
    });

    expect(flows).toEqual([]);
    expect(await query("flow")).toHaveLength(0);
  });

  it("creates new flows at each call, without reusing the existing ones", async () => {
    const { run, query } = await withActors(["physical"], ["physical"]);

    await run("scflow/connect_actors", { source: "Source", destination: "Target" });
    await run("scflow/connect_actors", { source: "Source", destination: "Target" });

    expect(await query("flow")).toHaveLength(2);
  });

  it("refuses an unknown or missing actor, naming the parameter", async () => {
    const { run } = await withActors(["physical"], ["physical"]);

    await expect(run("scflow/connect_actors", { source: "Ghost", destination: "Target" })).rejects.toThrow(/source/);
    await expect(run("scflow/connect_actors", { source: "Source", destination: "Ghost" })).rejects.toThrow(
      /destination/,
    );
    await expect(run("scflow/connect_actors", { source: "Source" })).rejects.toThrow(/destination/);
  });
});

describe("scflow/update_flow", () => {
  /** Two connected actors; returns the only flow between them. */
  async function withFlow() {
    const ctx = await withActors(["physical"], ["physical"]);
    const [flow] = await ctx.run<Record<string, any>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
    });
    return { ...ctx, flow };
  }

  it("is declared in the catalog", () => {
    expect(ACTIONS.map((action) => action.id)).toContain("scflow/update_flow");
  });

  it("makes a flow bidirectional and one-way again, and returns it", async () => {
    const { run, query, flow, source, target } = await withFlow();

    const both = await run("scflow/update_flow", { flow: flow.id, bidirectional: true });

    expect(both).toEqual({
      id: flow.id,
      domain: "physical",
      source: source.id,
      destination: target.id,
      bidirectional: true,
    });
    expect((await query("flow", { id: flow.id }))[0].bidirectional).toBe(true);

    const oneWay = await run<Record<string, unknown>>("scflow/update_flow", { flow: flow.id, bidirectional: false });
    expect(oneWay.bidirectional).toBe(false);
    expect((await query("flow", { id: flow.id }))[0].bidirectional).toBe(false);
  });

  it("changes the description and the tags", async () => {
    const { run, query, flow } = await withFlow();

    await run("scflow/update_flow", { flow: flow.id, description: "Weekly lane", tags: ["a", "b"] });

    const stored = (await query("flow", { id: flow.id }))[0];
    expect(stored.description).toEqual({ en: "Weekly lane" });
    expect(stored.tags).toEqual(["a", "b"]);
  });

  it("sets the name, merges languages and removes the name with null", async () => {
    const { run, query, flow } = await withFlow();

    const named = await run<Record<string, unknown>>("scflow/update_flow", { flow: flow.id, name: "Lane" });
    expect(named.display_name).toEqual({ en: "Lane" });

    const merged = await run<Record<string, unknown>>("scflow/update_flow", { flow: flow.id, name: { fr: "Voie" } });
    expect(merged.display_name).toEqual({ en: "Lane", fr: "Voie" });
    expect((await query("flow", { id: flow.id }))[0].display_name).toEqual({ en: "Lane", fr: "Voie" });

    const cleared = await run<Record<string, unknown>>("scflow/update_flow", { flow: flow.id, name: null });
    expect(cleared).not.toHaveProperty("display_name");
    expect((await query("flow", { id: flow.id }))[0].display_name ?? {}).toEqual({});
  });

  it("refuses a name that is neither a string, a map nor null", async () => {
    const { run, flow } = await withFlow();

    await expect(run("scflow/update_flow", { flow: flow.id, name: 42 })).rejects.toThrow(/name/);
  });

  it("leaves untouched what is not given", async () => {
    const { run, query, flow, source, target } = await withFlow();
    await run("scflow/update_flow", { flow: flow.id, bidirectional: true, tags: ["x"] });

    await run("scflow/update_flow", { flow: flow.id, description: "Lane" });

    const stored = (await query("flow", { id: flow.id }))[0];
    expect(stored).toMatchObject({ bidirectional: true, tags: ["x"], source: source.id, destination: target.id });
  });

  it("refuses a call that gives no property to change", async () => {
    const { run, flow } = await withFlow();

    await expect(run("scflow/update_flow", { flow: flow.id })).rejects.toThrow(/at least one/);
  });

  it("refuses an unknown or missing flow and a bidirectional that is not a boolean", async () => {
    const { run, query, flow } = await withFlow();

    await expect(run("scflow/update_flow", { flow: "missing", bidirectional: true })).rejects.toThrow(
      /flow.*not found/,
    );
    await expect(run("scflow/update_flow", { bidirectional: true })).rejects.toThrow(/flow/);
    await expect(run("scflow/update_flow", { flow: flow.id, bidirectional: "yes" })).rejects.toThrow(
      /bidirectional/,
    );
    expect((await query("flow", { id: flow.id }))[0].bidirectional).toBe(false);
  });
});

describe("scflow/delete_flow", () => {
  it("deletes the flow and the items carried on it, and nothing else", async () => {
    const { run, query, create, source, target } = await withActors(["physical"], ["physical"]);
    const [flow] = await run<Record<string, any>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
    });
    const itemType = await create("item_type", { display_name: { en: "Part" }, domain: "physical" });
    const item = await create("item", { display_name: { en: "Bolt" }, type: itemType });
    await create("item_on_flow", { flow: flow.id, item });

    const result = await run("scflow/delete_flow", { flow: flow.id });

    expect(result).toEqual({ id: flow.id });
    expect(await query("flow")).toHaveLength(0);
    expect(await query("item_on_flow")).toHaveLength(0);
    expect(await query("item", { id: item })).toHaveLength(1);
    expect(await query("actor", { id: source.id })).toHaveLength(1);
    expect(await query("actor", { id: target.id })).toHaveLength(1);
  });

  it("deletes only the given flow", async () => {
    const { run, query } = await withActors(["physical", "information"], ["physical", "information"]);
    const flows = await run<Record<string, any>[]>("scflow/connect_actors", {
      source: "Source",
      destination: "Target",
    });

    await run("scflow/delete_flow", { flow: flows[0].id });

    const left = await query("flow");
    expect(left).toHaveLength(1);
    expect(left[0].id).toBe(flows[1].id);
  });

  it("refuses an unknown or missing flow", async () => {
    const { run } = await setup();

    await expect(run("scflow/delete_flow", { flow: "missing" })).rejects.toThrow(/flow.*not found/);
    await expect(run("scflow/delete_flow", {})).rejects.toThrow(/flow/);
  });
});
