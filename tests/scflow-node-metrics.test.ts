import { expect, test } from "bun:test";
import { DEFAULT_LANE_HEIGHT, DEFAULT_LANE_WIDTH, HORIZONTAL_LANE_LENGTH, LANE_HEADER, matchesNodeMetrics, NODE_GAP, NODE_SIZE, NODE_STEP } from "../packages/scflow-graph-core/placement";

test("a node holding nothing is 120 by 60 and two nodes are 60 apart, edge to edge", () => {
  expect(NODE_SIZE).toEqual({ width: 120, height: 60 });
  expect(NODE_GAP).toBe(60);
  expect(NODE_STEP).toEqual({ x: 180, y: 120 });
});

test("the default lanes follow the step, the margin and the header, rounded up to the grid", () => {
  const up = (value: number) => Math.ceil(value / 20) * 20;
  expect(DEFAULT_LANE_WIDTH).toBe(up(2 * NODE_GAP + NODE_STEP.x + NODE_SIZE.width));
  expect(DEFAULT_LANE_HEIGHT).toBe(up(LANE_HEADER + 2 * NODE_GAP + NODE_STEP.y + NODE_SIZE.height));
  expect(HORIZONTAL_LANE_LENGTH).toBe(up(LANE_HEADER + 2 * NODE_GAP + 2 * NODE_STEP.x + NODE_SIZE.width));
});

test("the size and the gap of the framework are checked against the package's", () => {
  expect(matchesNodeMetrics({ width: 120, height: 60, gap: 60 })).toBe(true);
  expect(matchesNodeMetrics({ width: 120, height: 60, gap: 40 })).toBe(false);
  expect(matchesNodeMetrics({ width: 132, height: 40, gap: 60 })).toBe(false);
});
