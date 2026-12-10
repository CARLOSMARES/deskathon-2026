import { useCallback, useEffect, useRef, useState } from "react";
import { PLACE_CATEGORIES, calculateDistanceMeters } from "@deskathon/shared-js";
import AssistantBanner from "./components/AssistantBanner.jsx";
import InteractiveMap from "./components/InteractiveMap.jsx";
import PlaceList from "./components/PlaceList.jsx";
import RouteNavigator from "./components/RouteNavigator.jsx";
import VoiceOrb from "./components/VoiceOrb.jsx";
import { useGeolocation } from "./hooks/useGeolocation.js";
import { useVoiceAssistant } from "./hooks/useVoiceAssistant.js";
import {
  checkApiHealth,
  fetchFrontendConfig,
  fetchNearbyPlaces,
  fetchRoute,
  searchPlacesByAudio,
  searchPlacesByVoice,
} from "./services/api.js";

const CATEGORY_LIST = Object.values(PLACE_CATEGORIES);

export default function App({ projectName }) {
  const {
    location,
    status: geoStatus,
    errorMessage: geoError,
    requestLiveLocation,
    startWatchingLocation,
    stopWatchingLocation,
    resetToDemoLocation,
  } = useGeolocation();

  const [inputText, setInputText] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [places, setPlaces] = useState([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState(null);
  const [assistantReply, setAssistantReply] = useState(
    "Hola, dime qué necesitas cerca de ti. Por ejemplo: «Necesito una farmacia abierta» o «Un café tranquilo».",
  );
  const [responseSource, setResponseSource] = useState("local-demo");
  const [apiHealth, setApiHealth] = useState({ status: "checking", mode: "local-demo" });
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Estado de ruta paso a paso (navegación dentro de VozMaps)
  const [routeDestination, setRouteDestination] = useState(null);
  const [activeRoute, setActiveRoute] = useState(null);
  const [travelMode, setTravelMode] = useState("WALK");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [arrived, setArrived] = useState(false);
  const isNavigatingRef = useRef(false);
  isNavigatingRef.current = isNavigating;

  const loadNearbyByCategory = useCallback(async (lat, lng, category) => {
    setIsLoading(true);
    const result = await fetchNearbyPlaces({ lat, lng, category });
    const nextPlaces = result.places || [];
    setPlaces(nextPlaces);
    setSelectedPlaceId(nextPlaces[0]?.id ?? null);
    setResponseSource(result.source || "local-demo");
    setIsLoading(false);
  }, []);

  const applySearchResult = useCallback((result, speakFn) => {
    const resolvedQuery = result.transcript || result.query || "";
    if (resolvedQuery) {
      setInputText(resolvedQuery);
      setLastQuery(resolvedQuery);
    }
    const nextPlaces = result.places || [];
    setPlaces(nextPlaces);
    setSelectedPlaceId(nextPlaces[0]?.id ?? null);
    setActiveCategory(result.intent?.category || "all");
    setAssistantReply(result.assistant_reply || "");
    setResponseSource(result.source || "local-demo");

    if (speakFn && result.assistant_reply) {
      speakFn(result.assistant_reply);
    }
  }, []);

  const runVoiceSearch = useCallback(
    async (rawQuery, speakFn) => {
      const cleaned = rawQuery.trim();
      if (!cleaned) return;

      setIsLoading(true);
      setInputText(cleaned);
      setLastQuery(cleaned);

      const result = await searchPlacesByVoice({
        query: cleaned,
        lat: location.lat,
        lng: location.lng,
      });

      applySearchResult(result, speakFn);
      setIsLoading(false);
    },
    [applySearchResult, location.lat, location.lng],
  );

  const runAudioSearch = useCallback(
    async (audioBlob, mimeType, speakFn, onError) => {
      setIsLoading(true);
      setAssistantReply("Escuchando tu voz y convirtiéndola a texto con Gemini...");

      try {
        const result = await searchPlacesByAudio({
          audioBlob,
          mimeType,
          lat: location.lat,
          lng: location.lng,
        });
        applySearchResult(result, speakFn);
      } catch (err) {
        if (onError) onError(err.message);
        setAssistantReply("No alcancé a entender el audio. Intenta hablar de nuevo o escribe tu búsqueda.");
      } finally {
        setIsLoading(false);
      }
    },
    [applySearchResult, location.lat, location.lng],
  );

  const voice = useVoiceAssistant({
    preferBackendAudio: apiHealth.status === "ok",
    onFinalTranscript: (transcript) => {
      runVoiceSearch(transcript, voice.speak);
    },
    onAudioCaptured: (audioBlob, mimeType) => {
      runAudioSearch(audioBlob, mimeType, voice.speak, voice.setVoiceError);
    },
  });

  useEffect(() => {
    checkApiHealth().then(setApiHealth);
    fetchFrontendConfig().then((cfg) => {
      if (cfg?.google_maps_api_key) {
        setGoogleMapsApiKey(cfg.google_maps_api_key);
      }
    });
  }, []);

  useEffect(() => {
    if (isNavigatingRef.current) return;
    loadNearbyByCategory(location.lat, location.lng, "all");
    setActiveCategory("all");
  }, [location.lat, location.lng, loadNearbyByCategory]);

  // Avance automático de pasos durante la guía GPS en vivo
  useEffect(() => {
    if (!isNavigating || !activeRoute || !routeDestination) return;

    const distToDest = calculateDistanceMeters(
      location.lat,
      location.lng,
      routeDestination.lat,
      routeDestination.lng,
    );
    if (distToDest <= 28) {
      if (!arrived) {
        setArrived(true);
        setIsNavigating(false);
        stopWatchingLocation();
        voice.speak(`Llegaste a ${routeDestination.name}.`);
      }
      return;
    }

    const steps = activeRoute.steps || [];
    const currentStep = steps[activeStepIndex];
    if (currentStep && activeStepIndex < steps.length - 1) {
      const distToTurn = calculateDistanceMeters(
        location.lat,
        location.lng,
        currentStep.end_lat,
        currentStep.end_lng,
      );
      if (distToTurn <= 28) {
        const nextIdx = activeStepIndex + 1;
        setActiveStepIndex(nextIdx);
        const nextStep = steps[nextIdx];
        if (nextStep?.instruction) {
          voice.speak(nextStep.instruction);
        }
      }
    }
  }, [
    activeRoute,
    activeStepIndex,
    arrived,
    isNavigating,
    location.lat,
    location.lng,
    routeDestination,
    stopWatchingLocation,
    voice,
  ]);

  const handleStartRoute = useCallback(
    async (place, modeOverride = travelMode) => {
      if (!place) return;
      setSelectedPlaceId(place.id);
      setRouteDestination(place);
      setActiveStepIndex(0);
      setArrived(false);
      setIsRouteLoading(true);

      const routeData = await fetchRoute({
        originLat: location.lat,
        originLng: location.lng,
        destLat: place.lat,
        destLng: place.lng,
        travelMode: modeOverride,
      });

      setActiveRoute(routeData);
      setIsRouteLoading(false);

      const firstStep = routeData?.steps?.[0];
      if (firstStep) {
        voice.speak(
          `Ruta lista hacia ${place.name}. Son ${routeData.distance_m} metros, aproximadamente ${routeData.duration_minutes} minutos. ${firstStep.instruction}`,
        );
      }
    },
    [location.lat, location.lng, travelMode, voice],
  );

  function handleChangeTravelMode(nextMode) {
    setTravelMode(nextMode);
    if (routeDestination) {
      handleStartRoute(routeDestination, nextMode);
    }
  }

  function handleToggleLiveNavigation() {
    if (isNavigating) {
      setIsNavigating(false);
      stopWatchingLocation();
      return;
    }

    setArrived(false);
    startWatchingLocation();
    setIsNavigating(true);
    const currentStep = activeRoute?.steps?.[activeStepIndex];
    if (currentStep?.instruction) {
      voice.speak(`Iniciando guía hacia ${routeDestination?.name}. ${currentStep.instruction}`, true);
    }
  }

  function handleCloseRoute() {
    setIsNavigating(false);
    stopWatchingLocation();
    setRouteDestination(null);
    setActiveRoute(null);
    setActiveStepIndex(0);
    setArrived(false);
  }

  function handleSelectStep(idx) {
    const steps = activeRoute?.steps || [];
    if (idx < 0 || idx >= steps.length) return;
    setActiveStepIndex(idx);
    setArrived(false);
  }

  function handleSpeakStep(step) {
    if (!step?.instruction) return;
    voice.speak(`${step.instruction}. Aproximadamente ${step.distance_m} metros.`, true);
  }

  function handleCategorySelect(categoryId) {
    setLastQuery("");
    setActiveCategory(categoryId);
    const label = PLACE_CATEGORIES[categoryId]?.label || "Todo cercano";
    setAssistantReply(
      categoryId === "all"
        ? "Mostrando los lugares más cercanos a tu ubicación."
        : `Mostrando opciones cercanas en la categoría ${label}.`,
    );
    loadNearbyByCategory(location.lat, location.lng, categoryId);
  }

  function handleSpeakPlace(place) {
    const summary = `${place.name}, en ${place.address}. Está a ${place.distance_m} metros, unos ${place.walk_minutes} minutos caminando. ${place.reason || ""}`;
    voice.speak(summary, true);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__brand">
          <span className="brand-logo" aria-hidden="true">🧭</span>
          <div>
            <h1>{projectName}</h1>
            <p>Tu mapa inteligente por voz, fácil y sin complicaciones</p>
          </div>
        </div>

        <div className="topbar__controls">
          <button
            type="button"
            className={`pill-btn ${geoStatus === "live" ? "is-active" : ""}`}
            onClick={geoStatus === "live" ? resetToDemoLocation : requestLiveLocation}
            disabled={geoStatus === "loading"}
          >
            {geoStatus === "loading"
              ? "Obteniendo GPS..."
              : geoStatus === "live"
                ? "📍 GPS activo (volver a demo)"
                : "📍 Usar mi ubicación real"}
          </button>

          {voice.isSynthesisSupported ? (
            <button
              type="button"
              className={`pill-btn ${voice.voiceOutputEnabled ? "is-active" : ""}`}
              onClick={() => {
                if (voice.voiceOutputEnabled) voice.stopSpeaking();
                voice.setVoiceOutputEnabled((v) => !v);
              }}
            >
              {voice.voiceOutputEnabled ? "🔊 Respuesta por voz: Sí" : "🔇 Respuesta por voz: No"}
            </button>
          ) : null}

          <span
            className={`api-status ${apiHealth.status === "ok" ? "is-online" : "is-offline"}`}
            title="Estado de conexión con el backend Flask"
          >
            {apiHealth.status === "ok"
              ? apiHealth.mode === "live"
                ? "● Gemini + Maps activos"
                : "● Backend Flask (Demo)"
              : "○ Demo Frontend"}
          </span>
        </div>
      </header>

      {geoError ? (
        <p className="geo-alert" role="status">
          {geoError}
        </p>
      ) : null}

      <main className="main-content">
        <VoiceOrb
          inputText={inputText}
          onInputTextChange={setInputText}
          onSubmitQuery={(q) => runVoiceSearch(q, voice.speak)}
          isListening={voice.isListening}
          isLoading={isLoading}
          audioLevel={voice.audioLevel}
          interimTranscript={voice.interimTranscript}
          voiceError={voice.voiceError}
          isRecognitionSupported={voice.isRecognitionSupported}
          onToggleListening={voice.toggleListening}
        />

        <AssistantBanner
          lastQuery={lastQuery}
          reply={assistantReply}
          source={responseSource}
          isSpeaking={voice.isSpeaking}
          isSynthesisSupported={voice.isSynthesisSupported}
          onSpeakReply={voice.speak}
          onStopSpeaking={voice.stopSpeaking}
        />

        <nav className="category-bar" aria-label="Filtrar por tipo de lugar">
          {CATEGORY_LIST.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`category-btn ${activeCategory === cat.id ? "is-active" : ""}`}
              onClick={() => handleCategorySelect(cat.id)}
            >
              <span aria-hidden="true">{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </nav>

        <section className="workspace-grid" aria-label="Mapa y resultados cercanos">
          <div className="map-column">
            <InteractiveMap
              origin={location}
              places={places}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
              onStartRoute={(place) => handleStartRoute(place)}
              activeRoute={activeRoute}
              isNavigating={isNavigating}
              googleMapsApiKey={googleMapsApiKey}
            />

            {routeDestination ? (
              <RouteNavigator
                destination={routeDestination}
                route={activeRoute}
                activeStepIndex={activeStepIndex}
                onSelectStep={handleSelectStep}
                travelMode={travelMode}
                onChangeTravelMode={handleChangeTravelMode}
                isNavigating={isNavigating}
                isRouteLoading={isRouteLoading}
                remainingMeters={calculateDistanceMeters(
                  location.lat,
                  location.lng,
                  routeDestination.lat,
                  routeDestination.lng,
                )}
                arrived={arrived}
                onToggleLiveNavigation={handleToggleLiveNavigation}
                onSpeakStep={handleSpeakStep}
                onCloseRoute={handleCloseRoute}
              />
            ) : null}
          </div>

          <PlaceList
            places={places}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={setSelectedPlaceId}
            onSpeakPlace={handleSpeakPlace}
            onStartRoute={(place) => handleStartRoute(place)}
            isLoading={isLoading}
          />
        </section>
      </main>
    </div>
  );
}
