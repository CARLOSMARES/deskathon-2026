import { useEffect, useMemo, useRef, useState } from "react";

let googleMapsScriptPromise = null;

function loadGoogleMapsApi(apiKey) {
  if (!apiKey) return Promise.reject(new Error("Missing Google Maps API key"));
  if (typeof window !== "undefined" && window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }
  if (googleMapsScriptPromise) {
    return googleMapsScriptPromise;
  }

  googleMapsScriptPromise = new Promise((resolve, reject) => {
    window.gm_authFailure = () => {
      reject(new Error("Google Maps auth failure"));
    };

    const existing = document.querySelector('script[data-vozmaps-gmaps="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.google.maps));
      existing.addEventListener("error", () => reject(new Error("Google Maps load error")));
      return;
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&language=es`;
    script.async = true;
    script.defer = true;
    script.dataset.vozmapsGmaps = "1";
    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        reject(new Error("Google Maps unavailable"));
      }
    };
    script.onerror = () => reject(new Error("Google Maps script error"));
    document.head.appendChild(script);
  });

  return googleMapsScriptPromise;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Mapa interactivo integrado con Google Maps JS API acorde a la ubicación actual (`origin`),
 * los lugares encontrados (`places`) y la ruta trazada paso a paso (`activeRoute`).
 */
export default function InteractiveMap({
  origin,
  places,
  selectedPlaceId,
  onSelectPlace,
  onStartRoute,
  activeRoute = null,
  isNavigating = false,
  googleMapsApiKey = "",
}) {
  const [zoom, setZoom] = useState(1);
  const [mapsStatus, setMapsStatus] = useState("idle"); // "idle" | "ready" | "fallback"

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const userMarkerRef = useRef(null);
  const placeMarkersRef = useRef(new Map());
  const routeCasingRef = useRef(null);
  const routeLineRef = useRef(null);
  const infoWindowRef = useRef(null);
  const onSelectRef = useRef(onSelectPlace);
  onSelectRef.current = onSelectPlace;

  // Inicializar Google Maps cuando hay API key
  useEffect(() => {
    if (!googleMapsApiKey) {
      setMapsStatus("fallback");
      return;
    }

    let cancelled = false;
    loadGoogleMapsApi(googleMapsApiKey)
      .then((maps) => {
        if (cancelled || !mapContainerRef.current) return;

        if (!mapInstanceRef.current) {
          mapInstanceRef.current = new maps.Map(mapContainerRef.current, {
            center: { lat: origin.lat, lng: origin.lng },
            zoom: 15,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true,
          });
          infoWindowRef.current = new maps.InfoWindow();
        }
        setMapsStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setMapsStatus("fallback");
      });

    return () => {
      cancelled = true;
    };
  }, [googleMapsApiKey, origin.lat, origin.lng]);

  // Marcador del usuario y pines de lugares
  useEffect(() => {
    if (mapsStatus !== "ready" || !mapInstanceRef.current || !window.google?.maps) return;

    const maps = window.google.maps;
    const map = mapInstanceRef.current;
    const originLatLng = { lat: origin.lat, lng: origin.lng };

    if (!userMarkerRef.current) {
      userMarkerRef.current = new maps.Marker({
        position: originLatLng,
        map,
        title: origin.label || "Tu ubicación",
        zIndex: 999,
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: "#2563eb",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      });
    } else {
      userMarkerRef.current.setPosition(originLatLng);
    }

    placeMarkersRef.current.forEach((marker) => marker.setMap(null));
    placeMarkersRef.current.clear();

    const bounds = new maps.LatLngBounds();
    bounds.extend(originLatLng);

    places.forEach((place, index) => {
      const pos = { lat: place.lat, lng: place.lng };
      bounds.extend(pos);

      const marker = new maps.Marker({
        position: pos,
        map,
        title: place.name,
        label: {
          text: String(index + 1),
          color: "#ffffff",
          fontWeight: "700",
        },
      });

      marker.addListener("click", () => {
        if (onSelectRef.current) onSelectRef.current(place.id);
      });

      placeMarkersRef.current.set(place.id, marker);
    });

    if (isNavigating) {
      map.panTo(originLatLng);
    } else if (!activeRoute?.path?.length) {
      if (places.length > 0) {
        map.fitBounds(bounds, 55);
      } else {
        map.setCenter(originLatLng);
        map.setZoom(15);
      }
    }
  }, [mapsStatus, origin.lat, origin.lng, origin.label, places, activeRoute, isNavigating]);

  // Dibujar ruta trazada en Google Maps (polilínea estilo Google Maps)
  useEffect(() => {
    if (mapsStatus !== "ready" || !mapInstanceRef.current || !window.google?.maps) return;

    const maps = window.google.maps;
    const map = mapInstanceRef.current;

    if (routeCasingRef.current) {
      routeCasingRef.current.setMap(null);
      routeCasingRef.current = null;
    }
    if (routeLineRef.current) {
      routeLineRef.current.setMap(null);
      routeLineRef.current = null;
    }

    const path = activeRoute?.path;
    if (!path || path.length < 2) return;

    routeCasingRef.current = new maps.Polyline({
      path,
      geodesic: true,
      strokeColor: "#1e3a8a",
      strokeOpacity: 0.9,
      strokeWeight: 8,
      zIndex: 50,
      map,
    });

    routeLineRef.current = new maps.Polyline({
      path,
      geodesic: true,
      strokeColor: "#3b82f6",
      strokeOpacity: 1,
      strokeWeight: 5,
      zIndex: 51,
      map,
    });

    if (!isNavigating) {
      const routeBounds = new maps.LatLngBounds();
      path.forEach((pt) => routeBounds.extend(pt));
      map.fitBounds(routeBounds, 60);
    }
  }, [mapsStatus, activeRoute, isNavigating]);

  // InfoWindow del lugar seleccionado
  useEffect(() => {
    if (mapsStatus !== "ready" || !mapInstanceRef.current || !infoWindowRef.current) return;

    const marker = placeMarkersRef.current.get(selectedPlaceId);
    const place = places.find((p) => p.id === selectedPlaceId);
    if (!marker || !place || isNavigating) {
      infoWindowRef.current.close();
      return;
    }

    infoWindowRef.current.setContent(
      `<div style="font-family:Inter,sans-serif;max-width:220px;line-height:1.4;">
        <strong style="font-size:14px;">${escapeHtml(place.name)}</strong><br/>
        <span style="color:#475569;font-size:12px;">${escapeHtml(place.address)}</span><br/>
        <span style="color:#1e293b;font-size:12px;">📍 ${place.distance_m} m (${place.walk_minutes} min)</span>
      </div>`,
    );
    infoWindowRef.current.open({ anchor: marker, map: mapInstanceRef.current });
  }, [mapsStatus, places, selectedPlaceId, isNavigating]);

  const projectPoint = useMemo(() => {
    const baseSpanDeg = 0.0052 / zoom;
    return (lat, lng) => {
      const dx = (lng - origin.lng) / baseSpanDeg;
      const dy = -(lat - origin.lat) / baseSpanDeg;
      return {
        xPct: Math.min(92, Math.max(8, 50 + dx * 40)),
        yPct: Math.min(90, Math.max(10, 50 + dy * 40)),
      };
    };
  }, [origin.lat, origin.lng, zoom]);

  const plottedPlaces = useMemo(
    () => places.map((place) => ({ ...place, ...projectPoint(place.lat, place.lng) })),
    [places, projectPoint],
  );

  const svgRoutePoints = useMemo(() => {
    if (!activeRoute?.path?.length) return "";
    return activeRoute.path
      .map((pt) => {
        const { xPct, yPct } = projectPoint(pt.lat, pt.lng);
        return `${(xPct / 100) * 400},${(yPct / 100) * 320}`;
      })
      .join(" ");
  }, [activeRoute, projectPoint]);

  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || null;

  function handleRecenterGoogleMap() {
    if (mapsStatus === "ready" && mapInstanceRef.current) {
      mapInstanceRef.current.panTo({ lat: origin.lat, lng: origin.lng });
      mapInstanceRef.current.setZoom(isNavigating ? 17 : 15);
    } else {
      setZoom(1);
    }
  }

  return (
    <div className="map-panel">
      <div className="map-panel__header">
        <div>
          <h3>{mapsStatus === "ready" ? "Google Maps en vivo" : "Mapa cercano"}</h3>
          <span className="map-panel__subtitle">
            {origin.label} · {places.length} {places.length === 1 ? "lugar" : "lugares"}
          </span>
        </div>
        <div className="map-controls" aria-label="Controles del mapa">
          {mapsStatus !== "ready" ? (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.3).toFixed(2))))}
                aria-label="Acercar mapa"
                title="Acercar"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.3).toFixed(2))))}
                aria-label="Alejar mapa"
                title="Alejar"
              >
                −
              </button>
            </>
          ) : null}
          <button type="button" onClick={handleRecenterGoogleMap} title="Centrar en tu ubicación">
            Mi punto
          </button>
        </div>
      </div>

      {/* Contenedor de Google Maps JS API */}
      <div
        ref={mapContainerRef}
        className={`gmap-container ${mapsStatus === "ready" ? "is-visible" : "is-hidden"}`}
        aria-label="Mapa de Google Maps con lugares cercanos y ruta"
      />

      {/* Respaldo SVG cuando no hay Google Maps JS */}
      {mapsStatus !== "ready" ? (
        <div className="map-canvas" role="region" aria-label="Mapa visual de lugares cercanos">
          <svg className="map-grid" viewBox="0 0 400 320" preserveAspectRatio="none" aria-hidden="true">
            <rect width="400" height="320" fill="#eef4fb" />
            <path d="M0 80 H400 M0 160 H400 M0 240 H400" stroke="#dbe7f5" strokeWidth="6" />
            <path d="M100 0 V320 M200 0 V320 M300 0 V320" stroke="#dbe7f5" strokeWidth="6" />
            <path d="M0 290 L400 40" stroke="#e2ecf8" strokeWidth="8" />
            <circle cx="200" cy="160" r={54 * zoom} fill="none" stroke="#93c5fd" strokeDasharray="5 5" />
            <circle cx="200" cy="160" r={108 * zoom} fill="none" stroke="#bfdbfe" strokeDasharray="5 5" />
            {svgRoutePoints ? (
              <>
                <polyline
                  points={svgRoutePoints}
                  fill="none"
                  stroke="#1e3a8a"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={svgRoutePoints}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            ) : null}
          </svg>

          <div className="map-scale-label">Radio aprox. {Math.round(500 / zoom)} m</div>

          <div className="user-pin" style={{ left: "50%", top: "50%" }} title="Tu ubicación">
            <span className="user-pin__pulse" />
            <span className="user-pin__dot" />
            <span className="user-pin__tag">Tú</span>
          </div>

          {plottedPlaces.map((place) => {
            const isSelected = place.id === selectedPlaceId;
            return (
              <button
                key={place.id}
                type="button"
                className={`place-pin ${isSelected ? "is-selected" : ""}`}
                style={{
                  left: `${place.xPct}%`,
                  top: `${place.yPct}%`,
                  "--pin-color": place.category_color || "#2563eb",
                }}
                onClick={() => onSelectPlace(place.id)}
                aria-label={`${place.name}, a ${place.distance_m} metros`}
              >
                <span className="place-pin__bubble">{place.category_icon || "📍"}</span>
                <span className="place-pin__label">{place.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {selectedPlace ? (
        <div className="map-selected-bar">
          <div>
            <strong>{selectedPlace.name}</strong> · {selectedPlace.distance_m} m ({selectedPlace.walk_minutes} min)
          </div>
          {onStartRoute ? (
            <button type="button" className="btn-link-action" onClick={() => onStartRoute(selectedPlace)}>
              🧭 Trazar ruta aquí
            </button>
          ) : null}
        </div>
      ) : (
        <div className="map-selected-bar is-muted">
          Toca cualquier pin del mapa o una tarjeta para trazar la ruta.
        </div>
      )}
    </div>
  );
}
