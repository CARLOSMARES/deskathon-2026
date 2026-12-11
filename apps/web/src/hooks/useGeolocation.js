import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_LOCATION } from "@deskathon/shared-js";

export function useGeolocation() {
  const [location, setLocation] = useState({
    ...DEFAULT_LOCATION,
    isLiveGps: false,
  });
  const [status, setStatus] = useState("demo"); // "demo" | "loading" | "live" | "error"
  const [errorMessage, setErrorMessage] = useState("");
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
      setErrorMessage("Tu navegador no permite obtener la ubicación GPS.");
      return;
    }

    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setStatus("error");
      setErrorMessage(
        "El GPS solo funciona en https:// o en http://localhost. Abre la app en localhost o habilita HTTPS; si no, seguimos en la zona demo.",
      );
      return;
    }

    setStatus("loading");
    setErrorMessage("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          label: "Tu ubicación actual (GPS)",
          isLiveGps: true,
        });
        setStatus("live");
      },
      () => {
        setStatus("error");
        setErrorMessage("No pudimos acceder a tu ubicación. Seguimos usando la zona demo.");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  }, []);

  const startWatchingLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setErrorMessage("Tu navegador no permite seguimiento GPS en vivo.");
      return false;
    }

    stopWatchingLocation();
    setErrorMessage("");
    setIsWatching(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          label: "Seguimiento GPS en vivo",
          isLiveGps: true,
        });
        setStatus("live");
      },
      () => {
        setErrorMessage("No se pudo actualizar el GPS en vivo. Puedes avanzar los pasos manualmente.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
    );
    return true;
  }, [stopWatchingLocation]);

  const resetToDemoLocation = useCallback(() => {
    stopWatchingLocation();
    setLocation({ ...DEFAULT_LOCATION, isLiveGps: false });
    setStatus("demo");
    setErrorMessage("");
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
