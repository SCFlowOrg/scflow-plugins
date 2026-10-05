/**
 * Pure logic of the `map` view engine: data shapes, config normalisation,
 * bounds and event payloads. No kernel, no React, no map library.
 */

export type LatLng = [number, number];

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  color?: string;
}

export interface MapLine {
  id: string;
  points: LatLng[];
  label?: string;
  color?: string;
  width?: number;
}

export interface TileProvider {
  id: string;
  /** Tile URL template, e.g. https://tile.openstreetmap.org/{z}/{x}/{y}.png */
  tiles: string;
  attribution: string;
  maxZoom: number;
}

export interface MapConfig {
  provider: TileProvider;
  center: LatLng | null;
  zoom: number;
  markers: unknown;
  lines: unknown;
  editable: boolean;
  moveEvent?: string;
  createEvent?: string;
  selectEvent?: string;
  lineEditEvent?: string;
}

export const PROVIDERS: Record<string, Omit<TileProvider, "id">> = {
  osm: {
    tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  "osm-fr": {
    tiles: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap France | &copy; OpenStreetMap contributors",
    maxZoom: 20,
  },
  topo: {
    tiles: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap",
    maxZoom: 17,
  },
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isLatLng = (v: unknown): v is LatLng =>
  Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180;

/** Resolve `provider` (string id or object) to a complete tile provider. */
export function resolveProvider(input: unknown): TileProvider {
  const raw = (typeof input === "string" ? { id: input } : (input ?? {})) as Partial<TileProvider>;
  const id = raw.id ?? (raw.tiles ? "custom" : "osm");
  const base = PROVIDERS[id] ?? PROVIDERS.osm!;
  return {
    id,
    tiles: raw.tiles ?? base.tiles,
    attribution: raw.attribution ?? base.attribution,
    maxZoom: isNum(raw.maxZoom) ? raw.maxZoom : base.maxZoom,
  };
}

export function normalizeConfig(input: unknown): MapConfig {
  const c = (input ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    provider: resolveProvider(c.provider),
    center: isLatLng(c.center) ? c.center : null,
    zoom: isNum(c.zoom) ? c.zoom : 2,
    markers: c.markers,
    lines: c.lines,
    editable: c.editable === true,
    moveEvent: str(c.moveEvent),
    createEvent: str(c.createEvent),
    selectEvent: str(c.selectEvent),
    lineEditEvent: str(c.lineEditEvent),
  };
}

/** Keep only valid markers (id + coordinates in range). */
export function toMarkers(value: unknown): MapMarker[] {
  if (!Array.isArray(value)) return [];
  const out: MapMarker[] = [];
  for (const v of value) {
    const r = v as Record<string, unknown>;
    if (r?.id === undefined || !isLatLng([r.lat, r.lng])) continue;
    out.push({
      id: String(r.id),
      lat: r.lat as number,
      lng: r.lng as number,
      ...(typeof r.label === "string" ? { label: r.label } : {}),
      ...(typeof r.color === "string" ? { color: r.color } : {}),
    });
  }
  return out;
}

/** Keep only valid lines (id + at least two valid points). */
export function toLines(value: unknown): MapLine[] {
  if (!Array.isArray(value)) return [];
  const out: MapLine[] = [];
  for (const v of value) {
    const r = v as Record<string, unknown>;
    const points = Array.isArray(r?.points) ? (r.points as unknown[]).filter(isLatLng) : [];
    if (r?.id === undefined || points.length < 2) continue;
    out.push({
      id: String(r.id),
      points,
      ...(typeof r.label === "string" ? { label: r.label } : {}),
      ...(typeof r.color === "string" ? { color: r.color } : {}),
      ...(isNum(r.width) ? { width: r.width } : {}),
    });
  }
  return out;
}

/** South-west / north-east corners enclosing every marker and line point. */
export function boundsOf(markers: MapMarker[], lines: MapLine[]): [LatLng, LatLng] | null {
  const pts: LatLng[] = [...markers.map((m) => [m.lat, m.lng] as LatLng), ...lines.flatMap((l) => l.points)];
  if (pts.length === 0) return null;
  let [s, w] = pts[0]!;
  let [n, e] = pts[0]!;
  for (const [lat, lng] of pts) {
    s = Math.min(s, lat); n = Math.max(n, lat);
    w = Math.min(w, lng); e = Math.max(e, lng);
  }
  return [[s, w], [n, e]];
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;

export const payloads = {
  move: (rowId: string, lat: number, lng: number) => ({ rowId, lat: round(lat), lng: round(lng) }),
  create: (lat: number, lng: number) => ({ values: { lat: round(lat), lng: round(lng) } }),
  select: (rowId: string | null) => ({ rowId }),
  lineEdit: (rowId: string, points: LatLng[]) => ({ rowId, points: points.map(([a, b]) => [round(a), round(b)] as LatLng) }),
};

/** Presentation state of one tab, stored by the view-state service. */
export interface MapViewState {
  center: LatLng;
  zoom: number;
}
