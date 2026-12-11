import { useEffect, useRef } from "react";
import { QUICK_VOICE_PROMPTS } from "@deskathon/shared-js";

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

  const transcript = (interimTranscript || "").trim();
  const status = isLoading
    ? "Procesando tu voz..."
    : isListening
      ? "Te escucho..."
      : voiceError
        ? "Necesito otro intento"
        : "Listo para escuchar";
  const helperText = !isRecognitionSupported
    ? "Tu navegador no admite micrófono. Cierra este cuadro y escribe tu búsqueda con la búsqueda inteligente."
    : voiceError
      ? voiceError
      : isListening
        ? transcript || "Habla con naturalidad. Por ejemplo: «Necesito una farmacia abierta»."
        : isLoading
          ? "Estoy convirtiendo tu voz y buscando los mejores lugares para ti."
          : "Toca «Volver a hablar» para dictar otra búsqueda.";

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
          aria-label="Cerrar asistente de voz"
        >
          ✕
        </button>

        <span className="voice-modal__eyebrow">Asistente de voz</span>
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
          <div className="voice-modal__meter" aria-label="Nivel de micrófono">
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
              Detener y buscar
            </button>
          ) : !isLoading ? (
            <button
              type="button"
              className="voice-modal__primary"
              onClick={onToggleListening}
              disabled={!isRecognitionSupported}
            >
              Volver a hablar
            </button>
          ) : null}
          <button type="button" className="voice-modal__secondary" onClick={onClose}>
            Cancelar
          </button>
        </div>

        {!isLoading ? (
          <div className="voice-modal__prompts">
            <span>O prueba con:</span>
            <div className="voice-modal__prompt-list">
              {QUICK_VOICE_PROMPTS.slice(0, 4).map((item) => (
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
