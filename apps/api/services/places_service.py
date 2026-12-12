import json
import math
import os
import urllib.error
import urllib.request


CATEGORIES = {
    "all": {"label": "Todo cercano", "icon": "📍", "color": "#2563eb"},
    "pharmacy": {"label": "Farmacia", "icon": "💊", "color": "#e11d48"},
    "cafe": {"label": "Café", "icon": "☕", "color": "#b45309"},
    "restaurant": {"label": "Comida", "icon": "🍽️", "color": "#ea580c"},
    "hospital": {"label": "Salud", "icon": "🏥", "color": "#dc2626"},
    "atm": {"label": "Cajero", "icon": "🏧", "color": "#0284c7"},
    "supermarket": {"label": "Tienda", "icon": "🛒", "color": "#16a34a"},
    "gas": {"label": "Gasolinera", "icon": "⛽", "color": "#7c3aed"},
}

ENGLISH_CATEGORY_LABELS = {
    "all": "All nearby",
    "pharmacy": "Pharmacy",
    "cafe": "Cafe",
    "restaurant": "Food",
    "hospital": "Healthcare",
    "atm": "ATM",
    "supermarket": "Store",
    "gas": "Gas station",
}

CATEGORY_NEARBY_TYPES = {
    "all": ["pharmacy", "cafe", "restaurant", "atm", "supermarket", "hospital", "gas_station"],
    "pharmacy": ["pharmacy", "drugstore"],
    "cafe": ["cafe", "coffee_shop", "bakery"],
    "restaurant": ["restaurant", "meal_takeaway", "fast_food_restaurant"],
    "hospital": ["hospital", "doctor", "medical_clinic"],
    "atm": ["atm", "bank"],
    "supermarket": ["supermarket", "grocery_store", "convenience_store"],
    "gas": ["gas_station"],
}

GOOGLE_TYPE_TO_UI_CATEGORY = {
    "pharmacy": "pharmacy",
    "drugstore": "pharmacy",
    "cafe": "cafe",
    "coffee_shop": "cafe",
    "bakery": "cafe",
    "restaurant": "restaurant",
    "fast_food_restaurant": "restaurant",
    "meal_takeaway": "restaurant",
    "hospital": "hospital",
    "doctor": "hospital",
    "medical_clinic": "hospital",
    "dentist": "hospital",
    "atm": "atm",
    "bank": "atm",
    "supermarket": "supermarket",
    "grocery_store": "supermarket",
    "convenience_store": "supermarket",
    "gas_station": "gas",
}

PRICE_LEVEL_MAP = {
    "PRICE_LEVEL_FREE": "Gratis",
    "PRICE_LEVEL_INEXPENSIVE": "$",
    "PRICE_LEVEL_MODERATE": "$$",
    "PRICE_LEVEL_EXPENSIVE": "$$$",
    "PRICE_LEVEL_VERY_EXPENSIVE": "$$$$",
}

FIELD_MASK = ",".join(
    [
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.shortFormattedAddress",
        "places.location",
        "places.rating",
        "places.userRatingCount",
        "places.currentOpeningHours.openNow",
        "places.priceLevel",
        "places.primaryType",
        "places.primaryTypeDisplayName",
        "places.googleMapsUri",
    ]
)


def distance_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    radius = 6371000
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return round(radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)))


