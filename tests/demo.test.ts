/**
 * Unit tests run without the application: pure helpers only.
 * `bun test tests/`
 */
import { expect, test } from "bun:test";
import { findItem, nextId } from "../plugins/demo/src/env";
import { initialDemoState, type DemoState } from "../plugins/demo/src/types";

const state: DemoState = {
  items: [
    { id: "a", label: "First", priority: "normal", done: false },
    { id: "b", label: "Second", priority: "high", done: true },
  ],
  selectedId: "b",
};

test("findItem returns the selected item", () => {
  expect(findItem(state, state.selectedId)?.label).toBe("Second");
});

test("findItem tolerates an empty selection", () => {
  expect(findItem(state, null)).toBeNull();
  expect(findItem(initialDemoState, "a")).toBeNull();
});

test("nextId is unique", () => {
  expect(nextId(state)).not.toBe(nextId(state));
});
