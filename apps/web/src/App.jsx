import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLACE_CATEGORIES, calculateDistanceMeters } from "@deskathon/shared-js";
import { LiquiGlass } from "@liqui-design/glass";
import AssistantBanner from "./components/AssistantBanner.jsx";
import InstallPWA from "./components/InstallPWA.jsx";
import InteractiveMap from "./components/InteractiveMap.jsx";
import LanguageSwitcher from "./components/LanguageSwitcher.jsx";
import PlaceList from "./components/PlaceList.jsx";
import RouteNavigator from "./components/RouteNavigator.jsx";
import VoiceModal from "./components/VoiceModal.jsx";
import VoiceOrb from "./components/VoiceOrb.jsx";
import { useGeolocation } from "./hooks/useGeolocation.js";
import { useLanguage } from "./hooks/useLanguage.js";
import { useTheme } from "./hooks/useTheme.js";
import { useVoiceAssistant } from "./hooks/useVoiceAssistant.js";
import {
  applyLocaleMessages,
  getTranslationSourceMessages,
  normalizeLanguage,
  t,
} from "./i18n.js";
import {
  checkApiHealth,
  fetchFrontendConfig,
  fetchNearbyPlaces,
  fetchRoute,
  searchPlacesByAudio,
  searchPlacesByVoice,
  translateUiMessages,
} from "./services/api.js";

const CATEGORY_LIST = Object.values(PLACE_CATEGORIES);

