import { expect, test } from "bun:test";
import ui from "../plugins/scflow/ui.json";

/** Every `core-plugin:tag_set` entry of the interface, with its path. */
function tagFields(node: unknown, path = ""): Array<{ path: string; sources: Array<{ schema: string; key: string }> }> {
  if (!node || typeof node !== "object") return [];
  const entry = node as { type?: string; config?: { sources?: Array<{ schema: string; key: string }> } };
  const own = entry.type === "core-plugin:tag_set" ? [{ path, sources: entry.config?.sources ?? [] }] : [];
  return [...own, ...Object.entries(node).flatMap(([key, value]) => tagFields(value, `${path}/${key}`))];
}

test("every tag field suggests the tags written in the tag styles", () => {
  const fields = tagFields(ui);
  expect(fields.length).toBeGreaterThan(0);
  for (const { path, sources } of fields) {
    expect({ path, styles: sources.filter((s) => s.schema.startsWith("tag_")).map((s) => `${s.schema}.${s.key}`) })
      .toEqual({ path, styles: ["tag_node_style.tag", "tag_edge_style.tag"] });
  }
});
