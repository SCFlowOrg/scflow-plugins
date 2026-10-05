import { describe, expect, test } from "bun:test";
import { boundsOf, normalizeConfig, payloads, resolveProvider, toLines, toMarkers } from "map-core";

describe("map-core", () => {
  test("provider: default, known id, custom tiles", () => {
    expect(resolveProvider(undefined).id).toBe("osm");
    expect(resolveProvider("topo").maxZoom).toBe(17);
    const custom = resolveProvider({ tiles: "https://x/{z}/{x}/{y}.png", attribution: "X" });
    expect(custom).toEqual({ id: "custom", tiles: "https://x/{z}/{x}/{y}.png", attribution: "X", maxZoom: 19 });
  });

  test("config normalisation", () => {
    const c = normalizeConfig({ center: [48.8, 2.3], zoom: 10, editable: true, moveEvent: "a/b" });
    expect(c.center).toEqual([48.8, 2.3]);
    expect(c.editable).toBe(true);
    expect(c.moveEvent).toBe("a/b");
    expect(normalizeConfig({ center: [200, 0] }).center).toBeNull();
  });

  test("markers and lines drop invalid entries", () => {
    expect(toMarkers([{ id: 1, lat: 1, lng: 2 }, { id: 2, lat: "x", lng: 0 }, { lat: 0, lng: 0 }])).toEqual([
      { id: "1", lat: 1, lng: 2 },
    ]);
    expect(toLines([{ id: "a", points: [[0, 0], [1, 1]] }, { id: "b", points: [[0, 0]] }]).map((l) => l.id)).toEqual(["a"]);
  });

  test("bounds and payloads", () => {
    expect(boundsOf([{ id: "1", lat: 1, lng: 5 }], [{ id: "l", points: [[-2, 3], [4, 0]] }])).toEqual([[-2, 0], [4, 5]]);
    expect(boundsOf([], [])).toBeNull();
    expect(payloads.move("r", 1.12345678, 2)).toEqual({ rowId: "r", lat: 1.123457, lng: 2 });
    expect(payloads.create(1, 2)).toEqual({ values: { lat: 1, lng: 2 } });
  });
});
