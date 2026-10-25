import { describe, expect, it } from "vitest";
import { ACTIONS } from "../src/index.js";
import { setupActions as setup } from "./actions-helpers.js";

/** Creates two actors, a flow between them and an item, each with its own tags. */
async function withEntities() {
  const ctx = await setup();
  await ctx.run("scflow/create_actor_type", { name: "Site", domains: ["physical"] });
  await ctx.run("scflow/create_item_type", { name: "Part", domain: "physical" });
  const actor = await ctx.run("scflow/create_actor", { name: "Plant", type: "Site", tags: ["north", "key"] });
  await ctx.run("scflow/create_actor", { name: "Depot", type: "Site" });
  const item = await ctx.run("scflow/create_item", { name: "Bolt", type: "Part", tags: ["steel"] });
  const [flow] = await ctx.run<Record<string, any>[]>("scflow/connect_actors", {
    source: "Plant",
    destination: "Depot",
  });
  return { ...ctx, actor, item, flow };
}

describe("tag actions", () => {
  it("are declared with scoped unique ids, as mutations", () => {
    const tags = ACTIONS.filter((action) => /^scflow\/(add|remove)_tags$/.test(action.id));

    expect(tags.map((action) => action.id).sort()).toEqual(["scflow/add_tags", "scflow/remove_tags"]);
    expect(tags.every((action) => action.kind !== "read")).toBe(true);
    expect(new Set(ACTIONS.map((action) => action.id)).size).toBe(ACTIONS.length);
  });
});

describe("scflow/add_tags", () => {
  it("appends to the existing tags of an actor given by name", async () => {
    const { run, query, actor } = await withEntities();

    const result = await run("scflow/add_tags", { target: "Plant", tags: ["dock", "eu"] });

    expect(result).toEqual({ id: actor.id, schema: "actor", tags: ["north", "key", "dock", "eu"] });
    expect((await query("actor", { id: actor.id }))[0].tags).toEqual(["north", "key", "dock", "eu"]);
  });

  it("tags an item by name and a flow by id", async () => {
    const { run, query, item, flow } = await withEntities();

    const onItem = await run("scflow/add_tags", { target: "Bolt", tags: ["small"] });
    const onFlow = await run("scflow/add_tags", { target: flow.id, tags: ["express"] });

    expect(onItem).toEqual({ id: item.id, schema: "item", tags: ["steel", "small"] });
    expect(onFlow).toEqual({ id: flow.id, schema: "flow", tags: ["express"] });
    expect((await query("flow", { id: flow.id }))[0].tags).toEqual(["express"]);
  });

  it("skips the tags already carried and the duplicates of the list", async () => {
    const { run, query, actor } = await withEntities();

    const result = await run("scflow/add_tags", { target: actor.id, tags: ["key", "new", "new"] });

    expect(result.tags).toEqual(["north", "key", "new"]);
    expect((await query("actor", { id: actor.id }))[0].tags).toEqual(["north", "key", "new"]);
  });

  it("does nothing when every tag is already carried", async () => {
    const { run, actor } = await withEntities();

    const result = await run("scflow/add_tags", { target: actor.id, tags: ["north"] });

    expect(result).toEqual({ id: actor.id, schema: "actor", tags: ["north", "key"] });
  });

  it("uses schema to tell apart an actor and an item with the same name", async () => {
    const { run, item } = await withEntities();
    await run("scflow/create_actor", { name: "Bolt", type: "Site" });

    await expect(run("scflow/add_tags", { target: "Bolt", tags: ["x"] })).rejects.toThrow(/ambiguous/);
    const result = await run("scflow/add_tags", { target: "Bolt", tags: ["x"], schema: "item" });

    expect(result).toEqual({ id: item.id, schema: "item", tags: ["steel", "x"] });
  });

  it("looks only in the given schema", async () => {
    const { run, actor, flow } = await withEntities();

    await expect(run("scflow/add_tags", { target: actor.id, tags: ["x"], schema: "item" })).rejects.toThrow(
      /parameter "target"/,
    );
    await expect(run("scflow/add_tags", { target: "Plant", tags: ["x"], schema: "flow" })).rejects.toThrow(
      /parameter "target"/,
    );
    expect(await run("scflow/add_tags", { target: flow.id, tags: ["x"], schema: "flow" })).toMatchObject({
      schema: "flow",
    });
  });

  it("refuses an unknown or missing target, and an unknown schema", async () => {
    const { run } = await withEntities();

    await expect(run("scflow/add_tags", { target: "Ghost", tags: ["x"] })).rejects.toThrow(/parameter "target"/);
    await expect(run("scflow/add_tags", { tags: ["x"] })).rejects.toThrow(/parameter "target"/);
    await expect(run("scflow/add_tags", { target: "", tags: ["x"] })).rejects.toThrow(/parameter "target"/);
    await expect(run("scflow/add_tags", { target: "Plant", tags: ["x"], schema: "scope" })).rejects.toThrow(
      /parameter "schema"/,
    );
  });

  it("refuses a missing, empty or malformed list of tags and changes nothing", async () => {
    const { run, query, actor } = await withEntities();

    await expect(run("scflow/add_tags", { target: "Plant" })).rejects.toThrow(/parameter "tags"/);
    await expect(run("scflow/add_tags", { target: "Plant", tags: [] })).rejects.toThrow(/parameter "tags"/);
    await expect(run("scflow/add_tags", { target: "Plant", tags: [""] })).rejects.toThrow(/parameter "tags"/);
    await expect(run("scflow/add_tags", { target: "Plant", tags: "x" })).rejects.toThrow(/parameter "tags"/);
    expect((await query("actor", { id: actor.id }))[0].tags).toEqual(["north", "key"]);
  });
});

