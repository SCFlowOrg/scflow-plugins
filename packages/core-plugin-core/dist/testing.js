/**
 * Test helper for business packages: an open document with the given schemas,
 * reached through the same filtered `MclAccess` the plugin hands out.
 */
import { createCoreRuntime } from "./index.js";
let counter = 0;
export async function createTestDocument(schemas) {
    counter += 1;
    const runtime = createCoreRuntime({ area: `test${counter}` });
    await runtime.init();
    await runtime.registerSchemas("test", schemas);
    const docId = `doc${counter}`;
    const locator = await runtime.createDocument(docId);
    return { runtime, mcl: runtime.mcl, locator, docId };
}
//# sourceMappingURL=testing.js.map