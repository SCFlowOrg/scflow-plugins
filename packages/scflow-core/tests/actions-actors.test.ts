import { describe, expect, it } from "vitest";
import { ACTIONS } from "../src/index.js";
import { setupActions as setup } from "./actions-helpers.js";

describe("ACTIONS", () => {
  it("declares the lot 1 actions with scoped unique ids and object parameters", async () => {
    const ids = ACTIONS.map((action) => action.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      "scflow/create_scope",
      "scflow/create_actor_type",
      "scflow/create_actor",
      "scflow/update_actor",
      "scflow/delete_actor",
    ]) {
      expect(ids).toContain(id);
    }
    for (const action of ACTIONS) {
      expect(action.id).toMatch(/^scflow\/[a-z_]+$/);
      expect(action.title.length).toBeGreaterThan(0);
      expect(action.description.length).toBeGreaterThan(0);
      expect(action.parameters.type).toBe("object");
      for (const required of action.parameters.required ?? []) {
        expect(Object.keys(action.parameters.properties)).toContain(required);
      }
    }
  });
});

describe("scflow/create_scope", () => {
  it("creates a scope from a plain name and returns it", async () => {
    const { run, query } = await setup();

    const scope = await run("scflow/create_scope", { name: "Make", description: "Production lane" });

    expect(scope).toMatchObject({ display_name: { en: "Make" } });
    const stored = await query("scope");
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: scope.id, description: { en: "Production lane" } });
  });

  it("keeps a localized name", async () => {
    const { run } = await setup();

    const scope = await run("scflow/create_scope", { name: { en: "Make", fr: "Fabriquer" } });

    expect(scope.display_name).toEqual({ en: "Make", fr: "Fabriquer" });
  });

  it("refuses a missing name and writes nothing", async () => {
    const { run, query } = await setup();

    await expect(run("scflow/create_scope", {})).rejects.toThrow(/name/);

    expect(await query("scope")).toHaveLength(0);
  });
});

describe("scflow/create_actor_type", () => {
  it("defaults the domains to physical", async () => {
    const { run } = await setup();

    const type = await run("scflow/create_actor_type", { name: "Warehouse" });

    expect(type).toMatchObject({ display_name: { en: "Warehouse" }, domains: ["physical"] });
  });

  it("takes the given domains and a default scope given by name", async () => {
    const { run, create } = await setup();
    const deliver = await create("scope", { display_name: { en: "Deliver" } });

    const type = await run("scflow/create_actor_type", {
      name: "Carrier",
      domains: ["physical", "information"],
      default_scope: "Deliver",
    });

    expect(type.domains).toEqual(expect.arrayContaining(["physical", "information"]));
    expect(type.default_scope).toBe(deliver);
  });

  it("refuses an unknown domain and writes nothing", async () => {
    const { run, query } = await setup();

    await expect(run("scflow/create_actor_type", { name: "Odd", domains: ["magic"] })).rejects.toThrow(/domains/);

    expect(await query("actor_type")).toHaveLength(0);
  });

  it("refuses an empty list of domains", async () => {
    const { run } = await setup();

    await expect(run("scflow/create_actor_type", { name: "Odd", domains: [] })).rejects.toThrow(/domains/);
  });

  it("refuses an unknown default scope and writes nothing", async () => {
    const { run, query } = await setup();

    await expect(run("scflow/create_actor_type", { name: "Odd", default_scope: "Ghost" })).rejects.toThrow(
      /default_scope/,
    );

    expect(await query("actor_type")).toHaveLength(0);
  });
});

describe("scflow/create_actor", () => {
  it("creates an actor whose type is given by name", async () => {
    const { run, create } = await setup();
    const type = await create("actor_type", { display_name: { en: "Warehouse" }, domains: ["physical"] });

    const actor = await run("scflow/create_actor", { name: "Main warehouse", type: "Warehouse" });

    expect(actor).toMatchObject({ display_name: { en: "Main warehouse" }, type });
    expect(typeof actor.id).toBe("string");
  });

  it("inherits the default scope of its type and accepts a scope given by name", async () => {
    const { run, create } = await setup();
    const deliver = await create("scope", { display_name: { en: "Deliver" } });
    const make = await create("scope", { display_name: { en: "Make" } });
    await create("actor_type", { display_name: { en: "Site" }, domains: ["physical"], default_scope: deliver });

    const inherited = await run("scflow/create_actor", { name: "A", type: "Site" });
    const explicit = await run("scflow/create_actor", { name: "B", type: "Site", scope: "Make" });

    expect(inherited.scope).toBe(deliver);
    expect(explicit.scope).toBe(make);
  });

  it("sets the parent actor given by name, the description and the tags", async () => {
    const { run, create, query } = await setup();
    await create("actor_type", { display_name: { en: "Site" }, domains: ["physical"] });
    const parent = await run("scflow/create_actor", { name: "Campus", type: "Site" });

    const child = await run("scflow/create_actor", {
      name: "Dock",
      type: "Site",
      parent_actor: "Campus",
      description: "Loading dock",
      tags: ["north", "dock"],
    });

    expect(child.parent_actor).toBe(parent.id);
    const stored = (await query("actor", { id: child.id }))[0];
    expect(stored.description).toEqual({ en: "Loading dock" });
    expect(stored.tags).toEqual(["north", "dock"]);
  });

  it("refuses an unknown type, scope or parent and writes nothing", async () => {
    const { run, create, query } = await setup();
    await create("actor_type", { display_name: { en: "Site" }, domains: ["physical"] });

    await expect(run("scflow/create_actor", { name: "X", type: "Ghost" })).rejects.toThrow(/type/);
    await expect(run("scflow/create_actor", { name: "X", type: "Site", scope: "Ghost" })).rejects.toThrow(/scope/);
    await expect(run("scflow/create_actor", { name: "X", type: "Site", parent_actor: "Ghost" })).rejects.toThrow(
      /parent_actor/,
    );

    expect(await query("actor")).toHaveLength(0);
  });

  it("refuses a missing name or type", async () => {
    const { run } = await setup();

    await expect(run("scflow/create_actor", { type: "Site" })).rejects.toThrow(/name/);
    await expect(run("scflow/create_actor", { name: "X" })).rejects.toThrow(/type/);
  });
});

