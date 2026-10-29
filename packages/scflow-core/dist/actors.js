/**
 * Creates an actor and returns it.
 *
 * The actor takes `scope` when the input gives one, which always overrides the
 * default. Otherwise it takes the `default_scope` of its type, and no scope when
 * the type has none. The default is applied at creation: a later change of the
 * `default_scope` of the type leaves the existing actors unchanged.
 *
 * The actor is at the `location` of the input when the input gives one, and at
 * none otherwise: a location has no default.
 *
 * @returns The created actor.
 * @throws When the type, the given scope or the given location does not exist.
 */
export async function createActor(mcl, locator, input) {
    const { type, scope, ...rest } = input;
    const types = await mcl.runCommand(locator, {
        kind: "query",
        schema: "actor_type",
        filters: { id: type },
    });
    if (types.after.length === 0) {
        throw new Error(`createActor: actor type "${type}" does not exist`);
    }
    const defaultScope = types.after[0].default_scope;
    const actorScope = scope ?? defaultScope ?? undefined;
    if (scope !== undefined) {
        await assertScopeExists(mcl, locator, scope);
    }
    const { after } = await mcl.runCommand(locator, {
        kind: "create",
        schema: "actor",
        input: { ...rest, type, ...(actorScope === undefined ? {} : { scope: actorScope }) },
    });
    return after[0];
}
async function assertScopeExists(mcl, locator, scope) {
    const scopes = await mcl.runCommand(locator, {
        kind: "query",
        schema: "scope",
        filters: { id: scope },
    });
    if (scopes.after.length === 0) {
        throw new Error(`createActor: scope "${scope}" does not exist`);
    }
}
//# sourceMappingURL=actors.js.map