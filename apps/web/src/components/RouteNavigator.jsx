import { t } from "../i18n.js";

const TRAVEL_MODES = [
  { id: "WALK", labelKey: "route.walk" },
  { id: "DRIVE", labelKey: "route.drive" },
  { id: "BICYCLE", labelKey: "route.bicycle" },
];

const MANEUVER_ICONS = {
  DEPART: "🧭",
  STRAIGHT: "↑",
  NAME_CHANGE: "↑",
  TURN_LEFT: "↰",
  TURN_SHARP_LEFT: "↰",
  TURN_SLIGHT_LEFT: "↖",
  KEEP_LEFT: "↖",
  TURN_RIGHT: "↱",
  TURN_SHARP_RIGHT: "↱",
  TURN_SLIGHT_RIGHT: "↗",
  KEEP_RIGHT: "↗",
  UTURN_LEFT: "↩",
  UTURN_RIGHT: "↪",
  ROUNDABOUT_LEFT: "↺",
  ROUNDABOUT_RIGHT: "↻",
};

function formatDistance(meters = 0) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${meters} m`;
}

export default function RouteNavigator({
  destination,
  route,
  activeStepIndex,
  onSelectStep,
  travelMode,
  onChangeTravelMode,
  isNavigating,
  isRouteLoading,
  remainingMeters,
  arrived,
  onToggleLiveNavigation,
  onSpeakStep,
  onCloseRoute,
  language = "es",
}) {
  if (!destination) return null;

  const steps = route?.steps || [];
  const currentStep = steps[activeStepIndex] || steps[0];
  const maneuverIcon = arrived ? "🏁" : MANEUVER_ICONS[currentStep?.maneuver] || "↑";
  const progressPct = arrived
    ? 100
    : steps.length > 1
      ? Math.round((activeStepIndex / (steps.length - 1)) * 100)
      : 0;
  const googleTravelMode =
    travelMode === "DRIVE" ? "driving" : travelMode === "BICYCLE" ? "bicycling" : "walking";
  const externalUrl =
    destination.google_maps_uri ||
    `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=${googleTravelMode}`;

  return (
    <section className="route-panel" aria-label={t(language, "route.label")}>
      <div className="route-panel__header">
        <div>
          <span className="route-panel__eyebrow">
            {isNavigating ? t(language, "route.live") : t(language, "route.plotted")}
          </span>
          <h3 id="route-dialog-title">{t(language, "route.toward", { name: destination.name })}</h3>
          {route ? (
            <p className="route-panel__summary">
              {formatDistance(remainingMeters ?? route.distance_m)}
              {t(language, "route.minutes", { minutes: route.duration_minutes })}
              {route.source === "google-routes" ? t(language, "route.google") : ""}
            </p>
          ) : null}
        </div>
        <button type="button" className="btn-secondary" onClick={onCloseRoute}>
          {t(language, "route.close")}
        </button>
      </div>

      <div className="route-modes" role="group" aria-label={t(language, "route.modes")}>
        {TRAVEL_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`route-mode-btn ${travelMode === mode.id ? "is-active" : ""}`}
            onClick={() => onChangeTravelMode(mode.id)}
            disabled={isRouteLoading}
          >
            {t(language, mode.labelKey)}
          </button>
        ))}
      </div>

      {!isRouteLoading ? (
        <div
          className={`route-progress ${arrived ? "is-complete" : ""}`}
          role="progressbar"
          aria-label={t(language, "route.progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
        >
          <div className="route-progress__fill" style={{ width: `${progressPct}%` }} />
        </div>
      ) : null}

      {isRouteLoading ? (
        <div className="route-loading">
          <span className="route-loading__spinner" aria-hidden="true" />
          {t(language, "route.loading")}
        </div>
      ) : currentStep ? (
        <>
          <div className={`route-current-step ${arrived ? "is-arrived" : ""}`}>
            <div className="route-current-step__icon" aria-hidden="true">
              {maneuverIcon}
            </div>
            <div className="route-current-step__body">
              <span className="route-current-step__counter">
                {arrived
                  ? t(language, "route.arrived")
                  : t(language, "route.stepCount", {
                    current: activeStepIndex + 1,
                    total: steps.length,
                    distance: formatDistance(currentStep.distance_m),
                  })}
              </span>
              <p className="route-current-step__text">
                {arrived
                  ? t(language, "route.alreadyAt", {
                    name: destination.name,
                    address: destination.address,
                  })
                  : currentStep.instruction}
              </p>
            </div>
          </div>

          <div className="route-controls">
            <button
              type="button"
              className={`btn-primary ${isNavigating ? "is-live-nav" : ""}`}
              onClick={onToggleLiveNavigation}
            >
              {isNavigating ? t(language, "route.pause") : t(language, "route.start")}
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => onSpeakStep(currentStep)}
            >
              {t(language, "route.readStep")}
            </button>

            <div className="route-step-arrows">
              <button
                type="button"
                className="btn-secondary"
                disabled={activeStepIndex <= 0}
                onClick={() => onSelectStep(activeStepIndex - 1)}
              >
                {t(language, "route.previous")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={activeStepIndex >= steps.length - 1}
                onClick={() => onSelectStep(activeStepIndex + 1)}
              >
                {t(language, "route.next")}
              </button>
            </div>
          </div>

          <ol className="route-steps-list">
            {steps.map((step, idx) => (
              <li key={step.index ?? idx}>
                <button
                  type="button"
                  className={`route-step-item ${idx === activeStepIndex ? "is-active" : ""} ${idx < activeStepIndex ? "is-done" : ""}`}
                  onClick={() => onSelectStep(idx)}
                >
                  <span className="route-step-item__num">{idx + 1}</span>
                  <span className="route-step-item__text">{step.instruction}</span>
                  <span className="route-step-item__dist">{formatDistance(step.distance_m)}</span>
                </button>
              </li>
            ))}
          </ol>

          <div className="route-panel__footer">
            <a href={externalUrl} target="_blank" rel="noreferrer">
              {t(language, "route.external")}
            </a>
          </div>
        </>
      ) : null}
    </section>
  );
}

