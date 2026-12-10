import base64
import json
import os
import urllib.error
import urllib.request


VALID_CATEGORIES = ("all", "pharmacy", "cafe", "restaurant", "hospital", "atm", "supermarket", "gas")

DEFAULT_PLACE_TYPES_BY_CATEGORY = {
    "pharmacy": ["pharmacy"],
    "cafe": ["cafe", "coffee_shop"],
    "restaurant": ["restaurant"],
    "hospital": ["hospital", "doctor"],
    "atm": ["atm", "bank"],
    "supermarket": ["supermarket", "convenience_store"],
    "gas": ["gas_station"],
}


def _call_gemini_parts(
    parts: list[dict],
    response_schema: dict,
    timeout: int = 15,
    models: list[str] | None = None,
) -> dict | None:
    """Llama a Gemini REST API enviando texto o audio y esperando JSON estructurado."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    configured_model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    if models is not None:
        candidate_models = models
    else:
        candidate_models = [configured_model]
        if configured_model != "gemini-2.5-flash":
            candidate_models.append("gemini-2.5-flash")

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": response_schema,
        },
    }

    encoded = json.dumps(payload).encode("utf-8")

    for model in candidate_models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        req = urllib.request.Request(
            url,
            data=encoded,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
        except (urllib.error.HTTPError, urllib.error.URLError, KeyError, IndexError, ValueError):
            continue

    return None


def _call_gemini_json(prompt: str, response_schema: dict, timeout: int = 12) -> dict | None:
    return _call_gemini_parts([{"text": prompt}], response_schema, timeout=timeout)


def analyze_user_query(query: str) -> dict | None:
    """
    Usa Gemini para traducir una petición natural en español (incluso coloquial o por síntomas/necesidad)
    a parámetros precisos para Google Places API (New).
    """
    schema = {
        "type": "OBJECT",
        "properties": {
            "search_text": {"type": "STRING"},
            "category": {"type": "STRING", "enum": list(VALID_CATEGORIES)},
            "place_types": {"type": "ARRAY", "items": {"type": "STRING"}},
            "open_now": {"type": "BOOLEAN"},
            "budget_friendly": {"type": "BOOLEAN"},
            "rank_by": {"type": "STRING", "enum": ["DISTANCE", "RELEVANCE"]},
            "radius_m": {"type": "INTEGER"},
        },
        "required": ["search_text", "category", "place_types", "open_now", "budget_friendly", "rank_by", "radius_m"],
    }

    prompt = (
        "Eres el intérprete de intención de VozMaps, un asistente de mapas por voz en español para personas sin conocimientos técnicos.\n"
        f"Petición del usuario: {json.dumps(query, ensure_ascii=False)}\n\n"
        "Instrucciones:\n"
        "- Convierte necesidades humanas o coloquiales en una búsqueda clara para Google Maps en español (search_text). "
        "Ejemplos: 'me duele la cabeza' -> 'farmacia', 'sacar feria/efectivo' -> 'cajero automático', "
        "'café tranqui con compu' -> 'cafetería tranquila con wifi', 'algo barato para cenar' -> 'restaurante económico', "
        "'se me ponchó una llanta' -> 'vulcanizadora o taller mecánico'.\n"
        "- category debe ser una de: all, pharmacy, cafe, restaurant, hospital, atm, supermarket, gas. Usa 'all' si es otro giro (ej. parque, ferretería, veterinaria).\n"
        "- place_types: lista de tipos válidos de Google Places API (New) en inglés si aplica claramente (ej. ['pharmacy'], ['cafe'], ['restaurant'], ['atm'], ['hospital'], ['supermarket'], ['gas_station']), o [] si conviene búsqueda abierta por texto.\n"
        "- open_now: true si pide algo abierto ahora, urgente o 24 horas.\n"
        "- budget_friendly: true si pide algo barato o económico.\n"
        "- rank_by: 'DISTANCE' si busca lo más cercano o urgente; 'RELEVANCE' si prioriza calidad, ambiente o características específicas.\n"
        "- radius_m: entero entre 800 y 3500 según la urgencia o especificidad (1500 por defecto)."
    )

    result = _call_gemini_json(prompt, schema)
    if not result:
        return None

    category = result.get("category") if result.get("category") in VALID_CATEGORIES else "all"
    radius_m = int(result.get("radius_m") or 1500)
    radius_m = max(600, min(5000, radius_m))

    return {
        "search_text": (result.get("search_text") or query).strip(),
        "category": category,
        "place_types": result.get("place_types") or DEFAULT_PLACE_TYPES_BY_CATEGORY.get(category, []),
        "open_now": bool(result.get("open_now", False)),
        "budget_friendly": bool(result.get("budget_friendly", False)),
        "rank_by": result.get("rank_by") if result.get("rank_by") in ("DISTANCE", "RELEVANCE") else "DISTANCE",
        "radius_m": radius_m,
    }


def transcribe_and_analyze_audio(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict | None:
    """
    Recibe el audio grabado del usuario, lo convierte a texto en español con Gemini
    y extrae en el mismo paso la intención estructurada para Google Places.
    """
    if not audio_bytes:
        return None

    clean_mime = (mime_type or "audio/webm").split(";")[0].strip() or "audio/webm"
    audio_b64 = base64.b64encode(audio_bytes).decode("ascii")

    schema = {
        "type": "OBJECT",
        "properties": {
            "transcript": {"type": "STRING"},
            "search_text": {"type": "STRING"},
            "category": {"type": "STRING", "enum": list(VALID_CATEGORIES)},
            "place_types": {"type": "ARRAY", "items": {"type": "STRING"}},
            "open_now": {"type": "BOOLEAN"},
            "budget_friendly": {"type": "BOOLEAN"},
            "rank_by": {"type": "STRING", "enum": ["DISTANCE", "RELEVANCE"]},
            "radius_m": {"type": "INTEGER"},
        },
        "required": [
            "transcript",
            "search_text",
            "category",
            "place_types",
            "open_now",
            "budget_friendly",
            "rank_by",
            "radius_m",
        ],
    }

    prompt = (
        "Escucha con atención el audio de voz del usuario en español (puede venir de un micrófono con voz baja o algo de ruido ambiente).\n"
        "1. Haz tu mejor esfuerzo por transcribir exactamente lo que dijo en 'transcript'. "
        "Solo devuelve '' si el audio es silencio total sin ninguna palabra.\n"
        "2. Interpreta lo que necesita encontrar cerca de su ubicación:\n"
        "   - 'search_text': búsqueda clara en español para Google Maps.\n"
        "   - 'category': una de all, pharmacy, cafe, restaurant, hospital, atm, supermarket, gas.\n"
        "   - 'place_types': tipos de Google Places API (New) en inglés si aplica claramente, o [].\n"
        "   - 'open_now': true si pide abierto ahora, urgente o 24 horas.\n"
        "   - 'budget_friendly': true si pide barato o económico.\n"
        "   - 'rank_by': 'DISTANCE' o 'RELEVANCE'.\n"
        "   - 'radius_m': entero entre 800 y 3500."
    )

    audio_parts = [
        {"text": prompt},
        {"inlineData": {"mimeType": clean_mime, "data": audio_b64}},
    ]
    configured_model = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    result = _call_gemini_parts(audio_parts, schema, timeout=20, models=[configured_model])

    # Si el primer modelo devolvió vacío (p. ej. voz muy baja), reintenta con gemini-2.5-flash
    if (not result or not (result.get("transcript") or "").strip()) and configured_model != "gemini-2.5-flash":
        fallback = _call_gemini_parts(audio_parts, schema, timeout=20, models=["gemini-2.5-flash"])
        if fallback and (fallback.get("transcript") or "").strip():
            result = fallback

    if not result:
        return None

    transcript = (result.get("transcript") or "").strip()
    category = result.get("category") if result.get("category") in VALID_CATEGORIES else "all"
    radius_m = int(result.get("radius_m") or 1500)
    radius_m = max(600, min(5000, radius_m))

    return {
        "transcript": transcript,
        "intent": {
            "search_text": (result.get("search_text") or transcript).strip(),
            "category": category,
            "place_types": result.get("place_types") or DEFAULT_PLACE_TYPES_BY_CATEGORY.get(category, []),
            "open_now": bool(result.get("open_now", False)),
            "budget_friendly": bool(result.get("budget_friendly", False)),
            "rank_by": result.get("rank_by") if result.get("rank_by") in ("DISTANCE", "RELEVANCE") else "DISTANCE",
            "radius_m": radius_m,
        },
    }


def summarize_places_for_user(query: str, places: list[dict]) -> dict | None:
    """
    Usa Gemini para redactar una respuesta natural y amigable (ideal para leerse en voz alta)
    y explicar brevemente por qué cada lugar encontrado encaja con lo que pidió el usuario.
    """
    if not places:
        return None

    compact_places = [
        {
            "id": p["id"],
            "name": p["name"],
            "category_label": p["category_label"],
            "distance_m": p["distance_m"],
            "walk_minutes": p["walk_minutes"],
            "open_now": p["open_now"],
            "rating": p["rating"],
            "price_level": p["price_level"],
            "address": p["address"],
        }
        for p in places[:5]
    ]

    schema = {
        "type": "OBJECT",
        "properties": {
            "assistant_reply": {"type": "STRING"},
            "reasons": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "id": {"type": "STRING"},
                        "reason": {"type": "STRING"},
                    },
                    "required": ["id", "reason"],
                },
            },
        },
        "required": ["assistant_reply", "reasons"],
    }

    prompt = (
        "Eres VozMaps, un asistente amigable que guía por voz a personas sin conocimientos técnicos.\n"
        f"El usuario preguntó: {json.dumps(query, ensure_ascii=False)}\n"
        f"Lugares reales encontrados cerca del usuario: {json.dumps(compact_places, ensure_ascii=False)}\n\n"
        "Instrucciones:\n"
        "- Redacta 'assistant_reply' en español claro y cálido (máximo 2 oraciones, sin tecnicismos ni símbolos raros para que suene bien al leerse en voz alta). "
        "Menciona cuántas opciones encontraste, cuál es la mejor o más cercana, su distancia y minutos caminando.\n"
        "- Para cada lugar en la lista, devuelve en 'reasons' una frase muy corta (máximo 16 palabras) explicando por qué es buena opción según lo que pidió."
    )

    result = _call_gemini_json(prompt, schema)
    if not result:
        return None

    reasons_map = {
        item["id"]: item["reason"]
        for item in result.get("reasons", [])
        if isinstance(item, dict) and item.get("id") and item.get("reason")
    }
    return {
        "assistant_reply": (result.get("assistant_reply") or "").strip(),
        "reasons": reasons_map,
    }

