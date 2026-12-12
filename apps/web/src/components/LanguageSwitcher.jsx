import { t } from "../i18n.js";

const OPTIONS = [
  { mode: "es", short: "ES", labelKey: "language.spanish" },
  { mode: "en", short: "EN", labelKey: "language.english" },
  { mode: "system", short: "🌐", labelKey: "language.system" },
];

export default function LanguageSwitcher({ language, mode, onChange }) {
  return (
    <div className="lang-switch" role="group" aria-label={t(language, "app.language")}>
      {OPTIONS.map((option) => {
        const label = t(language, option.labelKey);
        const isActive = mode === option.mode;
        return (
          <button
            key={option.mode}
            type="button"
            className={`lang-switch__btn ${isActive ? "is-active" : ""}`}
            onClick={() => onChange(option.mode)}
            aria-pressed={isActive}
            aria-label={label}
            title={label}
          >
            <span aria-hidden="true">{option.short}</span>
          </button>
        );
      })}
    </div>
  );
}
