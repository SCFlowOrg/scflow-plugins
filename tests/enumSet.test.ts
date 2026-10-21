import { expect, test } from "bun:test";
import { toggleInSet } from "../plugins/core-plugin/src/enumSet";

const opts = ["physical", "information", "financial", "service"];

test("adding a value keeps the options' order and no duplicates", () => {
  expect(toggleInSet(["financial"], "physical", opts)).toEqual(["physical", "financial"]);
});

test("toggling a chosen value removes it", () => {
  expect(toggleInSet(["physical", "financial"], "physical", opts)).toEqual(["financial"]);
});
