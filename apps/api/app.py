import base64
import os
import re
import unicodedata
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request

from services.gemini_service import (
    analyze_user_query,
    summarize_places_for_user,
    transcribe_and_analyze_audio,
    translate_ui_messages,
)
from services.places_service import (
    CATEGORIES,
    ENGLISH_CATEGORY_LABELS,
    distance_meters,
    search_nearby_by_category,
    search_places_for_intent,
)
from services.routes_service import compute_fallback_route, compute_google_route


_BASE_DIR = Path(__file__).resolve().parent
load_dotenv(_BASE_DIR / ".env")
load_dotenv(_BASE_DIR.parent.parent / ".env")

app = Flask(__name__)

DEFAULT_LAT = 19.4117
DEFAULT_LNG = -99.1677
ENGLISH_DEMO_REASONS = {
    "place-pharmacy-1": "Open 24 hours with quick service close to your current location.",
    "place-pharmacy-2": "Affordable prices with a doctor's office next door.",
    "place-cafe-1": "A quiet atmosphere with comfortable tables, outlets, and reliable Wi-Fi.",
    "place-cafe-2": "Great coffee to go when you need something quick and affordable.",
    "place-food-1": "Generous, affordable home-style food.",
    "place-food-2": "A popular local spot with quick service and affordable prices.",
    "place-atm-1": "A well-lit area with three ATMs available around the clock.",
    "place-hospital-1": "General medical care and minor urgent care without an appointment.",
    "place-super-1": "Nearby for water, basic groceries, or a quick snack.",
    "place-gas-1": "Open 24 hours with a convenience store and tire services.",
}

DEMO_TEMPLATES = [
    {
        "id": "place-pharmacy-1",
        "name": "Farmacia San Pablo 24h",
        "category": "pharmacy",
        "address": "Av. México 118",
        "d_lat": 0.0018,
        "d_lng": 0.0014,
        "rating": 4.7,
        "open_now": True,
        "price_level": "$$",
        "tags": ["farmacia", "medicina", "pastilla", "receta", "24 horas", "abierta", "salud"],
        "reason": "Abierta las 24 horas, con atención rápida y muy cerca de tu punto actual.",
    },
    {
        "id": "place-pharmacy-2",
        "name": "Farmacia del Ahorro Express",
        "category": "pharmacy",
        "address": "Calle Sonora 45",
        "d_lat": -0.0024,
        "d_lng": 0.0021,
        "rating": 4.4,
        "open_now": True,
        "price_level": "$",
        "tags": ["farmacia", "barata", "genericos", "consultorio", "abierta", "medico"],
        "reason": "Precios accesibles y cuenta con consultorio médico al lado.",
    },
    {
        "id": "place-cafe-1",
        "name": "Café Ninfa & WiFi",
        "category": "cafe",
        "address": "Calle Amsterdam 82",
        "d_lat": 0.0012,
        "d_lng": -0.0019,
        "rating": 4.8,
        "open_now": True,
        "price_level": "$$",
        "tags": ["cafe", "cafeteria", "tranquilo", "trabajar", "wifi", "desayuno"],
        "reason": "Ambiente tranquilo, mesas cómodas, enchufes y WiFi estable.",
    },
    {
        "id": "place-food-1",
        "name": "Fonda La Esquina",
        "category": "restaurant",
        "address": "Calle Chilpancingo 19",
        "d_lat": 0.0029,
        "d_lng": -0.0012,
        "rating": 4.7,
        "open_now": True,
        "price_level": "$",
        "tags": ["comida", "comer", "barato", "economico", "menu", "hambre", "almuerzo"],
        "reason": "Comida casera abundante y económica, ideal si buscas comer bien sin gastar mucho.",
    },
    {
        "id": "place-atm-1",
        "name": "Cajero BBVA · Sucursal Parque",
        "category": "atm",
        "address": "Av. Insurgentes 410",
        "d_lat": 0.0009,
        "d_lng": 0.0033,
        "rating": 4.2,
        "open_now": True,
        "price_level": "",
        "tags": ["cajero", "efectivo", "dinero", "banco", "retirar", "tarjeta"],
        "reason": "Zona iluminada con 3 cajeros disponibles las 24 horas.",
    },
    {
        "id": "place-hospital-1",
        "name": "Clínica Médica Familiar",
        "category": "hospital",
        "address": "Calle Bajío 215",
        "d_lat": 0.0041,
        "d_lng": 0.0024,
        "rating": 4.5,
        "open_now": True,
        "price_level": "$$",
        "tags": ["clinica", "hospital", "doctor", "medico", "urgencias", "emergencia", "salud"],
        "reason": "Atención médica general y urgencias leves sin necesidad de cita.",
    },
    {
        "id": "place-super-1",
        "name": "Mini Súper La Palma",
        "category": "supermarket",
        "address": "Calle Campeche 64",
        "d_lat": -0.0016,
        "d_lng": 0.0011,
        "rating": 4.3,
        "open_now": True,
        "price_level": "$",
        "tags": ["tienda", "agua", "super", "supermercado", "compras", "abarrotes"],
        "reason": "Muy cerca para comprar agua, despensa básica o snacks rápido.",
    },
    {
        "id": "place-gas-1",
        "name": "Estación de Servicio Central",
        "category": "gas",
        "address": "Av. Nuevo León 280",
        "d_lat": -0.0042,
        "d_lng": 0.0036,
        "rating": 4.1,
        "open_now": True,
        "price_level": "$$",
        "tags": ["gasolina", "gasolinera", "combustible", "auto", "carro", "llantas"],
        "reason": "Abierta 24 horas con tienda de conveniencia y calibración de llantas.",
    },
]

