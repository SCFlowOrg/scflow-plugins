/**
 * Test helper for business packages: an open document with the given schemas,
 * reached through the same filtered `MclAccess` the plugin hands out.
 */
import { type CoreRuntime } from "./index.js";
import type { SchemaPackage } from "./types.js";
export declare function createTestDocument(schemas: SchemaPackage | Record<string, unknown>[]): Promise<{
    runtime: CoreRuntime;
    mcl: CoreRuntime["mcl"];
    locator: string;
    docId: string;
}>;
