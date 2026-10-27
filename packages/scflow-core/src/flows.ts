import type { MclAccess } from "@scfloworg/core";

/** The two actors a set of flows connects, by id. */
export interface CreateFlowsBetweenInput {
  /** Id of the actor the flows start from. */
  source: string;
  /** Id of the actor the flows arrive at. */
  destination: string;
  /**
   * Restricts {@link createFlowsBetween} to these flow domains. A domain that
   * the two actors do not share is ignored. All the common domains when absent.
   */
  domains?: string[];
  /**
   * Whether the created flows are bidirectional, that is carry items in both
   * directions between the two actors. `false` when absent.
   */
  bidirectional?: boolean;
  /**
   * Display name given to every created flow, one entry per language. The
   * created flows have no name when absent.
   */
  display_name?: Record<string, string>;
}

/**
 * Lists the flow domains common to two actors, without writing anything.
 *
 * The common domains are the intersection of the `domains` of the types of
 * `source` and `destination`, in the declaration order of `flow_domain`.
 * An interface uses it to accept or refuse a drag and drop between two actors:
 * an empty list refuses it, and the list gives the domains of the flows that
 * {@link createFlowsBetween} would create.
 *
 * @returns The common flow domains; an empty list when the actors share none.
 * @throws When an actor does not exist.
 */
export async function getCommonFlowDomains(
  mcl: MclAccess,
  locator: string,
  input: CreateFlowsBetweenInput,
): Promise<string[]> {
  const sourceDomains = await domainsOfActor(mcl, locator, input.source);
  const destinationDomains = await domainsOfActor(mcl, locator, input.destination);
  return sourceDomains.filter((domain) => destinationDomains.includes(domain));
}

/**
 * Creates one flow per flow domain common to two actors, in one command.
 *
 * The domains are those of {@link getCommonFlowDomains}, narrowed to
 * `input.domains` when it is given; each flow takes one of them as its `domain`
 * and `input.bidirectional` as its `bidirectional` flag; every flow takes
 * `input.display_name` as its `display_name` when it is given.
 * No item on flow is created, so each flow violates `flow_carries_item` until
 * items are added. Flows already linking the two actors are neither reused nor
 * reported: the flows are always created.
 *
 * @returns The created flows; an empty list when the actors share no domain.
 * @throws When an actor does not exist.
 */
export async function createFlowsBetween(
  mcl: MclAccess,
  locator: string,
  input: CreateFlowsBetweenInput,
): Promise<Record<string, unknown>[]> {
  const { source, destination, domains, bidirectional = false, display_name } = input;

  const common = (await getCommonFlowDomains(mcl, locator, input)).filter(
    (domain) => domains === undefined || domains.includes(domain),
  );
  if (common.length === 0) {
    return [];
  }

  const { after } = await mcl.runCommand(locator, {
    kind: "create",
    schema: "flow",
    input: common.map((domain) => ({
      domain,
      source,
      destination,
      bidirectional,
      ...(display_name === undefined ? {} : { display_name: { ...display_name } }),
    })),
  });
  return after as unknown as Record<string, unknown>[];
}

async function domainsOfActor(mcl: MclAccess, locator: string, actorId: string): Promise<string[]> {
  const actors = await mcl.runCommand(locator, {
    kind: "query",
    schema: "actor",
    filters: { id: actorId },
  });
  if (actors.after.length === 0) {
    throw new Error(`createFlowsBetween: actor "${actorId}" does not exist`);
  }
  const actor = actors.after[0] as unknown as { type: string };
  const types = await mcl.runCommand(locator, {
    kind: "query",
    schema: "actor_type",
    filters: { id: actor.type },
  });
  const actorType = types.after[0] as unknown as { domains: string[] };
  return actorType.domains;
}
