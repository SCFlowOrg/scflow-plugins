import { expect, test } from "bun:test";
import { layoutContainer } from "../packages/scflow-graph-core/containerFlow";

const at = (layout: ReturnType<typeof layoutContainer>, id: string) => layout.positions.get(id)!;

test("what comes in is at the entry, what goes out at the exit, the transformation between them", () => {
  const layout = layoutContainer(
    [{ id: "in", inbound: true }, { id: "make" }, { id: "out", outbound: true }],
    [{ source: "in", target: "make" }, { source: "make", target: "out" }],
  );
  expect([at(layout, "in").x, at(layout, "make").x, at(layout, "out").x]).toEqual([60, 240, 420]);
  expect(layout.width).toBe(3 * 120 + 2 * 60 + 120);
  expect(layout.height).toBe(60 + 120);
});

test("an item that only goes out, linked to nothing, takes the last column, after the ones that come in", () => {
  const layout = layoutContainer([{ id: "a", inbound: true }, { id: "b", inbound: true }, { id: "z", outbound: true }, { id: "y", outbound: true }], []);
  expect(at(layout, "a").x).toBe(60);
  expect(at(layout, "b").x).toBe(60);
  expect([at(layout, "z").x, at(layout, "y").x]).toEqual([240, 240]);
  expect(layout.height).toBe(2 * 60 + 60 + 120);
});

test("the columns run the other way when the graph flows right to left", () => {
  const layout = layoutContainer([{ id: "in", inbound: true }, { id: "out", outbound: true }], [], true);
  expect(at(layout, "in").x).toBeGreaterThan(at(layout, "out").x);
});

test("a shorter column is spread over the height of the tallest, and the nodes of a column are ordered by their links", () => {
  const layout = layoutContainer(
    [{ id: "i1", inbound: true }, { id: "i2", inbound: true }, { id: "i3", inbound: true }, { id: "m" }],
    [{ source: "i3", target: "m" }],
  );
  // m is fed by the third item: it goes to the middle of the column of its own, whose height is that of three.
  expect(at(layout, "m").y).toBe(at(layout, "i2").y);
  expect(at(layout, "m").x).toBe(240);
});
