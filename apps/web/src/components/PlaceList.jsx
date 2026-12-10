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
      <div className="places-panel">
        <div className="places-empty">Buscando las mejores opciones cercanas para ti...</div>
      </div>
    );
  }

  if (!places.length) {
    return (
      <div className="places-panel">
        <div className="places-empty">
          No encontramos lugares en esta categoría. Prueba preguntando algo distinto con tu voz o elige «Todo cercano».
        </div>
      </div>
    );
  }

  return (
    <div className="places-panel" aria-label="Lugares encontrados">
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
              <span>📍 A {place.distance_m} m ({place.walk_minutes} min caminando)</span>
              <span>★ {place.rating}</span>
              {place.price_level ? <span>{place.price_level}</span> : null}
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

