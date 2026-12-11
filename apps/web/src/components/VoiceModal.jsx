import { useEffect, useRef } from "react";
import { getQuickPrompts, t } from "../i18n.js";

const EQ_BARS = [0.4, 0.72, 1, 0.55, 0.9, 0.48, 0.82, 0.6, 1, 0.5];

export default function VoiceModal({
  open,
  onClose,
  isListening,
  isLoading,
  audioLevel = 0,
  interimTranscript,
  voiceError,
  isRecognitionSupported,
  onToggleListening,
  onSubmitQuery,
  language = "es",
}) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);

    const focusTimer = setTimeout(() => closeButtonRef.current?.focus(), 60);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const prompts = getQuickPrompts(language);
  const transcript = (interimTranscript || "").trim();
  const status = isLoading
    ? t(language, "voice.processing")
    : isListening
      ? t(language, "voice.listening")
      : voiceError
        ? t(language, "voice.retry")
        : t(language, "voice.ready");
  const helperText = !isRecognitionSupported
    ? t(language, "voice.unsupported")
    : voiceError
      ? voiceError
      : isListening
        ? transcript || t(language, "voice.example")
        : isLoading
          ? t(language, "voice.converting")
          : t(language, "voice.again");

  return (
    <div className="voice-modal">
      <div className="voice-modal__backdrop" aria-hidden="true" onClick={onClose} />

      <div
        className="voice-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-modal-title"
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="voice-modal__close"
          onClick={onClose}
          aria-label={t(language, "voice.close")}
        >
          ✕
        </button>

        <span className="voice-modal__eyebrow">{t(language, "voice.title")}</span>
        <h2 id="voice-modal-title" className="voice-modal__title">
          {status}
        </h2>

        <div
          className={`voice-modal__orb ${isListening ? "is-listening" : ""} ${
            isLoading ? "is-loading" : ""
          }`}
        >
          <span className="voice-modal__pulse" aria-hidden="true" />
          <span className="voice-modal__pulse voice-modal__pulse--delayed" aria-hidden="true" />
          <span className="voice-modal__orb-icon" aria-hidden="true">
            {isLoading ? "⏳" : "🎙️"}
          </span>
          {isListening ? (
            <div className="voice-modal__eq" aria-hidden="true">
              {EQ_BARS.map((weight, index) => (
                <span
                  key={index}
                  style={{
                    height: `${Math.max(16, Math.round((audioLevel || 24) * weight))}%`,
                    animationDelay: `${index * 0.08}s`,
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>

        {isListening ? (
          <div className="voice-modal__meter" aria-label={t(language, "voice.meter")}>
            <div
              className="voice-modal__meter-fill"
              style={{ width: `${Math.max(6, audioLevel)}%` }}
            />
          </div>
        ) : null}

        <p
          className={`voice-modal__helper ${voiceError ? "is-error" : ""}`}
          role={voiceError ? "alert" : "status"}
        >
          {helperText}
        </p>

        <div className="voice-modal__actions">
          {isListening ? (
            <button type="button" className="voice-modal__primary" onClick={onToggleListening}>
              {t(language, "voice.stopSearch")}
            </button>
          ) : !isLoading ? (
            <button
              type="button"
              className="voice-modal__primary"
              onClick={onToggleListening}
              disabled={!isRecognitionSupported}
            >
              {t(language, "voice.tryAgain")}
            </button>
          ) : null}
          <button type="button" className="voice-modal__secondary" onClick={onClose}>
            {t(language, "voice.cancel")}
          </button>
        </div>

        {!isLoading ? (
          <div className="voice-modal__prompts">
            <span>{t(language, "voice.try")}</span>
            <div className="voice-modal__prompt-list">
              {prompts.slice(0, 4).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="chip"
                  onClick={() => onSubmitQuery(item.query)}
                  disabled={isLoading}
                >
                  “{item.label}”
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
