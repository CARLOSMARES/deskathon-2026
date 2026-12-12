import { useCallback, useEffect, useState } from "react";
import { getSystemLanguage } from "../i18n.js";

const STORAGE_KEY = "vozmaps-language";
const MODES = ["system", "es", "en"];

function getInitialMode() {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (MODES.includes(stored)) return stored;
  } catch {
    // localStorage no disponible
  }
  return "system";
}

/**
 * Idioma de la interfaz con tres modos: español, inglés o el del sistema.
 * En modo "system" sigue los cambios de idioma del navegador en vivo.
 */
export function useLanguage() {
  const [mode, setModeState] = useState(getInitialMode);
  const [systemLanguage, setSystemLanguage] = useState(getSystemLanguage);

  useEffect(() => {
    const handleLanguageChange = () => setSystemLanguage(getSystemLanguage());
    window.addEventListener("languagechange", handleLanguageChange);
    return () => window.removeEventListener("languagechange", handleLanguageChange);
  }, []);

  const setMode = useCallback((nextMode) => {
    if (!MODES.includes(nextMode)) return;
    setModeState(nextMode);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextMode);
    } catch {
      // localStorage no disponible
    }
  }, []);

  return {
    language: mode === "system" ? systemLanguage : mode,
    mode,
    setMode,
  };
}
