import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { t } from "../i18n.js";
import "leaflet/dist/leaflet.css";

let googleMapsScriptPromise = null;

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1b2434" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1b2434" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#22303f" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#7c8ba1" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b3a4d" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1b2434" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#cbd5e1" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#26384a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0f2136" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#5b7ea4" }] },
];

const LIGHT_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LIGHT_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function loadGoogleMapsApi(apiKey, language) {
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
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&language=${language}`;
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

function placePopupHtml(place) {
  return `<div style="font-family:Inter,sans-serif;max-width:220px;line-height:1.4;">
    <strong style="font-size:14px;">${escapeHtml(place.name)}</strong><br/>
    <span style="font-size:12px;opacity:0.75;">${escapeHtml(place.address)}</span><br/>
    <span style="font-size:12px;">📍 ${place.distance_m} m (${place.walk_minutes} min)</span>
  </div>`;
}

function createPlaceIcon(place) {
  const color = place.category_color || "#2563eb";
  return L.divIcon({
    className: "leaflet-place-icon",
    html: `<span class="leaflet-place-pin" style="--pin-color:${escapeHtml(color)}">${escapeHtml(
      place.category_icon || "📍",
    )}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -30],
  });
}

function createUserIcon() {
  return L.divIcon({
    className: "leaflet-user-icon",
    html: '<span class="leaflet-user-pulse"></span><span class="leaflet-user-dot"></span>',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

/**
 * Mapa interactivo de lugares cercanos y ruta paso a paso.
 * - Usa Google Maps JS API si hay API key configurada.
 * - Si no hay key, usa Leaflet + OpenStreetMap centrado en la ubicación real (GPS).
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
  theme = "light",
  geoStatus = "demo",
  onUseMyLocation,
  language = "es",
  compact = false,
}) {
  const isDark = theme === "dark";
  const [mapsStatus, setMapsStatus] = useState(
    googleMapsApiKey ? "idle" : "leaflet",
  );

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const userMarkerRef = useRef(null);
  const placeMarkersRef = useRef(new Map());
  const routeCasingRef = useRef(null);
  const routeLineRef = useRef(null);
  const infoWindowRef = useRef(null);

  const leafletContainerRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletTileRef = useRef(null);
  const leafletUserMarkerRef = useRef(null);
  const leafletPlacesLayerRef = useRef(null);
  const leafletPlaceMarkersRef = useRef(new Map());
  const leafletRouteLayerRef = useRef(null);

  const onSelectRef = useRef(onSelectPlace);
  onSelectRef.current = onSelectPlace;
  const originRef = useRef(origin);
  originRef.current = origin;

  // Inicializar Google Maps cuando hay API key.
  useEffect(() => {
    if (!googleMapsApiKey) {
      setMapsStatus("leaflet");
      return;
    }

    let cancelled = false;
    loadGoogleMapsApi(googleMapsApiKey, language)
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
        setMapsStatus("google");
      })
      .catch(() => {
        if (!cancelled) setMapsStatus("leaflet");
      });

    return () => {
      cancelled = true;
    };
  }, [googleMapsApiKey, language, origin.lat, origin.lng]);

  // Estilo visual de Google Maps según el tema.
  useEffect(() => {
    if (mapsStatus !== "google" || !mapInstanceRef.current) return;
    mapInstanceRef.current.setOptions({ styles: isDark ? DARK_MAP_STYLE : null });
  }, [mapsStatus, isDark]);

  // Inicializar Leaflet (sin API key) centrado en la ubicación del usuario.
  useEffect(() => {
    if (mapsStatus !== "leaflet" || !leafletContainerRef.current) return;
    if (leafletMapRef.current) return;

    const map = L.map(leafletContainerRef.current, {
      center: [originRef.current.lat, originRef.current.lng],
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
    });

    leafletTileRef.current = L.tileLayer(LIGHT_TILES, {
      maxZoom: 19,
      attribution: LIGHT_TILE_ATTRIBUTION,
    }).addTo(map);

    leafletMapRef.current = map;
    const invalidateTimer = setTimeout(() => map.invalidateSize(), 0);

    let observer = null;
    if (typeof ResizeObserver !== "undefined" && leafletContainerRef.current) {
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(leafletContainerRef.current);
    }

    return () => {
      clearTimeout(invalidateTimer);
      if (observer) observer.disconnect();
      map.remove();
      leafletMapRef.current = null;
      leafletTileRef.current = null;
      leafletUserMarkerRef.current = null;
      leafletPlacesLayerRef.current = null;
      leafletPlaceMarkersRef.current.clear();
      leafletRouteLayerRef.current = null;
    };
  }, [mapsStatus]);

  // Reajustar Google Maps cuando cambia el tamaño (p. ej. al cambiar de pestaña en móvil).
  useEffect(() => {
    if (mapsStatus !== "google" || !mapContainerRef.current || !window.google?.maps) return;
    const map = mapInstanceRef.current;
    const element = mapContainerRef.current;
    if (!map || !element) return;

    const handleResize = () => window.google.maps.event.trigger(map, "resize");
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    if (observer) observer.observe(element);
    window.addEventListener("resize", handleResize);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [mapsStatus]);

  // Keep the no-key OpenStreetMap fallback available in both themes.
  useEffect(() => {
    const map = leafletMapRef.current;
    if (mapsStatus !== "leaflet" || !map) return;
    if (leafletTileRef.current) {
      map.removeLayer(leafletTileRef.current);
    }
    leafletTileRef.current = L.tileLayer(LIGHT_TILES, {
      maxZoom: 19,
      attribution: LIGHT_TILE_ATTRIBUTION,
    }).addTo(map);
    leafletTileRef.current.bringToBack();
  }, [mapsStatus]);

  // Google Maps: marcador del usuario y pines de lugares.
  useEffect(() => {
    if (mapsStatus !== "google" || !mapInstanceRef.current || !window.google?.maps) return;

    const maps = window.google.maps;
    const map = mapInstanceRef.current;
    const originLatLng = { lat: origin.lat, lng: origin.lng };

    if (!userMarkerRef.current) {
      userMarkerRef.current = new maps.Marker({
        position: originLatLng,
        map,
        title: origin.isLiveGps
          ? t(language, "map.livePosition")
          : t(language, "map.demoPosition"),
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
      if (origin.isLiveGps) {
        map.setCenter(originLatLng);
        map.setZoom(16);
      } else if (places.length > 0) {
        map.fitBounds(bounds, 55);
      } else {
        map.setCenter(originLatLng);
        map.setZoom(15);
      }
    }
  }, [
    mapsStatus,
    language,
    origin.lat,
    origin.lng,
    origin.label,
    origin.isLiveGps,
    places,
    activeRoute,
    isNavigating,
  ]);

  // Leaflet: marcador del usuario, pines de lugares y encuadre.
  useEffect(() => {
    if (mapsStatus !== "leaflet" || !leafletMapRef.current) return;

    const map = leafletMapRef.current;
    const originLatLng = [origin.lat, origin.lng];

    if (!leafletUserMarkerRef.current) {
      leafletUserMarkerRef.current = L.marker(originLatLng, {
        icon: createUserIcon(),
        title: origin.isLiveGps
          ? t(language, "map.livePosition")
          : t(language, "map.demoPosition"),
        zIndexOffset: 1000,
      }).addTo(map);
    } else {
      leafletUserMarkerRef.current.setLatLng(originLatLng);
    }

    if (!leafletPlacesLayerRef.current) {
      leafletPlacesLayerRef.current = L.layerGroup().addTo(map);
    }
    const placesLayer = leafletPlacesLayerRef.current;
    placesLayer.clearLayers();
    leafletPlaceMarkersRef.current.clear();

    const bounds = L.latLngBounds([originLatLng]);
    places.forEach((place) => {
      const pos = [place.lat, place.lng];
      bounds.extend(pos);

      const marker = L.marker(pos, {
        icon: createPlaceIcon(place),
        title: place.name,
      });
      marker.bindPopup(placePopupHtml(place));
      marker.on("click", () => {
        if (onSelectRef.current) onSelectRef.current(place.id);
      });
      marker.addTo(placesLayer);
      leafletPlaceMarkersRef.current.set(place.id, marker);
    });

    if (isNavigating) {
      map.setView(originLatLng, 17);
    } else if (!activeRoute?.path?.length) {
      if (origin.isLiveGps) {
        // Con GPS real, el mapa siempre se centra en el usuario.
        map.setView(originLatLng, 16);
      } else if (places.length > 0) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
      } else {
        map.setView(originLatLng, 15);
      }
    }
  }, [
    mapsStatus,
    language,
    origin.lat,
    origin.lng,
    origin.label,
    origin.isLiveGps,
    places,
    activeRoute,
    isNavigating,
  ]);

  // Google Maps: dibujar la ruta.
  useEffect(() => {
    if (mapsStatus !== "google" || !mapInstanceRef.current || !window.google?.maps) return;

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

  // Leaflet: dibujar la ruta.
  useEffect(() => {
    if (mapsStatus !== "leaflet" || !leafletMapRef.current) return;

    const map = leafletMapRef.current;
    if (!leafletRouteLayerRef.current) {
      leafletRouteLayerRef.current = L.layerGroup().addTo(map);
    }
    const routeLayer = leafletRouteLayerRef.current;
    routeLayer.clearLayers();

    const path = activeRoute?.path;
    if (!path || path.length < 2) return;

    const latLngs = path.map((pt) => [pt.lat, pt.lng]);
    L.polyline(latLngs, {
      color: "#1e3a8a",
      weight: 8,
      opacity: 0.9,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(routeLayer);
    L.polyline(latLngs, {
      color: "#3b82f6",
      weight: 4,
      opacity: 1,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(routeLayer);

    if (!isNavigating) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [50, 50], maxZoom: 17 });
    }
  }, [mapsStatus, activeRoute, isNavigating]);

  // Google Maps: InfoWindow del lugar seleccionado.
  useEffect(() => {
    if (mapsStatus !== "google" || !mapInstanceRef.current || !infoWindowRef.current) return;

    const marker = placeMarkersRef.current.get(selectedPlaceId);
    const place = places.find((p) => p.id === selectedPlaceId);
    if (!marker || !place || isNavigating || compact) {
      infoWindowRef.current.close();
      return;
    }

    infoWindowRef.current.setContent(placePopupHtml(place));
    infoWindowRef.current.open({ anchor: marker, map: mapInstanceRef.current });
  }, [mapsStatus, places, selectedPlaceId, isNavigating, compact]);

  // Leaflet: abrir popup del lugar seleccionado.
  useEffect(() => {
    if (mapsStatus !== "leaflet") return;
    const marker = leafletPlaceMarkersRef.current.get(selectedPlaceId);
    if (!marker) return;
    if (isNavigating || compact) {
      marker.closePopup();
      return;
    }
    marker.openPopup();
  }, [mapsStatus, places, selectedPlaceId, isNavigating, compact]);

  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || null;

  function handleRecenterMap() {
    if (!origin.isLiveGps && onUseMyLocation) {
      onUseMyLocation();
    }
    if (mapsStatus === "google" && mapInstanceRef.current) {
      mapInstanceRef.current.panTo({ lat: origin.lat, lng: origin.lng });
      mapInstanceRef.current.setZoom(isNavigating ? 17 : 16);
      return;
    }
    if (mapsStatus === "leaflet" && leafletMapRef.current) {
      leafletMapRef.current.setView([origin.lat, origin.lng], isNavigating ? 17 : 16);
    }
  }

  return (
    <div className={`map-panel ${compact ? "map-panel--compact" : ""}`}>
      {!compact ? <div className="map-panel__header">
        <div>
          <h3>{mapsStatus === "google" ? t(language, "map.google") : t(language, "map.location")}</h3>
          <span className="map-panel__subtitle">
            {origin.isLiveGps ? `${t(language, "map.gps")} · ` : `${t(language, "map.demo")} · `}
            {origin.lat.toFixed(5)}, {origin.lng.toFixed(5)} · {places.length}{" "}
            {places.length === 1 ? t(language, "map.place") : t(language, "map.places")}
          </span>
        </div>
        <div className="map-controls" aria-label={t(language, "map.controls")}>
          {!origin.isLiveGps ? (
            <button
              type="button"
              onClick={onUseMyLocation}
              disabled={geoStatus === "loading" || !onUseMyLocation}
              title={t(language, "location.use")}
            >
              {geoStatus === "loading"
                ? t(language, "map.locating")
                : `📡 ${t(language, "location.use")}`}
            </button>
          ) : null}
          <button type="button" onClick={handleRecenterMap} title={t(language, "map.center")}>
            📍 {t(language, "map.myPoint")}
          </button>
        </div>
      </div> : null}

      <div
        ref={mapContainerRef}
        className={`gmap-container ${mapsStatus === "google" ? "" : "is-hidden"}`}
        aria-label={t(language, "map.googleAria")}
      />
      <div
        ref={leafletContainerRef}
        className={`leaflet-map ${mapsStatus === "leaflet" ? "" : "is-hidden"}`}
        aria-label={t(language, "map.aria")}
      />

      {!compact && selectedPlace ? (
        <div className="map-selected-bar">
          <div>
            <strong>{selectedPlace.name}</strong> · {selectedPlace.distance_m} m ({selectedPlace.walk_minutes} min)
          </div>
          {onStartRoute ? (
            <button type="button" className="btn-link-action" onClick={() => onStartRoute(selectedPlace)}>
            🧭 {t(language, "map.routeHere")}
            </button>
          ) : null}
        </div>
      ) : !compact ? (
        <div className="map-selected-bar is-muted">
          {t(language, "map.selectHint")}
        </div>
      ) : null}
    </div>
  );
}
