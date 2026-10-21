import { expect, test } from "bun:test";
import { automaticLayout } from "../packages/scflow-graph-core/layout";

test("automatic layout separates disconnected actor nodes", () => {
  const nodes = ["a", "b", "c"].map((id) => ({ id, width: 120, height: 60 }));
  const positions = automaticLayout(nodes, []);
  expect(positions).toHaveLength(3);
  for (let i = 1; i < positions.length; i++) {
    const current = positions[i];
    const previous = positions[i - 1];
    if (!current || !previous) throw new Error("Missing placement");
    expect(Math.abs(current.position.y - previous.position.y)).toBeGreaterThanOrEqual(60);
  }
});

test("automatic layout places a source before its target", () => {
  const positions = automaticLayout(
    ["a", "b"].map((id) => ({ id, width: 120, height: 60 })),
    [{ source: "a", target: "b" }],
  );
  const a = positions.find((node) => node.id === "a");
  const b = positions.find((node) => node.id === "b");
  if (!a || !b) throw new Error("Missing placement");
  expect(b.position.x - a.position.x).toBeGreaterThanOrEqual(120);
  expect(automaticLayout([], [])).toEqual([]);
});