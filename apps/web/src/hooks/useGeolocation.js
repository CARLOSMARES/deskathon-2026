import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_LOCATION } from "@deskathon/shared-js";
import { t } from "../i18n.js";

export function useGeolocation(language = "es") {
  const [location, setLocation] = useState({
    ...DEFAULT_LOCATION,
    isLiveGps: false,
  });
  const [status, setStatus] = useState("demo"); // "demo" | "loading" | "live" | "error"
  const [errorKey, setErrorKey] = useState("");
  const errorMessage = errorKey ? t(language, errorKey) : "";
  const [isWatching, setIsWatching] = useState(false);
  const watchIdRef = useRef(null);

  const stopWatchingLocation = useCallback(() => {
    if (watchIdRef.current !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsWatching(false);
  }, []);

  useEffect(() => {
    return () => {
      stopWatchingLocation();
    };
  }, [stopWatchingLocation]);

  const requestLiveLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("error");
      setErrorKey("geo.noSupport");
      return;
    }

    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setStatus("error");
      setErrorKey("geo.secure");
      return;
    }

    setStatus("loading");
    setErrorKey("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          label: t(language, "geo.currentLocation"),
          isLiveGps: true,
        });
        setStatus("live");
      },
      () => {
        setStatus("error");
        setErrorKey("geo.failed");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  }, [language]);

  const startWatchingLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setErrorKey("geo.noWatch");
      return false;
    }

    stopWatchingLocation();
    setErrorKey("");
    setIsWatching(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          label: t(language, "geo.liveTracking"),
          isLiveGps: true,
        });
        setStatus("live");
      },
      () => {
        setErrorKey("geo.watchFailed");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
    );
    return true;
  }, [language, stopWatchingLocation]);

  const resetToDemoLocation = useCallback(() => {
    stopWatchingLocation();
    setLocation({ ...DEFAULT_LOCATION, isLiveGps: false });
    setStatus("demo");
    setErrorKey("");
  }, [stopWatchingLocation]);

  return {
    location,
    status,
    errorMessage,
    isWatching,
    requestLiveLocation,
    startWatchingLocation,
    stopWatchingLocation,
    resetToDemoLocation,
  };
}
