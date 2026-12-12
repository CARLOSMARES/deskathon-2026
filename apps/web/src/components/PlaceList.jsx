import { LiquiGlass } from "@liqui-design/glass";
import { t } from "../i18n.js";

function PlaceSkeleton() {
  return (
    <div className="place-skeleton" aria-hidden="true">
      <div className="skeleton-row">
        <span className="skeleton-pill skeleton-pill--sm" />
        <span className="skeleton-pill skeleton-pill--xs" />
      </div>
      <span className="skeleton-line skeleton-line--title" />
      <span className="skeleton-line skeleton-line--meta" />
      <span className="skeleton-line skeleton-line--body" />
      <div className="skeleton-row">
        <span className="skeleton-pill" />
        <span className="skeleton-pill skeleton-pill--accent" />
      </div>
    </div>
  );
}

export default function PlaceList({
  places,
  selectedPlaceId,
  onSelectPlace,
  onSpeakPlace,
  onStartRoute,
  isLoading,
  language = "es",
}) {
  if (isLoading) {
    return (
      <div className="places-panel" aria-busy="true" aria-label={t(language, "places.searching")}>
        <p className="places-panel__loading-label">{t(language, "places.loading")}</p>
        {Array.from({ length: 4 }).map((_, index) => (
          <PlaceSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (!places.length) {
    return (
      <div className="places-panel">
        <div className="places-empty">
          <span className="places-empty__icon" aria-hidden="true">
            🗺️
          </span>
          <strong>{t(language, "places.empty.title")}</strong>
          <p>{t(language, "places.empty.body")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="places-panel" aria-label={t(language, "places.label")}>
      <div className="places-panel__header">
        <div>
          <span className="section-eyebrow">{t(language, "places.near")}</span>
          <h2 className="section-title">{t(language, "places.title")}</h2>
        </div>
        <span className="places-panel__badge">{places.length}</span>
      </div>
      <p className="places-panel__count">{t(language, "places.order")}</p>

      {places.map((place, index) => {
        const isSelected = place.id === selectedPlaceId;

        return (
          <article
            key={place.id}
            className={`place-card ${isSelected ? "is-selected" : ""}`}
            onClick={() => onSelectPlace(place.id)}
          >
            <LiquiGlass
              className="liqui-glass-host"
              radius={20}
              refraction={36}
              bezel={12}
              blur={1.5}
              frost={0.42}
              saturation={1.6}
            />
            <div className="place-card__header">
              <div className="place-card__title-group">
                <span
                  className="category-pill"
                  style={{ "--cat-color": place.category_color || "#2563eb" }}
                >
                  {place.category_icon} {t(language, `category.${place.category}`)}
                </span>
                  {index === 0 ? <span className="nearest-pill">{t(language, "places.nearest")}</span> : null}
              </div>
              <span className={`open-pill ${place.open_now ? "is-open" : "is-closed"}`}>
                {place.open_now ? t(language, "places.open") : t(language, "places.closed")}
              </span>
            </div>

            <h3>{place.name}</h3>

            <div className="place-card__stats">
              <span className="stat-chip">📍 {t(language, "places.distance", { distance: place.distance_m })}</span>
              <span className="stat-chip">🚶 {t(language, "places.minutes", { minutes: place.walk_minutes })}</span>
              <span className="stat-chip">★ {place.rating}</span>
              {place.price_level ? <span className="stat-chip">{place.price_level}</span> : null}
            </div>

            <p className="place-card__address">{place.address}</p>

            {place.reason ? (
              <p className="place-card__reason">
                <strong>{t(language, "places.recommended")}</strong> {place.reason}
              </p>
            ) : null}

            <div className="place-card__actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onSpeakPlace(place)}
              >
                {t(language, "places.listen")}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onStartRoute(place)}
              >
                {t(language, "places.directions")}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