describe("scflow/update_actor", () => {
  async function withActors() {
    const ctx = await setup();
    await ctx.create("actor_type", { display_name: { en: "Site" }, domains: ["physical"] });
    await ctx.create("scope", { display_name: { en: "Make" } });
    const campus = await ctx.run("scflow/create_actor", { name: "Campus", type: "Site" });
    const dock = await ctx.run("scflow/create_actor", {
      name: "Dock",
      type: "Site",
      scope: "Make",
      parent_actor: "Campus",
    });
    return { ...ctx, campus, dock };
  }

  it("renames an actor given by name and keeps the other languages", async () => {
    const { run, query, dock } = await withActors();
    await run("scflow/update_actor", { actor: "Dock", name: { fr: "Quai" } });

    const updated = await run("scflow/update_actor", { actor: "Dock", name: "Loading dock" });

    expect(updated.display_name).toEqual({ en: "Loading dock", fr: "Quai" });
    expect((await query("actor", { id: dock.id }))[0].display_name).toEqual({ en: "Loading dock", fr: "Quai" });
  });

  it("changes the description and the tags", async () => {
    const { run, query, dock } = await withActors();

    await run("scflow/update_actor", { actor: dock.id, description: "Where trucks load", tags: ["a", "b"] });

    const stored = (await query("actor", { id: dock.id }))[0];
    expect(stored.description).toEqual({ en: "Where trucks load" });
    expect(stored.tags).toEqual(["a", "b"]);
  });

  it("detaches the scope and moves the actor to the root with null", async () => {
    const { run, query, dock } = await withActors();

    await run("scflow/update_actor", { actor: "Dock", scope: null, parent_actor: null });

    const stored = (await query("actor", { id: dock.id }))[0];
    expect(stored.scope ?? null).toBeNull();
    expect(stored.parent_actor ?? null).toBeNull();
  });

  it("changes the scope and the parent given by name", async () => {
    const { run, create, query, campus, dock } = await withActors();
    const deliver = await create("scope", { display_name: { en: "Deliver" } });
    const annex = await run("scflow/create_actor", { name: "Annex", type: "Site" });

    await run("scflow/update_actor", { actor: "Dock", scope: "Deliver", parent_actor: "Annex" });

    const stored = (await query("actor", { id: dock.id }))[0];
    expect(stored.scope).toBe(deliver);
    expect(stored.parent_actor).toBe(annex.id);
    expect(stored.parent_actor).not.toBe(campus.id);
  });

  it("leaves untouched what is not given", async () => {
    const { run, query, dock, campus } = await withActors();

    await run("scflow/update_actor", { actor: "Dock", tags: ["x"] });

    const stored = (await query("actor", { id: dock.id }))[0];
    expect(stored.parent_actor).toBe(campus.id);
    expect(stored.display_name).toEqual({ en: "Dock" });
  });

  it("refuses an actor as its own parent, directly or through its descendants", async () => {
    const { run } = await withActors();

    await expect(run("scflow/update_actor", { actor: "Dock", parent_actor: "Dock" })).rejects.toThrow(/parent_actor/);
    await expect(run("scflow/update_actor", { actor: "Campus", parent_actor: "Dock" })).rejects.toThrow(
      /parent_actor/,
    );
  });

  it("refuses a call that gives no property to change", async () => {
    const { run } = await withActors();

    await expect(run("scflow/update_actor", { actor: "Dock" })).rejects.toThrow(/at least one/);
  });

  it("refuses an unknown actor, scope or parent and changes nothing", async () => {
    const { run, query, dock } = await withActors();

    await expect(run("scflow/update_actor", { actor: "Ghost", name: "X" })).rejects.toThrow(/actor/);
    await expect(run("scflow/update_actor", { actor: "Dock", name: "X", scope: "Ghost" })).rejects.toThrow(/scope/);

    expect((await query("actor", { id: dock.id }))[0].display_name).toEqual({ en: "Dock" });
  });
});