export default function App({ projectName }) {
  const { language, mode: languageMode, setMode: setLanguageMode } = useLanguage();
  const [translationError, setTranslationError] = useState(false);
  const [translationRevision, setTranslationRevision] = useState(0);
  const {
    location,
    status: geoStatus,
    errorMessage: geoError,
    requestLiveLocation,
    startWatchingLocation,
    stopWatchingLocation,
    resetToDemoLocation,
  } = useGeolocation(language);

  const { isDark, toggleTheme } = useTheme();

  const [inputText, setInputText] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [places, setPlaces] = useState([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState(null);
  const [assistantReply, setAssistantReply] = useState(
    t(language, "app.welcome"),
  );
  const [responseSource, setResponseSource] = useState("local-demo");
  const [apiHealth, setApiHealth] = useState({ status: "checking", mode: "local-demo" });
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState(() => {
    if (typeof window === "undefined") return "search";
    const tab = new URLSearchParams(window.location.search).get("tab");
    return ["search", "map", "places"].includes(tab) ? tab : "search";
  });
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches,
  );
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const routeDialogRef = useRef(null);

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
  const didRequestGeoRef = useRef(false);
  const routeRequestRef = useRef(0);
  const languageRef = useRef(language);
  languageRef.current = language;
  const lastQueryRef = useRef(lastQuery);
  lastQueryRef.current = lastQuery;
  const previousLanguageRef = useRef(language);

  const loadNearbyByCategory = useCallback(async (
    lat,
    lng,
    category,
    requestLanguage = languageRef.current,
  ) => {
    setIsLoading(true);
    const result = await fetchNearbyPlaces({
      lat,
      lng,
      category,
      language: requestLanguage,
    });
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
    setMobileTab("places");
    setIsVoiceModalOpen(false);

    if (speakFn && result.assistant_reply) {
      speakFn(result.assistant_reply);
    }
  }, []);

  const runVoiceSearch = useCallback(
    async (rawQuery, speakFn, searchLanguage = language) => {
      const cleaned = rawQuery.trim();
      if (!cleaned) return;

      setIsLoading(true);
      setInputText(cleaned);
      setLastQuery(cleaned);

      const result = await searchPlacesByVoice({
        query: cleaned,
        lat: location.lat,
        lng: location.lng,
        language: searchLanguage,
      });

      applySearchResult(result, speakFn);
      setIsLoading(false);
    },
    [applySearchResult, language, location.lat, location.lng],
  );

  const runAudioSearch = useCallback(
    async (audioBlob, mimeType, speakFn, onError) => {
      setIsLoading(true);
      setAssistantReply(t(language, "audio.loading"));

      try {
        const result = await searchPlacesByAudio({
          audioBlob,
          mimeType,
          lat: location.lat,
          lng: location.lng,
          language,
        });
        applySearchResult(result, speakFn);
      } catch (err) {
        if (onError) onError(err.message);
        setAssistantReply(t(language, "audio.failed"));
      } finally {
        setIsLoading(false);
      }
    },
    [applySearchResult, language, location.lat, location.lng],
  );

  const voice = useVoiceAssistant({
    preferBackendAudio: apiHealth.status === "ok" && apiHealth.gemini_configured,
    language,
    onFinalTranscript: (transcript) => {
      runVoiceSearch(transcript, voice.speak);
    },
    onAudioCaptured: (audioBlob, mimeType) => {
      runAudioSearch(audioBlob, mimeType, voice.speak, voice.setVoiceError);
    },
  });

  const openVoiceModal = useCallback(() => {
    setIsVoiceModalOpen(true);
    if (!voice.isListening && voice.isRecognitionSupported) {
      voice.toggleListening();
    }
  }, [voice]);

  const closeVoiceModal = useCallback(() => {
    setIsVoiceModalOpen(false);
    // Cancela también si el micrófono aún está esperando permiso.
    voice.cancelListening();
  }, [voice]);

  const handleVoiceModalQuery = useCallback(
    (query) => {
      voice.cancelListening();
      setIsVoiceModalOpen(false);
      runVoiceSearch(query, voice.speak);
    },
    [runVoiceSearch, voice],
  );

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t(language, "seo.title");
    const description = t(language, "seo.description");
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:locale"]')?.setAttribute(
      "content",
      language.replaceAll("-", "_"),
    );
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", document.title);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", description);
  }, [language, translationRevision]);

  useEffect(() => {
    const baseLanguage = normalizeLanguage(language).split("-")[0];
    if (baseLanguage === "en" || baseLanguage === "es") {
      setTranslationError(false);
      return undefined;
    }

    let cancelled = false;
    setTranslationError(false);
    const cacheKey = `vozmaps-ui-translations-v1:${language}`;
    try {
      const cached = window.localStorage.getItem(cacheKey);
      if (cached && applyLocaleMessages(language, JSON.parse(cached))) {
        setTranslationRevision((revision) => revision + 1);
        if (!lastQueryRef.current) {
          setAssistantReply(t(language, "app.welcome"));
        }
        setTranslationError(false);
        return undefined;
      }
    } catch {
      try {
        window.localStorage.removeItem(cacheKey);
      } catch {
        // Browser storage may be disabled.
      }
    }

    translateUiMessages(language, getTranslationSourceMessages())
      .then((translations) => {
        if (cancelled) return;
        if (!applyLocaleMessages(language, translations)) {
          throw new Error("The translation response did not match the interface catalog.");
        }
        try {
          window.localStorage.setItem(cacheKey, JSON.stringify(translations));
        } catch {
          // Translation still works when browser storage is unavailable.
        }
        setTranslationRevision((revision) => revision + 1);
        if (!lastQueryRef.current) {
          setAssistantReply(t(language, "app.welcome"));
        }
        setTranslationError(false);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error(`Could not load translations for ${language}.`, error);
        setTranslationError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  useEffect(() => {
    if (previousLanguageRef.current === language) return;
    previousLanguageRef.current = language;
    voice.cancelListening();
    voice.stopSpeaking();
    voice.setVoiceError("");
    setTranslationError(false);

    if (!lastQuery) {
      setAssistantReply(t(language, "app.welcome"));
      loadNearbyByCategory(location.lat, location.lng, activeCategory, language);
    } else {
      runVoiceSearch(lastQuery, null, language);
    }

    if (routeDestination && activeRoute) {
      const requestId = ++routeRequestRef.current;
      setIsRouteLoading(true);
      fetchRoute({
        originLat: location.lat,
        originLng: location.lng,
        destLat: routeDestination.lat,
        destLng: routeDestination.lng,
        travelMode,
        language,
      }).then((route) => {
        if (requestId !== routeRequestRef.current) return;
        setActiveRoute(route);
        setIsRouteLoading(false);
      });
    }
  }, [language]);

  // Solicita la ubicación real automáticamente la primera vez que abre la app.
  useEffect(() => {
    if (didRequestGeoRef.current) return;
    didRequestGeoRef.current = true;
    requestLiveLocation();
  }, [requestLiveLocation]);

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

  // Al cambiar de pestaña en móvil, vuelve arriba para evitar desorientación.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [mobileTab]);

  // Detecta el ancho para renderizar una sola sección a la vez en móvil.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 860px)");
    const handleChange = (event) => setIsMobile(event.matches);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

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
        voice.speak(t(language, "route.arrivalSpoken", { name: routeDestination.name }));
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
    language,
  ]);

  const handleStartRoute = useCallback(
    async (place, modeOverride = travelMode) => {
      if (!place) return;
      const requestId = ++routeRequestRef.current;
      setSelectedPlaceId(place.id);
      setRouteDestination(place);
      setActiveStepIndex(0);
      setArrived(false);
      setIsRouteLoading(true);
      setMobileTab("map");

      const routeData = await fetchRoute({
        originLat: location.lat,
        originLng: location.lng,
        destLat: place.lat,
        destLng: place.lng,
        travelMode: modeOverride,
        language,
      });

      if (requestId !== routeRequestRef.current) return;
      setActiveRoute(routeData);
      setIsRouteLoading(false);

      const firstStep = routeData?.steps?.[0];
      if (firstStep) {
        voice.speak(
          t(language, "route.readySpoken", {
            name: place.name,
            distance: routeData.distance_m,
            minutes: routeData.duration_minutes,
            instruction: firstStep.instruction,
          }),
        );
      }
    },
    [language, location.lat, location.lng, travelMode, voice],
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
      voice.speak(
        t(language, "route.startSpoken", {
          name: routeDestination?.name ?? "",
          instruction: currentStep.instruction,
        }),
        true,
      );
    }
  }

  const handleCloseRoute = useCallback(() => {
    routeRequestRef.current += 1;
    setIsNavigating(false);
    stopWatchingLocation();
    voice.stopSpeaking();
    setRouteDestination(null);
    setActiveRoute(null);
    setActiveStepIndex(0);
    setArrived(false);
  }, [stopWatchingLocation, voice.stopSpeaking]);

  useEffect(() => {
    if (!routeDestination) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    routeDialogRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") handleCloseRoute();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [routeDestination, handleCloseRoute]);

  function handleSelectStep(idx) {
    const steps = activeRoute?.steps || [];
    if (idx < 0 || idx >= steps.length) return;
    setActiveStepIndex(idx);
    setArrived(false);
  }

  function handleSpeakStep(step) {
    if (!step?.instruction) return;
    voice.speak(
      `${step.instruction}. ${t(language, "route.distanceSpoken", {
        distance: step.distance_m,
      })}`,
      true,
    );
  }

  function handleCategorySelect(categoryId) {
    setLastQuery("");
    setActiveCategory(categoryId);
    setMobileTab("places");
    const label = t(language, `category.${categoryId}`);
    setAssistantReply(
      categoryId === "all"
        ? t(language, "places.showingAll")
        : t(language, "places.showingCategory", { category: label }),
    );
    loadNearbyByCategory(location.lat, location.lng, categoryId);
  }

  function handleSpeakPlace(place) {
    const summary = t(language, "place.spoken", {
      name: place.name,
      address: place.address,
      distance: place.distance_m,
      minutes: place.walk_minutes,
      reason: place.reason || "",
    });
    voice.speak(summary, true);
  }

  const showSearch = !isMobile || mobileTab === "search";
  const showMap = !isMobile || mobileTab === "map";
  const showPlaces = !isMobile || mobileTab === "places";
  const routeMapPlaces = useMemo(
    () => (routeDestination ? [routeDestination] : []),
    [routeDestination],
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__brand">
          <span className="brand-logo" aria-hidden="true">🧭</span>
          <div>
            <h1>{projectName}</h1>
            <p>{t(language, "app.description")}</p>
          </div>
        </div>

        <div className="topbar__controls">
          <LanguageSwitcher
            language={language}
            mode={languageMode}
            onChange={setLanguageMode}
          />

          <button
            type="button"
            className={`pill-btn theme-toggle ${isDark ? "is-active" : ""}`}
            onClick={toggleTheme}
            aria-label={t(language, isDark ? "app.theme.light" : "app.theme.dark")}
            aria-pressed={isDark}
            title={t(language, isDark ? "app.theme.light" : "app.theme.dark")}
          >
            <span aria-hidden="true">{isDark ? "☀️" : "🌙"}</span>
            <span className="pill-btn__label">
              {t(language, isDark ? "app.theme.light" : "app.theme.dark")}
            </span>
          </button>

          <button
            type="button"
            className={`pill-btn ${geoStatus === "live" ? "is-active" : ""}`}
            onClick={requestLiveLocation}
            disabled={geoStatus === "loading"}
            title={t(language, geoStatus === "live" ? "location.refresh" : "location.use")}
          >
            <span aria-hidden="true">📍</span>
            <span className="pill-btn__label">
              {geoStatus === "loading"
                ? t(language, "location.loading")
                : geoStatus === "live"
                  ? t(language, "location.live")
                  : t(language, "location.use")}
            </span>
          </button>

          {geoStatus === "live" ? (
            <button type="button" className="pill-btn" onClick={resetToDemoLocation}>
              <span aria-hidden="true">🧪</span>
              <span className="pill-btn__label">{t(language, "location.demo")}</span>
            </button>
          ) : null}

          <InstallPWA language={language} />

          {voice.isSynthesisSupported ? (
            <button
              type="button"
              className={`pill-btn ${voice.voiceOutputEnabled ? "is-active" : ""}`}
              onClick={() => {
                if (voice.voiceOutputEnabled) voice.stopSpeaking();
                voice.setVoiceOutputEnabled((v) => !v);
              }}
            >
              <span aria-hidden="true">{voice.voiceOutputEnabled ? "🔊" : "🔇"}</span>
              <span className="pill-btn__label">
                {t(language, voice.voiceOutputEnabled ? "voice.enabled" : "voice.disabled")}
              </span>
            </button>
          ) : null}

          <span
            className={`api-status ${apiHealth.status === "ok" ? "is-online" : "is-offline"}`}
            title={t(language, "api.title")}
          >
            {apiHealth.status === "ok"
              ? apiHealth.mode === "live"
                ? t(language, "api.live")
                : t(language, "api.demo")
              : t(language, "api.offline")}
          </span>
        </div>
      </header>

      {translationError && (
        <p className="language-warning" role="status">
          {t("en", "language.unavailable", { language })}
        </p>
      )}

      {geoError ? (
        <p className="geo-alert" role="status">
          {geoError}
        </p>
      ) : null}

      <main className={`main-content mobile-tab--${mobileTab}`}>
        {showSearch ? (
          <VoiceOrb
            inputText={inputText}
            onInputTextChange={setInputText}
            onSubmitQuery={(q) => runVoiceSearch(q, voice.speak)}
            onOpenVoice={openVoiceModal}
            isListening={voice.isListening}
            isLoading={isLoading}
            audioLevel={voice.audioLevel}
            interimTranscript={voice.interimTranscript}
            voiceError={voice.voiceError}
            isRecognitionSupported={voice.isRecognitionSupported}
            places={places}
            language={language}
          />
        ) : null}

        {showSearch || showPlaces ? (
          <AssistantBanner
            lastQuery={lastQuery}
            reply={assistantReply}
            source={responseSource}
            isSpeaking={voice.isSpeaking}
            isSynthesisSupported={voice.isSynthesisSupported}
            onSpeakReply={voice.speak}
            onStopSpeaking={voice.stopSpeaking}
            language={language}
          />
        ) : null}

        {showSearch || showPlaces ? (
          <nav className="category-bar" aria-label={t(language, "search.categoryNav")}>
            {CATEGORY_LIST.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`category-btn ${activeCategory === cat.id ? "is-active" : ""}`}
                onClick={() => handleCategorySelect(cat.id)}
              >
                <span aria-hidden="true">{cat.icon}</span>
                <span>{t(language, `category.${cat.id}`)}</span>
              </button>
            ))}
          </nav>
        ) : null}

        {showMap || showPlaces ? (
          <section className="workspace-grid" aria-label={t(language, "search.workspace")}>
            {showMap ? (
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
                  theme={isDark ? "dark" : "light"}
                  geoStatus={geoStatus}
                  onUseMyLocation={requestLiveLocation}
                  language={language}
                />

              </div>
            ) : null}

            {showPlaces ? (
              <PlaceList
                places={places}
                selectedPlaceId={selectedPlaceId}
                onSelectPlace={setSelectedPlaceId}
                onSpeakPlace={handleSpeakPlace}
                onStartRoute={(place) => handleStartRoute(place)}
                isLoading={isLoading}
                language={language}
              />
            ) : null}
          </section>
        ) : null}
      </main>

      {routeDestination ? (
        <div
          className="route-modal"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleCloseRoute();
          }}
        >
          <section
            ref={routeDialogRef}
            className="route-modal__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="route-dialog-title"
            tabIndex={-1}
          >
            <div className="route-modal__content">
              <InteractiveMap
                origin={location}
                places={routeMapPlaces}
                selectedPlaceId={routeDestination.id}
                activeRoute={activeRoute}
                isNavigating={isNavigating}
                googleMapsApiKey={googleMapsApiKey}
                theme={isDark ? "dark" : "light"}
                geoStatus={geoStatus}
                onUseMyLocation={requestLiveLocation}
                language={language}
                compact
              />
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
                language={language}
              />
            </div>
          </section>
        </div>
      ) : null}

      <button
        type="button"
        className="fab-voice"
        onClick={openVoiceModal}
        aria-label={t(language, "search.voiceOpen")}
        title={t(language, "search.voiceOpen")}
      >
        <LiquiGlass
          className="liqui-glass-host"
          radius={999}
          corner="round"
          refraction={26}
          bezel={9}
          blur={1}
          frost={0.1}
          specular={0.85}
          dispersion={0.04}
        />
        <span aria-hidden="true">🎙️</span>
      </button>

      <nav className="mobile-nav" aria-label={t(language, "nav.label")}>
        <LiquiGlass
          className="liqui-glass-host"
          radius={28}
          refraction={60}
          bezel={16}
          blur={2}
          frost={0.4}
          saturation={1.8}
          elevated
        />
        <button
          type="button"
          className={`mobile-nav__btn ${mobileTab === "search" ? "is-active" : ""}`}
          onClick={() => setMobileTab("search")}
          aria-current={mobileTab === "search" ? "page" : undefined}
        >
          <span className="mobile-nav__icon" aria-hidden="true">
            🎙️
          </span>
          <span>{t(language, "nav.search")}</span>
        </button>
        <button
          type="button"
          className={`mobile-nav__btn ${mobileTab === "map" ? "is-active" : ""}`}
          onClick={() => setMobileTab("map")}
          aria-current={mobileTab === "map" ? "page" : undefined}
        >
          <span className="mobile-nav__icon" aria-hidden="true">
            🗺️
          </span>
          <span>{t(language, "nav.map")}</span>
        </button>
        <button
          type="button"
          className={`mobile-nav__btn ${mobileTab === "places" ? "is-active" : ""}`}
          onClick={() => setMobileTab("places")}
          aria-current={mobileTab === "places" ? "page" : undefined}
        >
          <span className="mobile-nav__icon" aria-hidden="true">
            📋
          </span>
          <span>{t(language, "nav.places")}</span>
          {places.length > 0 ? <span className="mobile-nav__badge">{places.length}</span> : null}
        </button>
      </nav>

      <VoiceModal
        open={isVoiceModalOpen}
        onClose={closeVoiceModal}
        isListening={voice.isListening}
        isLoading={isLoading}
        audioLevel={voice.audioLevel}
        interimTranscript={voice.interimTranscript}
        voiceError={voice.voiceError}
        isRecognitionSupported={voice.isRecognitionSupported}
        onToggleListening={voice.toggleListening}
        onSubmitQuery={handleVoiceModalQuery}
        language={language}
      />
    </div>
  );
}
