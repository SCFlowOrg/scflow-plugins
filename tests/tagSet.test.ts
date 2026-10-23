import { describe, expect, test } from "bun:test";
import { addTags, normalizeTag, removeTag, suggestTags } from "../plugins/core-plugin/src/tagValue";

describe("tag_set", () => {
  test("normalises tags", () => {
    expect(normalizeTag("  #cold chain ")).toBe("cold-chain");
  });
  test("adds comma separated tags without duplicates", () => {
    expect(addTags(["a"], "b, a,,c")).toEqual(["a", "b", "c"]);
  });
  test("removes a tag", () => {
    expect(removeTag(["a", "b"], "a")).toEqual(["b"]);
  });
  test("suggests known tags not yet chosen, prefix matches first", () => {
    expect(suggestTags(["tier-1", "cold", "scold", "hot"], ["hot"], "co")).toEqual(["cold", "scold"]);
  });
});