def _post_places(endpoint: str, body: dict, timeout: int = 10) -> list[dict] | None:
    api_key = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if not api_key:
        return None

    req = urllib.request.Request(
        f"https://places.googleapis.com/v1/{endpoint}",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": FIELD_MASK,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data.get("places", [])
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
        return None


def _normalize_google_place(
    raw: dict,
    origin_lat: float,
    origin_lng: float,
    fallback_category: str,
    language: str = "es",
) -> dict | None:
    loc = raw.get("location") or {}
    p_lat = loc.get("latitude")
    p_lng = loc.get("longitude")
    if p_lat is None or p_lng is None:
        return None

    primary_type = raw.get("primaryType") or ""
    ui_category = GOOGLE_TYPE_TO_UI_CATEGORY.get(primary_type, fallback_category)
    if ui_category not in CATEGORIES:
        ui_category = "all"

    cat_meta = CATEGORIES[ui_category]
    display_name = (raw.get("displayName") or {}).get("text") or "Lugar cercano"
    primary_label = (raw.get("primaryTypeDisplayName") or {}).get("text")
    address = (
        raw.get("shortFormattedAddress")
        or raw.get("formattedAddress")
        or (
            "Address available in Google Maps"
            if language.split("-")[0] != "es"
            else "Dirección disponible en Google Maps"
        )
    )

    dist = distance_meters(origin_lat, origin_lng, float(p_lat), float(p_lng))
    walk_minutes = max(1, round(dist / 78))

    opening = raw.get("currentOpeningHours") or {}
    open_now = opening.get("openNow")
    if open_now is None:
        open_now = True

    rating = raw.get("rating")
    rating_count = raw.get("userRatingCount")
    price_level = PRICE_LEVEL_MAP.get(raw.get("priceLevel"), "")
    if language.split("-")[0] != "es" and raw.get("priceLevel") == "PRICE_LEVEL_FREE":
        price_level = "Free"

    default_reason = (
        f"{dist} meters from your location"
        if language.split("-")[0] != "es"
        else f"A {dist} metros de tu ubicación"
    )
    if rating and rating_count:
        default_reason = (
            f"Rated {rating}★ ({rating_count} reviews), {walk_minutes} min walk."
            if language.split("-")[0] != "es"
            else f"Calificación {rating}★ ({rating_count} reseñas) a {walk_minutes} min caminando."
        )

    return {
        "id": raw.get("id") or f"gm-{p_lat}-{p_lng}",
        "name": display_name,
        "category": ui_category,
        "category_label": primary_label
        or (
            ENGLISH_CATEGORY_LABELS.get(ui_category, "Nearby place")
            if language.split("-")[0] != "es"
            else cat_meta["label"]
        ),
        "category_icon": cat_meta["icon"],
        "category_color": cat_meta["color"],
        "address": address,
        "lat": round(float(p_lat), 6),
        "lng": round(float(p_lng), 6),
        "distance_m": dist,
        "walk_minutes": walk_minutes,
        "rating": rating if rating is not None else ("Nuevo" if language.split("-")[0] == "es" else "New"),
        "rating_count": rating_count or 0,
        "open_now": bool(open_now),
        "price_level": price_level,
        "google_maps_uri": raw.get("googleMapsUri") or "",
        "reason": default_reason,
    }


def search_nearby_by_category(
    lat: float,
    lng: float,
    category: str = "all",
    radius_m: int = 1500,
    language: str = "es",
) -> list[dict] | None:
    """Consulta Places API (New) `searchNearby` para filtros rápidos por categoría."""
    included_types = CATEGORY_NEARBY_TYPES.get(category, CATEGORY_NEARBY_TYPES["all"])
    raw_places = _post_places(
        "places:searchNearby",
        {
            "includedTypes": included_types,
            "maxResultCount": 8,
            "rankPreference": "DISTANCE",
            "languageCode": language,
            "locationRestriction": {
                "circle": {
                    "center": {"latitude": lat, "longitude": lng},
                    "radius": float(radius_m),
                }
            },
        },
    )
    if raw_places is None:
        return None

    normalized = [
        item
        for raw in raw_places
        if (item := _normalize_google_place(raw, lat, lng, category, language)) is not None
    ]
    normalized.sort(key=lambda item: item["distance_m"])
    return normalized[:6]


def search_places_for_intent(
    lat: float,
    lng: float,
    intent: dict,
    language: str = "es",
) -> list[dict] | None:
    """
    Busca lugares reales usando Google Places API (New):
    1. Usa `searchText` con `locationBias` y preferencias extraídas por Gemini.
    2. Si `openNow` dejó 0 resultados, reintenta sin `openNow` para no dejar vacío al usuario.
    3. Si sigue vacío y hay `place_types`, cae a `searchNearby` por distancia.
    """
    search_text = intent.get("search_text") or ""
    category = intent.get("category") or "all"
    radius_m = float(intent.get("radius_m") or 1500)
    open_now = bool(intent.get("open_now", False))
    rank_by = intent.get("rank_by") if intent.get("rank_by") in ("DISTANCE", "RELEVANCE") else "DISTANCE"
    place_types = intent.get("place_types") or []

    body = {
        "textQuery": search_text,
        "languageCode": language,
        "maxResultCount": 8,
        "rankPreference": rank_by,
        "locationBias": {
            "circle": {
                "center": {"latitude": lat, "longitude": lng},
                "radius": radius_m,
            }
        },
    }
    if open_now:
        body["openNow"] = True
    if intent.get("budget_friendly"):
        body["priceLevels"] = ["PRICE_LEVEL_INEXPENSIVE", "PRICE_LEVEL_MODERATE"]

    raw_places = _post_places("places:searchText", body)
    if raw_places is None:
        return None

    # Reintento relajando filtros si la combinación fue demasiado estricta
    if not raw_places and (open_now or intent.get("budget_friendly")):
        relaxed_body = {k: v for k, v in body.items() if k not in ("openNow", "priceLevels")}
        raw_places = _post_places("places:searchText", relaxed_body) or []

    # Respaldo con searchNearby por tipo si searchText no devolvió coincidencias
    if not raw_places and place_types:
        raw_places = _post_places(
            "places:searchNearby",
            {
                "includedTypes": place_types[:5],
                "maxResultCount": 6,
                "rankPreference": "DISTANCE",
                "languageCode": language,
                "locationRestriction": {
                    "circle": {
                        "center": {"latitude": lat, "longitude": lng},
                        "radius": max(radius_m, 2500.0),
                    }
                },
            },
        ) or []

    normalized = [
        item
        for raw in raw_places
        if (item := _normalize_google_place(raw, lat, lng, category, language)) is not None
    ]

    if rank_by == "DISTANCE":
        normalized.sort(key=lambda item: item["distance_m"])

    return normalized[:5]

