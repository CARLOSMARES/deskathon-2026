import { LiquiGlass } from "@liqui-design/glass";
import { t } from "../i18n.js";

export default function AssistantBanner({
  lastQuery,
  reply,
  source,
  isSpeaking,
  isSynthesisSupported,
  onSpeakReply,
  onStopSpeaking,
  language = "es",
}) {
  if (!reply) return null;

  const sourceLabelMap = {
    "gemini-places": t(language, "banner.source.gemini"),
    "google-places": t(language, "banner.source.maps"),
    "flask-demo": t(language, "banner.source.flask"),
    gemini: t(language, "banner.source.gemini"),
  };
  const isBackendConnected = Boolean(sourceLabelMap[source]);
  const sourceLabel = sourceLabelMap[source] || t(language, "banner.source.local");

  return (
    <section className={`assistant-banner ${isSpeaking ? "is-speaking" : ""}`} aria-live="polite">
      <LiquiGlass
        className="liqui-glass-host"
        radius={22}
        refraction={60}
        bezel={16}
        blur={2}
        frost={0.42}
        saturation={1.7}
      />
      <div className="assistant-banner__avatar" aria-hidden="true">
        <span>✨</span>
        <span className="assistant-banner__pulse" />
      </div>

      <div className="assistant-banner__content">
        <div className="assistant-banner__meta">
          <span className="assistant-badge">{t(language, "banner.assistant")}</span>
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
              {t(language, "banner.mute")}
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => onSpeakReply(reply, true)}>
              {t(language, "banner.listen")}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
