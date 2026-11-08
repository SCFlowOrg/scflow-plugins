/**
 * Creates an actor and returns it.
 *
 * The actor takes `scope` when the input gives one, which always overrides the
 * default. Otherwise the `default_value` of its `scope` property gives it the
 * `default_scope` of its type, and no scope when the type has none. The default is applied at creation: a later change of the
 * `default_scope` of the type leaves the existing actors unchanged.
 *
 * The actor is at the `location` of the input when the input gives one, and at
 * none otherwise: a location has no default.
 *
 * @returns The created actor.
 * @throws When the type, the given scope or the given location does not exist.
 */
export async function createActor(mcl, locator, input) {
    const { after } = await mcl.runCommand(locator, { kind: "create", schema: "scflow.actor", input: { ...input } });
    return after[0];
}
//# sourceMappingURL=actors.js.map