CATEGORY_HINTS = [
    ("pharmacy", ("farmacia", "medicina", "medicamento", "pastilla", "jarabe", "receta", "dolor")),
    ("cafe", ("cafe", "cafeteria", "capuchino", "latte", "wifi", "trabajar")),
    ("restaurant", ("comer", "comida", "hambre", "tacos", "restaurante", "cenar", "desayuno", "almuerzo")),
    ("atm", ("cajero", "dinero", "efectivo", "banco", "retirar")),
    ("hospital", ("hospital", "clinica", "doctor", "medico", "urgencias", "emergencia")),
    ("supermarket", ("tienda", "super", "supermercado", "agua", "abarrotes", "comprar")),
    ("gas", ("gasolina", "gasolinera", "combustible", "tanque", "llanta")),
]


def _normalize(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _parse_coordinates(raw_lat, raw_lng) -> tuple[float, float]:
    try:
        lat = float(raw_lat) if raw_lat is not None else DEFAULT_LAT
        lng = float(raw_lng) if raw_lng is not None else DEFAULT_LNG
    except (TypeError, ValueError):
        return DEFAULT_LAT, DEFAULT_LNG
    return lat, lng


def _normalize_language(raw_language) -> str:
    candidate = str(raw_language or request.accept_languages.best or "es").strip().replace("_", "-")
    if len(candidate) > 35 or not re.fullmatch(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*", candidate):
        return "es"
    parts = candidate.split("-")
    return "-".join(
        [parts[0].lower()]
        + [
            part.title()
            if len(part) == 4 and part.isalpha()
            else part.upper()
            if (len(part) == 2 and part.isalpha()) or (len(part) == 3 and part.isdigit())
            else part.lower()
            for part in parts[1:]
        ]
    )


def _is_spanish(language: str) -> bool:
    return language.split("-")[0].lower() == "es"


def _build_demo_places(lat: float, lng: float, language: str = "es") -> list[dict]:
    places = []
    for tpl in DEMO_TEMPLATES:
        p_lat = round(lat + tpl["d_lat"], 6)
        p_lng = round(lng + tpl["d_lng"], 6)
        dist = distance_meters(lat, lng, p_lat, p_lng)
        meta = CATEGORIES.get(tpl["category"], CATEGORIES["all"])
        places.append(
            {
                "id": tpl["id"],
                "name": tpl["name"],
                "category": tpl["category"],
                "category_label": (
                    ENGLISH_CATEGORY_LABELS.get(tpl["category"], "Nearby place")
                    if not _is_spanish(language)
                    else meta["label"]
                ),
                "category_icon": meta["icon"],
                "category_color": meta["color"],
                "address": tpl["address"],
                "lat": p_lat,
                "lng": p_lng,
                "distance_m": dist,
                "walk_minutes": max(1, round(dist / 78)),
                "rating": tpl["rating"],
                "open_now": tpl["open_now"],
                "price_level": tpl["price_level"],
                "tags": tpl["tags"],
                "reason": ENGLISH_DEMO_REASONS.get(tpl["id"], tpl["reason"])
                if not _is_spanish(language)
                else tpl["reason"],
            }
        )
    places.sort(key=lambda item: item["distance_m"])
    return places


def _fallback_intent(query: str, radius_m: int) -> dict:
    normalized = _normalize(query)
    detected_category = "all"
    for category, terms in CATEGORY_HINTS:
        if any(term in normalized for term in terms):
            detected_category = category
            break

    if detected_category == "all":
        english_hints = [
            ("pharmacy", ("pharmacy", "medicine", "drugstore")),
            ("cafe", ("coffee", "cafe", "tea", "wifi")),
            ("restaurant", ("food", "restaurant", "eat", "dinner", "lunch")),
            ("atm", ("atm", "cash", "bank")),
            ("hospital", ("hospital", "clinic", "doctor", "medical", "health")),
            ("supermarket", ("store", "supermarket", "grocery", "shop")),
            ("gas", ("gas station", "fuel")),
        ]
        for category, terms in english_hints:
            if any(term in normalized for term in terms):
                detected_category = category
                break

    return {
        "search_text": query,
        "category": detected_category,
        "place_types": [],
        "open_now": any(word in normalized for word in ("abiert", "24", "ahora", "open", "now")),
        "budget_friendly": any(word in normalized for word in ("barat", "economic", "cheap", "affordable")),
        "rank_by": "DISTANCE",
        "radius_m": radius_m,
    }


def _default_reply(places: list[dict], category: str, language: str = "es") -> str:
    if not places:
        return (
            "I couldn't find nearby places matching that description. Try phrasing it another way."
            if not _is_spanish(language)
            else "No encontré lugares cercanos con esa descripción. Intenta decirlo de otra forma."
        )
    first = places[0]
    if not _is_spanish(language):
        noun = "option" if len(places) == 1 else "options"
        category_label = ENGLISH_CATEGORY_LABELS.get(category, "").lower()
        category_text = f" in {category_label}" if category != "all" and category_label else ""
        return (
            f"I found {len(places)} nearby {noun}{category_text}. "
            f"The closest is {first['name']}, {first['distance_m']} meters away "
            f"(about a {first['walk_minutes']}-minute walk)."
        )
    noun = "opción" if len(places) == 1 else "opciones"
    cat_label = CATEGORIES.get(category, {}).get("label", "").lower()
    cat_text = f" en {cat_label}" if category != "all" and cat_label else ""
    return (
        f"Encontré {len(places)} {noun} cerca de ti{cat_text}. "
        f"La más cercana es {first['name']}, a {first['distance_m']} metros "
        f"(unos {first['walk_minutes']} minutos caminando)."
    )


def _localize_dynamic_places(query: str, places: list[dict], language: str) -> dict | None:
    if language.split("-")[0] in ("en", "es"):
        return None
    summary = summarize_places_for_user(query, places, language)
    if summary:
        reasons = summary.get("reasons", {})
        for place in places:
            if place["id"] in reasons:
                place["reason"] = reasons[place["id"]]
    return summary


@app.get("/api/health")
def health():
    gemini_ok = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    maps_ok = bool(os.environ.get("GOOGLE_MAPS_API_KEY", "").strip())
    return jsonify(
        {
            "status": "ok",
            "mode": "live" if (gemini_ok and maps_ok) else "demo",
            "gemini_configured": gemini_ok,
            "maps_configured": maps_ok,
            "gemini_model": os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        }
    )


@app.get("/api/config")
def frontend_config():
    """Configuración pública necesaria para inicializar Google Maps en el navegador."""
    return jsonify(
        {
            "google_maps_api_key": os.environ.get("GOOGLE_MAPS_API_KEY", "").strip(),
            "gemini_configured": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
        }
    )


@app.post("/api/translations")
def ui_translations():
    payload = request.get_json(silent=True) or {}
    language = _normalize_language(payload.get("language"))
    messages = payload.get("messages")
    if (
        not isinstance(messages, dict)
        or not 1 <= len(messages) <= 400
        or any(
            not isinstance(key, str)
            or not isinstance(value, str)
            or len(key) > 128
            for key, value in messages.items()
        )
        or sum(len(key) + len(value) for key, value in messages.items()) > 50000
    ):
        return jsonify({"error": "A valid interface message catalog is required."}), 400

    translations = translate_ui_messages(messages, language)
    if translations is None:
        return jsonify({"error": "Translations are unavailable. Check the Gemini API configuration and try again."}), 503
    return jsonify({"messages": translations})


@app.get("/api/places/nearby")
def nearby_places():
    lat, lng = _parse_coordinates(request.args.get("lat"), request.args.get("lng"))
    category = (request.args.get("category") or "all").strip().lower()
    if category not in CATEGORIES:
        category = "all"

    language = _normalize_language(request.args.get("language"))
    real_places = search_nearby_by_category(lat, lng, category=category, language=language)
    if real_places is not None:
        _localize_dynamic_places("Show these nearby places", real_places, language)
        return jsonify(
            {
                "origin": {"lat": lat, "lng": lng},
                "category": category,
                "places": real_places,
                "source": "google-places",
            }
        )

    places = _build_demo_places(lat, lng, language)
    if category != "all":
        places = [place for place in places if place["category"] == category]
    _localize_dynamic_places("Show these nearby places", places, language)

    return jsonify(
        {
            "origin": {"lat": lat, "lng": lng},
            "category": category,
            "places": places,
            "source": "flask-demo",
        }
    )


def _execute_search(query: str, lat: float, lng: float, intent: dict, language: str = "es") -> dict:
    """Ejecuta la búsqueda en Google Places y genera la respuesta amigable con Gemini (con respaldo demo)."""
    places = search_places_for_intent(lat, lng, intent, language)
    if places is not None:
        summary = summarize_places_for_user(query, places, language)
        if summary:
            reasons = summary.get("reasons", {})
            for place in places:
                if place["id"] in reasons:
                    place["reason"] = reasons[place["id"]]
            assistant_reply = summary.get("assistant_reply") or _default_reply(
                places,
                intent["category"],
                language,
            )
            source = "gemini-places"
        else:
            assistant_reply = _default_reply(places, intent["category"], language)
            source = "google-places"

        return {
            "query": query,
            "transcript": query,
            "intent": intent,
            "assistant_reply": assistant_reply,
            "places": places,
            "source": source,
        }

    all_demo = _build_demo_places(lat, lng, language)
    matched = all_demo
    if intent["category"] != "all":
        matched = [p for p in matched if p["category"] == intent["category"]]
    else:
        normalized = _normalize(query)
        words = [w for w in normalized.split() if len(w) > 2]
        by_kw = [
            p
            for p in all_demo
            if any(w in _normalize(f"{p['name']} {p['category_label']} {' '.join(p['tags'])} {p['reason']}") for w in words)
        ]
        if by_kw:
            matched = by_kw

    top_places = (matched or all_demo)[:5]
    summary = _localize_dynamic_places(query, top_places, language)
    return {
        "query": query,
        "transcript": query,
        "intent": intent,
        "assistant_reply": (
            summary.get("assistant_reply")
            if summary and summary.get("assistant_reply")
            else _default_reply(top_places, intent["category"], language)
        ),
        "places": top_places,
        "source": "flask-demo",
    }


@app.post("/api/voice-search")
def voice_search():
    payload = request.get_json(silent=True) or {}
    query = str(payload.get("query") or "").strip()
    lat, lng = _parse_coordinates(payload.get("lat"), payload.get("lng"))
    language = _normalize_language(payload.get("language"))
    try:
        radius_m = int(payload.get("radius_m") or 1500)
    except (TypeError, ValueError):
        radius_m = 1500

    if not query:
        return jsonify({"error": "El campo 'query' es obligatorio." if _is_spanish(language) else "The 'query' field is required."}), 400

    intent = analyze_user_query(query, language) or _fallback_intent(query, radius_m)
    return jsonify(_execute_search(query, lat, lng, intent, language))


@app.post("/api/voice-audio")
def voice_audio():
    """
    Recibe audio de voz (multipart/form-data campo 'audio' o JSON 'audio_base64'),
    lo transcribe a texto con Gemini y busca lugares cercanos con Google Places API.
    """
    audio_bytes = b""
    mime_type = "audio/webm"
    raw_lat = None
    raw_lng = None
    raw_language = "es"

    if "audio" in request.files:
        uploaded = request.files["audio"]
        audio_bytes = uploaded.read()
        mime_type = uploaded.mimetype or request.form.get("mime_type") or "audio/webm"
        raw_lat = request.form.get("lat")
        raw_lng = request.form.get("lng")
        raw_language = request.form.get("language")
    else:
        payload = request.get_json(silent=True) or {}
        b64_data = str(payload.get("audio_base64") or "").strip()
        if b64_data:
            try:
                audio_bytes = base64.b64decode(b64_data)
            except ValueError:
                audio_bytes = b""
        mime_type = str(payload.get("mime_type") or "audio/webm")
        raw_lat = payload.get("lat")
        raw_lng = payload.get("lng")
        raw_language = payload.get("language")

    if not audio_bytes:
        language = _normalize_language(raw_language)
        return jsonify({"error": "No se recibió audio para procesar." if _is_spanish(language) else "No audio was received."}), 400

    language = _normalize_language(raw_language)
    app.logger.info("Audio recibido: %s bytes (%s)", len(audio_bytes), mime_type)
    lat, lng = _parse_coordinates(raw_lat, raw_lng)
    analyzed = transcribe_and_analyze_audio(audio_bytes, mime_type=mime_type, language=language)
    if not analyzed:
        return jsonify(
            {
                "error": (
                    "Gemini couldn't process the audio. Check your connection or API key."
                    if not _is_spanish(language)
                    else "No se pudo procesar el audio con Gemini. Verifica tu conexión o API key."
                )
            }
        ), 502

    transcript = analyzed["transcript"]
    if not transcript or transcript.upper() == "SILENCIO":
        return jsonify(
            {
                "error": (
                    "No clear speech was detected. Try speaking a little closer to the microphone."
                    if not _is_spanish(language)
                    else "No se detectó voz clara en el audio. Intenta hablar un poco más cerca del micrófono."
                )
            }
        ), 400

    return jsonify(_execute_search(transcript, lat, lng, analyzed["intent"], language))


@app.post("/api/route")
def route_directions():
    """Calcula la ruta paso a paso entre la ubicación actual y el lugar elegido."""
    payload = request.get_json(silent=True) or {}
    try:
        origin_lat = float(payload["origin_lat"])
        origin_lng = float(payload["origin_lng"])
        dest_lat = float(payload["dest_lat"])
        dest_lng = float(payload["dest_lng"])
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Coordenadas de origen y destino inválidas."}), 400

    travel_mode = str(payload.get("travel_mode") or "WALK").upper()
    language = _normalize_language(payload.get("language"))
    route = compute_google_route(
        origin_lat,
        origin_lng,
        dest_lat,
        dest_lng,
        travel_mode=travel_mode,
        language=language,
    )
    if route is None:
        route = compute_fallback_route(
            origin_lat,
            origin_lng,
            dest_lat,
            dest_lng,
            travel_mode=travel_mode,
            language=language,
        )
    return jsonify(route)


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=os.environ.get("FLASK_DEBUG") == "1",
    )
