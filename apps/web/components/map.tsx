/**
 * Mapa sob demanda com alternativa textual.
 * O mapa do MapLibre GL só é inicializado quando o usuário solicita exibi-lo,
 * evitando carregar a biblioteca e os tiles até que seja necessário.
 * Sempre exibe uma alternativa textual com coordenadas e rótulo do local.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

/** Blocos públicos do OpenStreetMap, carregados só quando o mapa é aberto. */
const OSM_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© colaboradores do OpenStreetMap",
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

interface MapProps {
  /** Latitude do local */
  latitude: number;
  /** Longitude do local */
  longitude: number;
  /** Rótulo opcional do local (ex: cidade/UF) */
  label?: string;
  /** Chamado quando o usuário clica em um ponto do mapa */
  onPick?: (latitude: number, longitude: number) => void;
  /** Altura do mapa em CSS */
  height?: string;
}

export function Map({
  latitude,
  longitude,
  label,
  height = "300px",
  onPick,
}: MapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  // Valores atuais sem recriar o mapa a cada ponto escolhido.
  const point = useRef({ latitude, longitude, onPick });
  point.current = { latitude, longitude, onPick };
  const [showMap, setShowMap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A biblioteca só é baixada quando o usuário pede o mapa.
  const initializeMap = useCallback(async (cancelled: () => boolean) => {
    if (!containerRef.current || mapRef.current) return;
    try {
      const library = (await import("maplibre-gl")).default;
      if (cancelled() || !containerRef.current || mapRef.current) return;
      const { latitude, longitude } = point.current;
      const map = new library.Map({
        container: containerRef.current,
        style: OSM_STYLE,
        center: [longitude, latitude],
        zoom: 11,
      });
      markerRef.current = new library.Marker().setLngLat([longitude, latitude]).addTo(map);
      map.on("click", ({ lngLat }) => {
        point.current.onPick?.(Number(lngLat.lat.toFixed(5)), Number(lngLat.lng.toFixed(5)));
      });
      mapRef.current = map;
    } catch {
      setError("Não foi possível carregar o mapa.");
    }
  }, []);

  useEffect(() => {
    markerRef.current?.setLngLat([longitude, latitude]);
  }, [latitude, longitude]);

  useEffect(() => {
    let cancelled = false;
    if (showMap) {
      void initializeMap(() => cancelled);
    }
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [showMap, initializeMap]);

  return (
    <section className="mt-4 space-y-3">
      {/* Alternativa textual do mapa (sempre disponível) */}
      <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
        <p className="text-sm font-medium">Localização no mapa</p>
        <p className="text-sm">
          Latitude: {latitude.toFixed(4)}
          {` | `}
          Longitude: {longitude.toFixed(4)}
        </p>
        {label && <p className="text-sm">{label}</p>}
        <p className="text-xs text-slate-500">
          {onPick
            ? "Clique no mapa para marcar o imóvel, ou digite as coordenadas acima. "
            : ""}
          Mapa: © colaboradores do OpenStreetMap.
        </p>
      </div>

      {/* Mapa sob demanda */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowMap((prev) => !prev)}
          className="px-4 py-2 text-sm rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          disabled={error !== null}
        >
          {showMap ? "Ocultar mapa" : "Exibir mapa"}
        </button>
      </div>

      {showMap && (
        <div
          ref={containerRef}
          className="w-full rounded-md border border-slate-300"
          style={{ height }}
        />
      )}

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
