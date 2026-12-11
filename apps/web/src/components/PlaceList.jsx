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
}) {
  if (isLoading) {
    return (
      <div className="places-panel" aria-busy="true" aria-label="Buscando lugares cercanos">
        <p className="places-panel__loading-label">Buscando las mejores opciones cerca de ti...</p>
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
          <strong>No encontramos lugares en esta categoría</strong>
          <p>Prueba preguntando algo distinto con tu voz o elige «Todo cercano».</p>
        </div>
      </div>
    );
  }

  return (
    <div className="places-panel" aria-label="Lugares encontrados">
      <div className="places-panel__header">
        <div>
          <span className="section-eyebrow">Cerca de ti</span>
          <h2 className="section-title">Lugares encontrados</h2>
        </div>
        <span className="places-panel__badge">{places.length}</span>
      </div>
      <p className="places-panel__count">Ordenados por cercanía · distancia y tiempo a pie</p>

      {places.map((place, index) => {
        const isSelected = place.id === selectedPlaceId;

        return (
          <article
            key={place.id}
            className={`place-card ${isSelected ? "is-selected" : ""}`}
            onClick={() => onSelectPlace(place.id)}
          >
            <div className="place-card__header">
              <div className="place-card__title-group">
                <span
                  className="category-pill"
                  style={{ "--cat-color": place.category_color || "#2563eb" }}
                >
                  {place.category_icon} {place.category_label}
                </span>
                {index === 0 ? <span className="nearest-pill">Más cercano</span> : null}
              </div>
              <span className={`open-pill ${place.open_now ? "is-open" : "is-closed"}`}>
                {place.open_now ? "Abierto ahora" : "Cerrado"}
              </span>
            </div>

            <h3>{place.name}</h3>

            <div className="place-card__stats">
              <span className="stat-chip">📍 A {place.distance_m} m</span>
              <span className="stat-chip">🚶 {place.walk_minutes} min</span>
              <span className="stat-chip">★ {place.rating}</span>
              {place.price_level ? <span className="stat-chip">{place.price_level}</span> : null}
            </div>

            <p className="place-card__address">{place.address}</p>

            {place.reason ? (
              <p className="place-card__reason">
                <strong>Recomendado:</strong> {place.reason}
              </p>
            ) : null}

            <div className="place-card__actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onSpeakPlace(place)}
              >
                🔊 Escuchar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onStartRoute(place)}
              >
                🧭 Cómo llegar
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
