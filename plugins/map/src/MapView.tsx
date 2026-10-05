/**
 * The `map` view engine component: Leaflet mounted in a div (plain DOM, no
 * react-leaflet). Data comes from the config's sources, gestures leave as
 * the config's events — the engine never changes state itself.
 */
import { useEffect, useRef } from "react";
import L from "leaflet";
import type { PluginContext, ViewEngineProps } from "@app/kernel/plugin-api";
import { boundsOf, normalizeConfig, payloads, toLines, toMarkers, type MapViewState } from "map-core";
import { resolveSource } from "./sources";

export const viewStates = new Map<string, MapViewState>();
const live = new Map<string, L.Map>();

export function captureState(tabId: string): MapViewState | undefined {
  const map = live.get(tabId);
  if (!map) return viewStates.get(tabId);
  const c = map.getCenter();
  return { center: [c.lat, c.lng], zoom: map.getZoom() };
}

const markerIcon = (color: string, selected: boolean) =>
  L.divIcon({
    className: "map-engine-marker",
    html: `<span style="background:${color};${selected ? "outline:3px solid hsl(var(--ring, 220 90% 56%));" : ""}"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

export function createMapView(ctx: PluginContext) {
  return function MapView({ config: rawConfig, context, bindings }: ViewEngineProps<unknown>) {
    const host = useRef<HTMLDivElement>(null);

    useEffect(() => {
      const el = host.current;
      if (!el) return;
      const config = normalizeConfig(rawConfig);
      const params = context.params ?? {};
      const emit = (name: string | undefined, payload: object) => {
        if (name) ctx.emit(name, { ...params, ...payload, context }, { origin: "ui" });
      };

      const map = L.map(el, { zoomControl: true, attributionControl: true });
      live.set(context.tabId, map);
      L.tileLayer(config.provider.tiles, {
        attribution: config.provider.attribution,
        maxZoom: config.provider.maxZoom,
      }).addTo(map);

      const markerLayer = L.layerGroup().addTo(map);
      const lineLayer = L.layerGroup().addTo(map);
      let selected: string | null = null;
      let creating = false;
      let fitted = false;

      const saved = viewStates.get(context.tabId);
      if (saved) {
        map.setView(saved.center, saved.zoom);
        fitted = true;
      } else if (config.center) {
        map.setView(config.center, config.zoom);
        fitted = true;
      } else {
        map.setView([20, 0], config.zoom);
      }

      const markers = resolveSource(config.markers, bindings, context);
      const lines = resolveSource(config.lines, bindings, context);

      const render = () => {
        const ms = toMarkers(markers.get());
        const ls = toLines(lines.get());
        lineLayer.clearLayers();
        for (const line of ls) {
          const pl = L.polyline(line.points, { color: line.color ?? "#2563eb", weight: line.width ?? 4 });
          if (line.label) pl.bindTooltip(line.label);
          pl.on("click", () => emit(config.selectEvent, payloads.select(line.id)));
          pl.addTo(lineLayer);
        }
        markerLayer.clearLayers();
        for (const m of ms) {
          const mk = L.marker([m.lat, m.lng], {
            icon: markerIcon(m.color ?? "#dc2626", m.id === selected),
            draggable: config.editable && Boolean(config.moveEvent),
            title: m.label ?? "",
          });
          if (m.label) mk.bindTooltip(m.label, { direction: "top", offset: [0, -8] });
          mk.on("click", () => {
            selected = m.id;
            emit(config.selectEvent, payloads.select(m.id));
            render();
          });
          mk.on("dragend", () => {
            const p = mk.getLatLng();
            emit(config.moveEvent, payloads.move(m.id, p.lat, p.lng));
          });
          mk.addTo(markerLayer);
        }
        if (!fitted) {
          const b = boundsOf(ms, ls);
          if (b) {
            map.fitBounds(b, { padding: [32, 32], maxZoom: 15 });
            fitted = true;
          }
        }
      };

      // Create mode: a toggle button, then one click on the map adds a point.
      if (config.editable && config.createEvent) {
        const Toggle = L.Control.extend({
          onAdd() {
            const btn = L.DomUtil.create("button", "map-engine-create");
            btn.type = "button";
            btn.textContent = "+";
            btn.title = ctx.i18n.t("create");
            btn.setAttribute("aria-label", ctx.i18n.t("create"));
            L.DomEvent.disableClickPropagation(btn);
            btn.onclick = () => {
              creating = !creating;
              btn.classList.toggle("active", creating);
              el.style.cursor = creating ? "crosshair" : "";
            };
            return btn;
          },
        });
        new Toggle({ position: "topleft" }).addTo(map);
        map.on("click", (e: L.LeafletMouseEvent) => {
          if (!creating) return;
          emit(config.createEvent, payloads.create(e.latlng.lat, e.latlng.lng));
        });
      }

      const offs = [markers.subscribe(render), lines.subscribe(render)];
      render();
      // The tab may be laid out after mount: recompute the size once visible.
      const ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(el);

      return () => {
        const state = captureState(context.tabId);
        if (state) viewStates.set(context.tabId, state);
        offs.forEach((off) => off());
        ro.disconnect();
        live.delete(context.tabId);
        map.remove();
      };
    }, [rawConfig, context.tabId, bindings]);

    return <div ref={host} className="map-engine" style={{ width: "100%", height: "100%", minHeight: 240 }} />;
  };
}
