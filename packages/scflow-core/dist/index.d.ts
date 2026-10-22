export { createActor } from "./actors.js";
export type { CreateActorInput } from "./actors.js";
export { createFlowsBetween, getCommonFlowDomains } from "./flows.js";
export type { CreateFlowsBetweenInput } from "./flows.js";
/**
 * The SCFLOW scalar types and schemas, compiled from `schemas.yaml`.
 * Structurally a `SchemaPackage` of core-plugin, without importing it.
 */
export declare const SCHEMAS: {
    scalar_types: Record<string, unknown>[];
    schemas: Record<string, unknown>[];
};
