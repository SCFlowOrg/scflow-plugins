import { expect, test } from "bun:test";
import { crossings, orderStacks } from "../packages/scflow-graph-core/stackOrder";

const level = new Map([["a", 0], ["b", 0], ["c", 0], ["x", 1], ["y", 1], ["z", 1]]);

test("a stack follows the order of its neighbours, which removes the crossings of reversed links", () => {
  const stacks = new Map([["0", ["a", "b", "c"]], ["1", ["x", "y", "z"]]]);
  const links = [{ source: "a", target: "z" }, { source: "b", target: "y" }, { source: "c", target: "x" }];
  expect(crossings(stacks, links)).toBe(3);
  const ordered = orderStacks(stacks, level, links);
  expect(ordered.get("1")).toEqual(["z", "y", "x"]);
  expect(crossings(ordered, links)).toBe(0);
});

test("nodes with no neighbour and ties keep the order of creation", () => {
  const stacks = new Map([["0", ["a", "b", "c"]], ["1", ["x", "y", "z"]]]);
  expect(orderStacks(stacks, level, []).get("1")).toEqual(["x", "y", "z"]);
  const fan = [{ source: "a", target: "x" }, { source: "a", target: "y" }, { source: "a", target: "z" }];
  expect(orderStacks(stacks, level, fan).get("1")).toEqual(["x", "y", "z"]);
});

test("a link to the node of a neighbouring lane is followed too, a stack of one node stays put", () => {
  const stacks = new Map([["0", ["a", "b"]], ["1", ["x", "y"]], ["2", ["z"]]]);
  const levels = new Map([["a", 0], ["b", 0], ["x", 1], ["y", 1], ["z", 2]]);
  const links = [{ source: "a", target: "y" }, { source: "b", target: "x" }, { source: "x", target: "z" }];
  const ordered = orderStacks(stacks, levels, links);
  expect(ordered.get("2")).toEqual(["z"]);
  expect(crossings(ordered, links)).toBe(0);
});
