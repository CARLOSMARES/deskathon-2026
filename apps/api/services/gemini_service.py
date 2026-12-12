import base64
import json
import os
import re
import urllib.error
import urllib.request
from functools import lru_cache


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


@lru_cache(maxsize=32)
def _translate_ui_messages_cached(language: str, source_json: str) -> dict | None:
    source_messages = json.loads(source_json)
    schema = {
        "type": "OBJECT",
        "properties": {
            "translations": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "key": {"type": "STRING"},
                        "value": {"type": "STRING"},
                    },
                    "required": ["key", "value"],
                },
            }
        },
        "required": ["translations"],
    }
    prompt = (
        "Translate every user-facing interface string in the JSON catalog into the language "
        f"identified by the BCP 47 locale {language!r}. Return one translation for every key.\n"
        "Keep the keys unchanged, preserve all `{placeholder}` tokens exactly, do not translate "
        "brand names or product names, and return only the translated values in the requested language.\n"
        f"Catalog: {source_json}"
    )
    result = _call_gemini_json(prompt, schema, timeout=20)
    if not result:
        return None

    translated = {}
    for item in result.get("translations", []):
        if isinstance(item, dict) and isinstance(item.get("key"), str) and isinstance(item.get("value"), str):
            translated[item["key"]] = item["value"]

    if set(translated) != set(source_messages):
        return None
    for key, source in source_messages.items():
        source_placeholders = sorted(re.findall(r"\{(\w+)\}", source))
        translated_placeholders = sorted(re.findall(r"\{(\w+)\}", translated[key]))
        if source_placeholders != translated_placeholders:
            return None
    return translated


def translate_ui_messages(messages: dict, language: str) -> dict | None:
    return _translate_ui_messages_cached(
        language,
        json.dumps(messages, ensure_ascii=False, sort_keys=True),
    )


def analyze_user_query(query: str, language: str = "es") -> dict | None:
    """
    Uses Gemini to interpret a natural-language request and return Google Places API parameters.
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
        "You are VozMaps' intent interpreter, a voice map assistant for everyday users.\n"
        f"User request: {json.dumps(query, ensure_ascii=False)}\n\n"
        f"Write search_text in the user's language ({language}); the locale may include a region or script.\n"
        "Interpret colloquial needs and map them to the closest Google Maps search.\n"
        "category must be one of all, pharmacy, cafe, restaurant, hospital, atm, supermarket, gas. "
        "Use all for other place types such as parks, hardware stores, or veterinarians.\n"
        "place_types must be valid Google Places API (New) types in English when applicable, otherwise [].\n"
        "open_now: true for places requested open now, urgent, or open 24 hours.\n"
        "budget_friendly: true if the user asks for an inexpensive option.\n"
        "rank_by: DISTANCE for the closest or urgent option; RELEVANCE for quality or specific features.\n"
        "radius_m: integer from 800 to 3500 based on urgency or specificity (1500 by default)."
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


def transcribe_and_analyze_audio(
    audio_bytes: bytes,
    mime_type: str = "audio/webm",
    language: str = "es",
) -> dict | None:
    """
    Transcribes the selected-language recording and extracts a Google Places intent.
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
        "Listen carefully to the user's spoken audio; it may be quiet or have background noise.\n"
        "1. Transcribe the speech faithfully in its original language as 'transcript'. "
        "Return '' only if there are no spoken words.\n"
        "2. Interpret what the user wants to find nearby. Write 'search_text' in the requested "
        f"locale ({language}), not necessarily English.\n"
        "3. 'category' must be one of all, pharmacy, cafe, restaurant, hospital, atm, supermarket, gas.\n"
        "4. 'place_types' must use valid Google Places API (New) types in English when applicable, otherwise [].\n"
        "5. Set 'open_now' and 'budget_friendly' based on the request, use 'rank_by' DISTANCE or RELEVANCE, "
        "and 'radius_m' as an integer from 800 to 3500."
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


def summarize_places_for_user(
    query: str,
    places: list[dict],
    language: str = "es",
) -> dict | None:
    """
    Uses Gemini to create a natural spoken response and explain why places match the request.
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
        "You are VozMaps, a friendly voice-guided assistant for everyday users.\n"
        f"The user asked: {json.dumps(query, ensure_ascii=False)}\n"
        f"Nearby places found: {json.dumps(compact_places, ensure_ascii=False)}\n\n"
        f"Write 'assistant_reply' and every place 'reason' in the user's locale ({language}), "
        "in a clear, warm style and easy to read aloud. Keep the reply to at most 2 sentences. "
        "Mention the number of options, the best or closest one, its distance, and walking time. "
        "Keep each place reason to at most 16 words."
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

