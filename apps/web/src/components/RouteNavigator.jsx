const TRAVEL_MODES = [
  { id: "WALK", label: "🚶 Caminando" },
  { id: "DRIVE", label: "🚗 En auto" },
  { id: "BICYCLE", label: "🚲 En bici" },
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
  const externalUrl =
    destination.google_maps_uri ||
    `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}`;

  return (
    <section className="route-panel" aria-label="Navegación paso a paso">
      <div className="route-panel__header">
        <div>
          <span className="route-panel__eyebrow">
            {isNavigating ? "🟢 Guía en vivo activa" : "🧭 Ruta trazada"}
          </span>
          <h3 id="route-dialog-title">Hacia {destination.name}</h3>
          {route ? (
            <p className="route-panel__summary">
              {formatDistance(remainingMeters ?? route.distance_m)} · aprox. {route.duration_minutes} min
              {route.source === "google-routes" ? " · Ruta Google Maps" : ""}
            </p>
          ) : null}
        </div>
        <button type="button" className="btn-secondary" onClick={onCloseRoute}>
          ✕ Cerrar ruta
        </button>
      </div>

      <div className="route-modes" role="group" aria-label="Modo de transporte">
        {TRAVEL_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`route-mode-btn ${travelMode === mode.id ? "is-active" : ""}`}
            onClick={() => onChangeTravelMode(mode.id)}
            disabled={isRouteLoading}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {!isRouteLoading ? (
        <div
          className={`route-progress ${arrived ? "is-complete" : ""}`}
          role="progressbar"
          aria-label="Progreso de la ruta"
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
          Calculando el mejor camino...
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
                  ? "¡Llegaste a tu destino!"
                  : `Paso ${activeStepIndex + 1} de ${steps.length} · ${formatDistance(currentStep.distance_m)}`}
              </span>
              <p className="route-current-step__text">
                {arrived
                  ? `Ya estás junto a ${destination.name} (${destination.address}).`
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
              {isNavigating ? "⏹ Pausar guía en vivo" : "▶ Iniciar ruta en vivo"}
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => onSpeakStep(currentStep)}
            >
              🔊 Leer paso
            </button>

            <div className="route-step-arrows">
              <button
                type="button"
                className="btn-secondary"
                disabled={activeStepIndex <= 0}
                onClick={() => onSelectStep(activeStepIndex - 1)}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={activeStepIndex >= steps.length - 1}
                onClick={() => onSelectStep(activeStepIndex + 1)}
              >
                Siguiente →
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
              Abrir también en Google Maps externo ↗
            </a>
          </div>
        </>
      ) : null}
    </section>
  );
}

