import { SCALAR_TYPES, SCHEMA_LIST } from "./schemas.generated.js";
export { createActor } from "./actors.js";
export { createFlow, getCommonFlowDomains, setFlowItem } from "./flows.js";
export { ACTIONS } from "./actions/index.js";
/**
 * The SCFLOW scalar types and schemas, compiled from the manifest `module.yaml`.
 * Structurally a `SchemaPackage` of core-plugin, without importing it.
 */
export const SCHEMAS = {
    scalar_types: SCALAR_TYPES,
    schemas: SCHEMA_LIST,
};
//# sourceMappingURL=index.js.map