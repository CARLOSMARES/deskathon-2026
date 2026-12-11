import { QUICK_VOICE_PROMPTS } from "@deskathon/shared-js";
import SmartSearchBar from "./SmartSearchBar.jsx";

const EQ_BARS = [0.5, 0.85, 1, 0.65, 0.9, 0.45, 0.75];

export default function VoiceOrb({
  inputText,
  onInputTextChange,
  onSubmitQuery,
  onOpenVoice,
  isListening,
  isLoading,
  audioLevel = 0,
  interimTranscript,
  voiceError,
  isRecognitionSupported,
  places = [],
}) {
  return (
    <section className="voice-hero" aria-label="Búsqueda por voz">
      <div className="voice-hero__top">
        <div className="voice-orb-wrap">
          <div className="voice-orb-stack">
            <button
              type="button"
              className={`voice-orb ${isListening ? "is-listening" : ""} ${isLoading ? "is-loading" : ""}`}
              onClick={onOpenVoice}
              aria-label="Abrir asistente de voz"
              aria-haspopup="dialog"
              disabled={isLoading}
            >
              <span className="voice-orb__ring" aria-hidden="true" />
              <span className="voice-orb__icon" aria-hidden="true">
                🎙️
              </span>
            </button>
            <span className="voice-orb__label">
              {isListening ? "Escuchando..." : "Toca para hablar"}
            </span>
          </div>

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
                  ? "Toca el micrófono y se abrirá el asistente de voz. También puedes escribir abajo."
                  : "Escribe lo que necesitas con la búsqueda inteligente o toca una opción rápida."}
            </p>

            {isListening ? (
              <div className="voice-eq" aria-hidden="true">
                {EQ_BARS.map((weight, index) => (
                  <span
                    key={index}
                    className="voice-eq__bar"
                    style={{
                      height: `${Math.max(18, Math.round((audioLevel || 22) * weight))}%`,
                      animationDelay: `${index * 0.09}s`,
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <SmartSearchBar
          value={inputText}
          onChange={onInputTextChange}
          onSubmitQuery={onSubmitQuery}
          onOpenVoice={onOpenVoice}
          isLoading={isLoading}
          isListening={isListening}
          isRecognitionSupported={isRecognitionSupported}
          places={places}
        />

        {voiceError && !isListening ? (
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
