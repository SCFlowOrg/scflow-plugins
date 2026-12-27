import { expect, test } from "bun:test";
import { freeRevealed } from "scflow-graph-core";

const node = (id: string, x: number, y: number, parentId?: string) =>
  ({ id, kind: "actor", label: id, x, y, ...(parentId ? { parentId } : {}) }) as never;

test("what comes back over nothing keeps its place, and what was visible never moves", () => {
  expect(freeRevealed([node("a", 0, 0)], [node("a", 0, 0), node("b", 400, 0)])).toEqual([]);
});

test("what comes back over a visible node goes down to the first free place", () => {
  const moves = freeRevealed([node("a", 0, 0)], [node("a", 0, 0), node("b", 0, 0)]);
  expect(moves).toEqual([{ id: "b", position: { x: 0, y: 60 } }]);
});
