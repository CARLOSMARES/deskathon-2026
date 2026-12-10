import { QUICK_VOICE_PROMPTS } from "@deskathon/shared-js";

export default function VoiceOrb({
  inputText,
  onInputTextChange,
  onSubmitQuery,
  isListening,
  isLoading,
  audioLevel = 0,
  interimTranscript,
  voiceError,
  isRecognitionSupported,
  onToggleListening,
}) {
  function handleFormSubmit(event) {
    event.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || isLoading) return;
    onSubmitQuery(cleaned);
  }

  return (
    <section className="voice-hero" aria-label="Búsqueda por voz">
      <div className="voice-hero__top">
        <div className="voice-orb-wrap">
          <button
            type="button"
            className={`voice-orb ${isListening ? "is-listening" : ""} ${isLoading ? "is-loading" : ""}`}
            onClick={onToggleListening}
            aria-label={isListening ? "Detener micrófono" : "Hablar para buscar lugares cercanos"}
            disabled={isLoading}
          >
            <span className="voice-orb__ring" aria-hidden="true" />
            <span className="voice-orb__icon" aria-hidden="true">
              {isListening ? "⏹" : "🎙️"}
            </span>
          </button>
          <div className="voice-orb__copy">
            <h2>
              {isListening
                ? "Te escucho..."
                : isLoading
                  ? "Buscando cerca de ti..."
                  : "Dime qué necesitas encontrar"}
            </h2>
            <p>
              {isListening
                ? interimTranscript || "Habla con naturalidad, por ejemplo: «Necesito una farmacia abierta»"
                : isRecognitionSupported
                  ? "Toca el micrófono y pregunta como si hablaras con una persona."
                  : "Escribe lo que necesitas o toca una opción rápida aquí abajo."}
            </p>
            {isListening ? (
              <div className="mic-meter" aria-label="Nivel de micrófono">
                <div className="mic-meter__fill" style={{ width: `${Math.max(8, audioLevel)}%` }} />
              </div>
            ) : null}
          </div>
        </div>

        <form className="voice-input-bar" onSubmit={handleFormSubmit}>
          <input
            type="text"
            value={isListening && interimTranscript ? interimTranscript : inputText}
            onChange={(e) => onInputTextChange(e.target.value)}
            placeholder="Ej. «¿Dónde hay un café tranquilo con wifi?»"
            aria-label="Escribe lo que buscas cerca de ti"
            disabled={isListening}
          />
          <button type="submit" disabled={isLoading || isListening || !inputText.trim()}>
            {isLoading ? "Buscando..." : "Buscar"}
          </button>
        </form>

        {voiceError ? (
          <p className="voice-feedback voice-feedback--warn" role="status">
            {voiceError}
          </p>
        ) : null}
      </div>

      <div className="quick-prompts" aria-label="Ejemplos rápidos">
        <span className="quick-prompts__label">Prueba diciendo o tocando:</span>
        <div className="quick-prompts__list">
          {QUICK_VOICE_PROMPTS.map((item) => (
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
    </section>
  );
}

