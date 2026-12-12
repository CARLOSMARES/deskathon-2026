import { LiquiGlass } from "@liqui-design/glass";
import { getQuickPrompts, t } from "../i18n.js";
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
  language = "es",
}) {
  const prompts = getQuickPrompts(language);
  return (
    <section className="voice-hero" aria-label={t(language, "search.voice")}>
      <LiquiGlass
        className="liqui-glass-host"
        radius={28}
        refraction={120}
        bezel={26}
        blur={2}
        frost={0.36}
        saturation={1.6}
      />
      <div className="voice-hero__top">
        <div className="voice-orb-wrap">
          <div className="voice-orb-stack">
            <button
              type="button"
              className={`voice-orb ${isListening ? "is-listening" : ""} ${isLoading ? "is-loading" : ""}`}
              onClick={onOpenVoice}
              aria-haspopup="dialog"
              disabled={isLoading}
              aria-label={t(language, "search.voiceOpen")}
              title={t(language, "search.voiceOpen")}
            >
              <LiquiGlass
                className="liqui-glass-host"
                radius={999}
                corner="round"
                refraction={30}
                bezel={10}
                blur={1}
                frost={0.12}
                specular={0.8}
                dispersion={0.03}
              />
              <span className="voice-orb__ring" aria-hidden="true" />
              <span className="voice-orb__icon" aria-hidden="true">
                🎙️
              </span>
            </button>
            <span className="voice-orb__label">
              {isListening
                ? t(language, "search.voiceListening")
                : t(language, "search.voiceTap")}
            </span>
          </div>

          <div className="voice-orb__copy">
            <h2>
              {isListening
                ? t(language, "search.hearing")
                : isLoading
                  ? t(language, "search.loading")
                  : t(language, "search.prompt")}
            </h2>
            <p>
              {isListening
                ? interimTranscript || t(language, "search.example")
                : isRecognitionSupported
                  ? t(language, "search.voiceHelp")
                  : t(language, "search.textHelp")}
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
          language={language}
        />

        {voiceError && !isListening ? (
          <p className="voice-feedback voice-feedback--warn" role="status">
            {voiceError}
          </p>
        ) : null}
      </div>

      <div className="quick-prompts" aria-label={t(language, "search.examples")}>
        <span className="quick-prompts__label">{t(language, "search.examples")}</span>
        <div className="quick-prompts__list">
          {prompts.map((item) => (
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
