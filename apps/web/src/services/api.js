import {
  API_ENDPOINTS,
  PLACE_CATEGORIES,
  calculateDistanceMeters,
  generateNearbyDemoPlaces,
  simulateVoiceSearch,
} from "@deskathon/shared-js";
import { t } from "../i18n.js";

/**
 * Comprueba si la API Flask está activa.
 * Si no responde, la app continúa funcionando en modo demo local.
 */
export async function checkApiHealth() {
  try {
    const response = await fetch(API_ENDPOINTS.HEALTH, {
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error("API health error");
    return await response.json();
  } catch {
    return {
      status: "offline-demo",
      mode: "local-demo",
      gemini_configured: false,
      maps_configured: false,
    };
  }
}

/**
 * Obtiene configuración pública para inicializar Google Maps en el frontend.
 */
export async function fetchFrontendConfig() {
  try {
    const response = await fetch(API_ENDPOINTS.CONFIG, {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Config error");
    return await response.json();
  } catch {
    return { google_maps_api_key: "", gemini_configured: false };
  }
}

export async function translateUiMessages(language, messages) {
  const response = await fetch(API_ENDPOINTS.TRANSLATIONS, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, messages }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Translation request failed with HTTP ${response.status}.`);
  }
  return data.messages;
}

/**
 * Envía una consulta de texto al backend (Gemini + Google Places).
 */
export async function searchPlacesByVoice({
  query,
  lat,
  lng,
  radius_m = 1500,
  language = "es",
}) {
  try {
    const response = await fetch(API_ENDPOINTS.VOICE_SEARCH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, lat, lng, radius_m, language }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    return simulateVoiceSearch(query, { lat, lng }, language);
  }
}

/**
 * Envía audio grabado del micrófono al backend para que Gemini lo convierta a texto
 * y busque en Google Places API.
 */
export async function searchPlacesByAudio({ audioBlob, mimeType, lat, lng, language = "es" }) {
  const formData = new FormData();
  const normalizedMimeType = (mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
  const extensionByMimeType = {
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/webm": "webm",
  };
  const extension = extensionByMimeType[normalizedMimeType] || "webm";
  formData.append("audio", audioBlob, `voz.${extension}`);
  formData.append("mime_type", mimeType || "audio/webm");
  formData.append("lat", String(lat));
  formData.append("lng", String(lng));
  formData.append("language", language);

  const response = await fetch(API_ENDPOINTS.VOICE_AUDIO, {
    method: "POST",
    body: formData,
    signal: AbortSignal.timeout(75000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || t(language, "audio.apiError"));
  }
  return data;
}

/**
 * Obtiene lugares cercanos filtrados por categoría.
 */
export async function fetchNearbyPlaces({ lat, lng, category = "all", language = "es" }) {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    category,
    language,
  });

  try {
    const response = await fetch(`${API_ENDPOINTS.NEARBY_PLACES}?${params.toString()}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    const allPlaces = generateNearbyDemoPlaces({ lat, lng }, language);
    const filtered =
      category && category !== "all"
        ? allPlaces.filter((place) => place.category === category)
        : allPlaces;
    const catLabel =
      t(language, `category.${category}`).toLowerCase() ||
      PLACE_CATEGORIES[category]?.label?.toLowerCase() ||
      "places";

    return {
      origin: { lat, lng },
      category,
      assistant_reply: !language.toLowerCase().startsWith("es")
        ? category === "all"
          ? `Here are ${filtered.length} places near your location.`
          : `Showing ${filtered.length} nearby options in ${catLabel}.`
        : category === "all"
          ? `Aquí tienes ${filtered.length} lugares cercanos a tu ubicación.`
          : `Mostrando ${filtered.length} opciones cercanas en ${catLabel}.`,
      places: filtered,
      source: "local-demo",
    };
  }
}

/**
 * Solicita la ruta paso a paso entre la ubicación actual y el destino elegido.
 */
export async function fetchRoute({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode = "WALK",
  language = "es",
}) {
  try {
    const response = await fetch(API_ENDPOINTS.ROUTE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin_lat: originLat,
        origin_lng: originLng,
        dest_lat: destLat,
        dest_lng: destLng,
        travel_mode: travelMode,
        language,
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    const distance_m = calculateDistanceMeters(originLat, originLng, destLat, destLng);
    const mode = travelMode?.toUpperCase() || "WALK";
    const speedMps = mode === "DRIVE" ? 8 : mode === "BICYCLE" ? 4 : 1.3;
    const duration_seconds = Math.max(60, Math.round(distance_m / speedMps));
    return {
      travel_mode: mode,
      distance_m,
      duration_seconds,
      duration_minutes: Math.max(1, Math.round(duration_seconds / 60)),
      path: [
        { lat: originLat, lng: originLng },
        { lat: destLat, lng: destLng },
      ],
      steps: [
        {
          index: 0,
          instruction: !language.toLowerCase().startsWith("es")
            ? `Head toward your destination along the marked route (${distance_m} m).`
            : `Dirígete hacia tu destino siguiendo la línea marcada (${distance_m} m).`,
          maneuver: "DEPART",
          distance_m,
          duration_seconds,
          start_lat: originLat,
          start_lng: originLng,
          end_lat: destLat,
          end_lng: destLng,
        },
      ],
      source: "local-demo",
    };
  }
}
