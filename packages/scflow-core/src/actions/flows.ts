import type { ModelActionDefinition } from "@scfloworg/core";
import { createFlowsBetween, getCommonFlowDomains } from "../flows.js";
import { localizedTextParam, optionalBoolean, optionalDomains, optionalStringList, refParam, tagsParam } from "./params.js";
import { resolveRef, type Instance } from "./refs.js";
import { toLocalized } from "./text.js";

/** Parameters of `scflow/connect_actors`. */
export interface ConnectActorsParams {
  source: string;
  destination: string;
  domains?: string[];
  bidirectional?: boolean;
}

/** Parameters of `scflow/update_flow`. */
export interface UpdateFlowParams {
  flow: string;
  bidirectional?: boolean;
  description?: string | Record<string, string>;
  tags?: string[];
}

/** Parameters of `scflow/delete_flow`. */
export interface DeleteFlowParams {
  flow: string;
}

/** A flow as `scflow/connect_actors` returns it. */
export interface FlowSummary {
  id: string;
  domain: string;
  source: string;
  destination: string;
  bidirectional: boolean;
}

/** Connects two actors; see `scflow/connect_actors` in `docs/actions.md`. */
export const connectActorsAction: ModelActionDefinition<ConnectActorsParams, FlowSummary[]> = {
  id: "scflow/connect_actors",
  title: "Connect two actors",
  description:
    "Creates flows from a source actor to a destination actor, one per flow domain that the types of the two actors " +
    "share, and returns them. Give domains to create only some of them; each must be shared by both actors. " +
    "Set bidirectional to true so that the flows carry items in both directions; they are one-way otherwise. " +
    "When the actors share no domain and domains is omitted, no flow is created.",
  parameters: {
    type: "object",
    properties: {
      source: refParam("Id or name of the actor the flows start from."),
      destination: refParam("Id or name of the actor the flows arrive at."),
      domains: {
        type: "array",
        items: { type: "string", enum: ["physical", "information", "financial", "service"] },
        description: "Flow domains to create; every common domain when omitted.",
      },
      bidirectional: {
        type: "boolean",
        description: "Whether the flows carry items in both directions; false when omitted.",
      },
    },
    required: ["source", "destination"],
    additionalProperties: false,
  },
  async execute(access, locator, params) {
    const source = await resolveRef(access, locator, "actor", params.source, "source");
    const destination = await resolveRef(access, locator, "actor", params.destination, "destination");
    const domains = optionalDomains(params.domains, "domains");
    const bidirectional = optionalBoolean(params.bidirectional, "bidirectional");

    if (domains !== undefined) {
      const common = await getCommonFlowDomains(access, locator, { source: source.id, destination: destination.id });
      const notCommon = domains.filter((domain) => !common.includes(domain));
      if (notCommon.length > 0) {
        throw new Error(
          `parameter "domains": ${notCommon.map((domain) => `"${domain}"`).join(", ")} not shared by the two actors ` +
            `(common domains: ${common.length > 0 ? common.join(", ") : "none"})`,
        );
      }
    }

    const flows = await createFlowsBetween(access, locator, {
      source: source.id,
      destination: destination.id,
      ...(domains === undefined ? {} : { domains }),
      ...(bidirectional === undefined ? {} : { bidirectional }),
    });
    return (flows as unknown as Instance[]).map((flow) => ({
      id: flow.id,
      domain: flow.domain as string,
      source: flow.source as string,
      destination: flow.destination as string,
      bidirectional: flow.bidirectional as boolean,
    }));
  },
};

/** Updates a flow; see `scflow/update_flow` in `docs/actions.md`. */
export const updateFlowAction: ModelActionDefinition<UpdateFlowParams, FlowSummary> = {
  id: "scflow/update_flow",
  title: "Update a flow",
  description:
    "Changes the bidirectional flag, the description or the tags of a flow and returns it. Only the given properties change. " +
    "The domain, the source and the destination of a flow never change: delete the flow and connect the actors again.",
  parameters: {
    type: "object",
    properties: {
      flow: refParam("Id of the flow to update."),
      bidirectional: {
        type: "boolean",
        description: "Whether the flow carries items in both directions.",
      },
      description: localizedTextParam("New Markdown description; each given language replaces the same language, the others are kept."),
      tags: tagsParam("New tags; they replace the current ones."),
    },
    required: ["flow"],
    additionalProperties: false,
  },
  async execute(access, locator, params) {
    const flow = await resolveRef(access, locator, "flow", params.flow, "flow");
    const patch: Record<string, unknown> = {};

    const bidirectional = optionalBoolean(params.bidirectional, "bidirectional");
    if (bidirectional !== undefined) {
      patch.bidirectional = bidirectional;
    }
    if (params.description !== undefined) {
      patch.description = { set: toLocalized(params.description, "description") };
    }
    const tags = optionalStringList(params.tags, "tags");
    if (tags !== undefined) {
      patch.tags = tags;
    }
    if (Object.keys(patch).length === 0) {
      throw new Error(
        'scflow/update_flow: give at least one property to change besides "flow" (bidirectional, description, tags)',
      );
    }

    const { after } = await access.runCommand(locator, {
      kind: "update",
      schema: "flow",
      filters: { id: flow.id },
      input: patch,
    });
    const updated = after[0] as unknown as Instance;
    return {
      id: updated.id,
      domain: updated.domain as string,
      source: updated.source as string,
      destination: updated.destination as string,
      bidirectional: updated.bidirectional as boolean,
    };
  },
};

/** Deletes a flow; see `scflow/delete_flow` in `docs/actions.md`. */
export const deleteFlowAction: ModelActionDefinition<DeleteFlowParams, { id: string }> = {
  id: "scflow/delete_flow",
  title: "Delete a flow",
  description: "Deletes a flow and the items carried on it, and returns its id. A flow has no name: give its id.",
  parameters: {
    type: "object",
    properties: {
      flow: refParam("Id of the flow to delete."),
    },
    required: ["flow"],
    additionalProperties: false,
  },
  async execute(access, locator, params) {
    const flow = await resolveRef(access, locator, "flow", params.flow, "flow");
    await access.runCommand(locator, { kind: "delete", schema: "flow", filters: { id: flow.id } });
    return { id: flow.id };
  },
};

/** The actions of the lot flows and connectivity, in catalog order. */
export const FLOW_ACTIONS = [connectActorsAction, updateFlowAction, deleteFlowAction] as const;
