import type { Resolvers } from "./resolvers.js";
import type { PersistenceInterface, TransientValue } from "./types.js";
/**
 * Creates, for every extension schema of the model in `resolvers`, the instance
 * it lacks for each stored instance of the schema it extends or of a schema
 * extending that one, with the default value of each property it adds. What an
 * upgrade adding an extension to a populated dataset does, see the part
 * `model_upgrade` of the document `model`; an instance that already has its
 * extension instance is left as it is. Returns the number of instances created.
 */
export declare function ensureExtensionInstances(impl: PersistenceInterface, rest: string, resolvers: Resolvers, datasetValue: TransientValue): Promise<number>;
//# sourceMappingURL=extensionUpgrade.d.ts.map