describe("scflow/remove_tags", () => {
  it("removes the given tags and keeps the others in order", async () => {
    const { run, query, actor } = await withEntities();
    await run("scflow/add_tags", { target: actor.id, tags: ["dock"] });

    const result = await run("scflow/remove_tags", { target: "Plant", tags: ["key"] });

    expect(result).toEqual({ id: actor.id, schema: "actor", tags: ["north", "dock"] });
    expect((await query("actor", { id: actor.id }))[0].tags).toEqual(["north", "dock"]);
  });

  it("ignores a tag that is not carried", async () => {
    const { run, item } = await withEntities();

    const result = await run("scflow/remove_tags", { target: "Bolt", tags: ["absent", "steel"] });

    expect(result).toEqual({ id: item.id, schema: "item", tags: [] });
  });

  it("works on a flow given by id", async () => {
    const { run, flow } = await withEntities();
    await run("scflow/add_tags", { target: flow.id, tags: ["a", "b"] });

    expect(await run("scflow/remove_tags", { target: flow.id, tags: ["a"] })).toEqual({
      id: flow.id,
      schema: "flow",
      tags: ["b"],
    });
  });

  it("uses schema to tell apart an actor and an item with the same name", async () => {
    const { run, query, item } = await withEntities();
    await run("scflow/create_actor", { name: "Bolt", type: "Site", tags: ["steel"] });

    await expect(run("scflow/remove_tags", { target: "Bolt", tags: ["steel"] })).rejects.toThrow(/ambiguous/);
    await run("scflow/remove_tags", { target: "Bolt", tags: ["steel"], schema: "item" });

    expect((await query("item", { id: item.id }))[0].tags).toEqual([]);
  });

  it("refuses an unknown target and an empty list of tags", async () => {
    const { run, query, actor } = await withEntities();

    await expect(run("scflow/remove_tags", { target: "Ghost", tags: ["x"] })).rejects.toThrow(/parameter "target"/);
    await expect(run("scflow/remove_tags", { target: "Plant", tags: [] })).rejects.toThrow(/parameter "tags"/);
    await expect(run("scflow/remove_tags", { target: "Plant" })).rejects.toThrow(/parameter "tags"/);
    expect((await query("actor", { id: actor.id }))[0].tags).toEqual(["north", "key"]);
  });
});
