export default function AssistantBanner({
  lastQuery,
  reply,
  source,
  isSpeaking,
  isSynthesisSupported,
  onSpeakReply,
  onStopSpeaking,
}) {
  if (!reply) return null;

  const sourceLabelMap = {
    "gemini-places": "Gemini + Google Maps",
    "google-places": "Google Maps",
    "flask-demo": "API Flask (Demo)",
    gemini: "Gemini + Google Maps",
  };
  const isBackendConnected = Boolean(sourceLabelMap[source]);
  const sourceLabel = sourceLabelMap[source] || "Modo Demo Local";

  return (
    <section className={`assistant-banner ${isSpeaking ? "is-speaking" : ""}`} aria-live="polite">
      <div className="assistant-banner__avatar" aria-hidden="true">
        <span>✨</span>
        <span className="assistant-banner__pulse" />
      </div>

      <div className="assistant-banner__content">
        <div className="assistant-banner__meta">
          <span className="assistant-badge">Asistente VozMaps</span>
          {lastQuery ? <span className="assistant-query">“{lastQuery}”</span> : null}
          <span className={`source-pill ${isBackendConnected ? "is-api" : "is-local"}`}>
            {sourceLabel}
          </span>
        </div>
        <p className="assistant-banner__text">{reply}</p>
      </div>

      {isSynthesisSupported ? (
        <div className="assistant-banner__actions">
          {isSpeaking ? (
            <button type="button" className="btn-secondary" onClick={onStopSpeaking}>
              🔇 Silenciar voz
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => onSpeakReply(reply, true)}>
              🔊 Escuchar respuesta
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
