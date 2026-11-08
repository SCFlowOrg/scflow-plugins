import type { ModuleDefinition } from "document-runtime-core";
// @ts-expect-error the bundle of a module is published with no declaration
import bundle from "../scflow-core/dist/module.js";

/** The module scflow:core, with the code of its actions. */
export const SCFLOW_MODULE = bundle as ModuleDefinition;
