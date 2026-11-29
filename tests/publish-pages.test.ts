import { describe, expect, test } from "bun:test";
import { buildRegistry, minimumVersion, sourceVersion } from "../scripts/publish-pages";

describe("publish-pages", () => {
  test("minimumVersion keeps the lowest version of a range", () => {
    expect(minimumVersion("^0.2.18")).toBe("0.2.18");
    expect(minimumVersion("0.2.0-next.3")).toBe("0.2.0-next.3");
    expect(() => minimumVersion("latest")).toThrow();
  });

  test("sourceVersion reads the PluginDefinition version", () => {
    expect(sourceVersion(`const plugin = {\n  id: "scflow",\n  version: "0.1.3",\n};`)).toBe("0.1.3");
    expect(sourceVersion(`const x = 1;`)).toBeUndefined();
  });

  test("buildRegistry points every entry at the release folder", () => {
    const registry = buildRegistry(
      { name: { en: "SCFlow plugins" }, plugins: [{ id: "scflow", name: { en: "SCFLOW model", fr: "Modèle SCFLOW" } }] },
      "0.1.3",
      "0.2.18",
    );
    expect(registry.version).toBe(1);
    expect(registry.plugins[0]).toMatchObject({
      id: "scflow",
      version: "0.1.3",
      minPluginApi: "0.2.18",
      entry: "v0.1.3/scflow/index.js",
    });
    expect(registry.plugins[0]).not.toHaveProperty("description");
  });
});
