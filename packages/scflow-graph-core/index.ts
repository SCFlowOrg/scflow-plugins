/**
 * Graph views of an SCFLOW model: schemas only for now. Projection and
 * editing functions (taking an injected MclAccess) come with the scflow UI.
 * Register after `@scfloworg/scflow-core`, whose schemas these reference.
 */
import schemasYaml from "./schemas.yaml";

export const GRAPH_SCHEMAS = schemasYaml as {
  scalar_types: Record<string, unknown>[];
  schemas: Record<string, unknown>[];
};
