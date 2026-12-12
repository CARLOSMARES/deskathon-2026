import { useEffect, useState } from "react";
import { t } from "../i18n.js";

function isStandalone() {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia?.("(display-mode: standalone)");
  return Boolean(media?.matches || window.navigator.standalone === true);
}

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export default function InstallPWA({ language = "es" }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      return undefined;
    }

    const handleBeforeInstall = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const canPrompt = Boolean(deferredPrompt);
  const showIosHelper = !canPrompt && !installed && isIosDevice();

  if (installed || (!canPrompt && !showIosHelper)) return null;

  async function handleClick() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome !== "dismissed") setInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    setShowIosHint((value) => !value);
  }

  return (
    <span className="install-pwa">
      <button
        type="button"
        className="pill-btn pill-btn--install"
        onClick={handleClick}
        title={t(language, "location.install.title")}
      >
        <span aria-hidden="true">📲</span>
        <span className="pill-btn__label">{t(language, "location.install")}</span>
      </button>
      {showIosHint ? (
        <span className="install-pwa__hint" role="status">
          {t(language, "location.iosHint")}
        </span>
      ) : null}
    </span>
  );
}
