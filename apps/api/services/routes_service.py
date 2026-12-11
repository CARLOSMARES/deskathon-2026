import json
import os
import urllib.error
import urllib.request

from services.places_service import distance_meters


SUPPORTED_TRAVEL_MODES = ("WALK", "DRIVE", "BICYCLE")


def decode_polyline(encoded: str) -> list[dict]:
    """Decodifica una polilínea codificada de Google Maps en puntos {lat, lng}."""
    points = []
    index = 0
    lat = 0
    lng = 0
    length = len(encoded)

    while index < length:
        for is_lng in (False, True):
            shift = 0
            result = 0
            while index < length:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            delta = ~(result >> 1) if (result & 1) else (result >> 1)
            if is_lng:
                lng += delta
            else:
                lat += delta
        points.append({"lat": round(lat / 1e5, 6), "lng": round(lng / 1e5, 6)})

    return points


def _parse_duration_seconds(raw_duration: str | None) -> int:
    if not raw_duration:
        return 0
    cleaned = str(raw_duration).strip().rstrip("s")
    try:
        return max(1, int(round(float(cleaned))))
    except ValueError:
        return 0


def compute_google_route(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    travel_mode: str = "WALK",
    language: str = "es",
) -> dict | None:
    """Calcula la ruta paso a paso usando Google Routes API v2."""
    api_key = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if not api_key:
        return None

    mode = travel_mode.upper() if travel_mode and travel_mode.upper() in SUPPORTED_TRAVEL_MODES else "WALK"

    body = {
        "origin": {"location": {"latLng": {"latitude": origin_lat, "longitude": origin_lng}}},
        "destination": {"location": {"latLng": {"latitude": dest_lat, "longitude": dest_lng}}},
        "travelMode": mode,
        "languageCode": language,
        "units": "METRIC",
    }

    field_mask = ",".join(
        [
            "routes.duration",
            "routes.distanceMeters",
            "routes.polyline.encodedPolyline",
            "routes.legs.steps.navigationInstruction",
            "routes.legs.steps.distanceMeters",
            "routes.legs.steps.staticDuration",
            "routes.legs.steps.startLocation",
            "routes.legs.steps.endLocation",
        ]
    )

    req = urllib.request.Request(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": field_mask,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
        return None

    routes = data.get("routes") or []
    if not routes:
        return None

    route = routes[0]
    encoded_poly = (route.get("polyline") or {}).get("encodedPolyline") or ""
    path = decode_polyline(encoded_poly) if encoded_poly else [
        {"lat": origin_lat, "lng": origin_lng},
        {"lat": dest_lat, "lng": dest_lng},
    ]

    total_distance_m = int(route.get("distanceMeters") or distance_meters(origin_lat, origin_lng, dest_lat, dest_lng))
    duration_seconds = _parse_duration_seconds(route.get("duration"))
    if duration_seconds <= 0:
        speed_mps = {"WALK": 1.3, "BICYCLE": 4.0, "DRIVE": 8.0}.get(mode, 1.3)
        duration_seconds = max(60, round(total_distance_m / speed_mps))

    raw_steps = ((route.get("legs") or [{}])[0]).get("steps") or []
    steps = []
    for idx, step in enumerate(raw_steps):
        nav = step.get("navigationInstruction") or {}
        start_ll = (step.get("startLocation") or {}).get("latLng") or {}
        end_ll = (step.get("endLocation") or {}).get("latLng") or {}
        fallback_instruction = (
            "Continue along the marked route"
            if language.split("-")[0] != "es"
            else "Continúa por la ruta marcada"
        )
        instruction = (nav.get("instructions") or "").strip() or fallback_instruction
        steps.append(
            {
                "index": idx,
                "instruction": instruction,
                "maneuver": nav.get("maneuver") or "STRAIGHT",
                "distance_m": int(step.get("distanceMeters") or 0),
                "duration_seconds": _parse_duration_seconds(step.get("staticDuration")),
                "start_lat": start_ll.get("latitude", origin_lat),
                "start_lng": start_ll.get("longitude", origin_lng),
                "end_lat": end_ll.get("latitude", dest_lat),
                "end_lng": end_ll.get("longitude", dest_lng),
            }
        )

    if not steps:
        steps.append(
            {
                "index": 0,
                "instruction": (
                    "Head toward your destination along the marked route."
                    if language.split("-")[0] != "es"
                    else "Dirígete hacia tu destino siguiendo la ruta marcada en el mapa."
                ),
                "maneuver": "DEPART",
                "distance_m": total_distance_m,
                "duration_seconds": duration_seconds,
                "start_lat": origin_lat,
                "start_lng": origin_lng,
                "end_lat": dest_lat,
                "end_lng": dest_lng,
            }
        )

    return {
        "travel_mode": mode,
        "distance_m": total_distance_m,
        "duration_seconds": duration_seconds,
        "duration_minutes": max(1, round(duration_seconds / 60)),
        "path": path,
        "steps": steps,
        "source": "google-routes",
    }


def compute_fallback_route(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    travel_mode: str = "WALK",
    language: str = "es",
) -> dict:
    """Ruta aproximada de respaldo si Google Routes API no está disponible."""
    mode = travel_mode.upper() if travel_mode and travel_mode.upper() in SUPPORTED_TRAVEL_MODES else "WALK"
    total_distance_m = distance_meters(origin_lat, origin_lng, dest_lat, dest_lng)
    speed_mps = {"WALK": 1.3, "BICYCLE": 4.0, "DRIVE": 8.0}.get(mode, 1.3)
    duration_seconds = max(60, round(total_distance_m / speed_mps))
    mid_lat = round((origin_lat + dest_lat) / 2, 6)
    mid_lng = round((origin_lng + dest_lng) / 2, 6)

    return {
        "travel_mode": mode,
        "distance_m": total_distance_m,
        "duration_seconds": duration_seconds,
        "duration_minutes": max(1, round(duration_seconds / 60)),
        "path": [
            {"lat": origin_lat, "lng": origin_lng},
            {"lat": mid_lat, "lng": mid_lng},
            {"lat": dest_lat, "lng": dest_lng},
        ],
        "steps": [
            {
                "index": 0,
                "instruction": (
                    f"Head toward your destination along the marked route ({total_distance_m} m)."
                    if language.split("-")[0] != "es"
                    else f"Dirígete hacia el destino siguiendo la línea marcada ({total_distance_m} m)."
                ),
                "maneuver": "DEPART",
                "distance_m": total_distance_m,
                "duration_seconds": duration_seconds,
                "start_lat": origin_lat,
                "start_lng": origin_lng,
                "end_lat": dest_lat,
                "end_lng": dest_lng,
            }
        ],
        "source": "fallback-route",
    }