describe("scflow/delete_actor", () => {
  async function withNetwork() {
    const ctx = await setup();
    const { create, run } = ctx;
    await create("actor_type", { display_name: { en: "Site" }, domains: ["physical"] });
    const a = await run("scflow/create_actor", { name: "A", type: "Site" });
    const b = await run("scflow/create_actor", { name: "B", type: "Site" });
    const itemType = await create("item_type", { display_name: { en: "Part" }, domain: "physical" });
    const item = await create("item", { display_name: { en: "Bolt" }, type: itemType });
    const flow = await create("flow", { domain: "physical", source: a.id, destination: b.id });
    const held = await create("item_at_actor", { actor: a.id, item });
    const transformationType = await create("transformation_type", { display_name: { en: "Assembly" } });
    const transformation = await create("transformation", {
      display_name: { en: "Assemble" },
      type: transformationType,
      actor: a.id,
    });
    await create("transformation_line", { transformation, role: "consumed", held_item: held });
    return { ...ctx, a, b, item, flow, held, transformation };
  }

  it("deletes an actor given by name that nothing references", async () => {
    const { run, query } = await setup();
    await run("scflow/create_actor_type", { name: "Site" });
    await run("scflow/create_actor", { name: "Lonely", type: "Site" });

    const result = await run("scflow/delete_actor", { actor: "Lonely" });

    expect(typeof result.id).toBe("string");
    expect(await query("actor")).toHaveLength(0);
  });

  it("refuses to delete an actor with an incident flow, and removes nothing", async () => {
    const { run, query } = await withNetwork();

    await expect(run("scflow/delete_actor", { actor: "B" })).rejects.toThrow(/flow/);

    expect(await query("actor")).toHaveLength(2);
    expect(await query("flow")).toHaveLength(1);
  });

  it("refuses to delete an actor that holds an item, and removes nothing", async () => {
    const { run, query, create } = await setup();
    await run("scflow/create_actor_type", { name: "Site" });
    const actor = await run("scflow/create_actor", { name: "Depot", type: "Site" });
    const itemType = await create("item_type", { display_name: { en: "Part" }, domain: "physical" });
    const item = await create("item", { display_name: { en: "Bolt" }, type: itemType });
    await create("item_at_actor", { actor: actor.id, item });

    await expect(run("scflow/delete_actor", { actor: "Depot" })).rejects.toThrow(/held item/);

    expect(await query("actor")).toHaveLength(1);
    expect(await query("item_at_actor")).toHaveLength(1);
  });

  it("refuses to delete an actor that runs a transformation, and removes nothing", async () => {
    const { run, query, create } = await setup();
    await run("scflow/create_actor_type", { name: "Site" });
    const actor = await run("scflow/create_actor", { name: "Plant", type: "Site" });
    const transformationType = await create("transformation_type", { display_name: { en: "Assembly" } });
    await create("transformation", { display_name: { en: "Assemble" }, type: transformationType, actor: actor.id });

    await expect(run("scflow/delete_actor", { actor: "Plant" })).rejects.toThrow(/transformation/);

    expect(await query("actor")).toHaveLength(1);
    expect(await query("transformation")).toHaveLength(1);
  });

  it("removes incident flows, held items and transformations with cascade, and nothing else", async () => {
    const { run, query, a, b, item } = await withNetwork();

    await run("scflow/delete_actor", { actor: "A", cascade: true });

    expect(await query("actor", { id: a.id })).toHaveLength(0);
    expect(await query("flow")).toHaveLength(0);
    expect(await query("item_at_actor")).toHaveLength(0);
    expect(await query("transformation")).toHaveLength(0);
    expect(await query("transformation_line")).toHaveLength(0);
    expect(await query("actor", { id: b.id })).toHaveLength(1);
    expect(await query("item", { id: item })).toHaveLength(1);
  });

  it("never deletes an actor that is the parent of another, even with cascade", async () => {
    const { run, query } = await setup();
    await run("scflow/create_actor_type", { name: "Site" });
    await run("scflow/create_actor", { name: "Campus", type: "Site" });
    await run("scflow/create_actor", { name: "Dock", type: "Site", parent_actor: "Campus" });

    await expect(run("scflow/delete_actor", { actor: "Campus" })).rejects.toThrow(/child/);
    await expect(run("scflow/delete_actor", { actor: "Campus", cascade: true })).rejects.toThrow(/child/);

    expect(await query("actor")).toHaveLength(2);
  });

  it("refuses an unknown actor", async () => {
    const { run } = await setup();

    await expect(run("scflow/delete_actor", { actor: "Ghost" })).rejects.toThrow(/actor/);
  });
});
