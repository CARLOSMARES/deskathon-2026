export function getProjectName() {
  return "VozMaps";
}

export const API_ENDPOINTS = {
  HEALTH: "/api/health",
  CONFIG: "/api/config",
  TRANSLATIONS: "/api/translations",
  VOICE_SEARCH: "/api/voice-search",
  VOICE_AUDIO: "/api/voice-audio",
  NEARBY_PLACES: "/api/places/nearby",
  ROUTE: "/api/route",
};

export const DEFAULT_LOCATION = {
  lat: 19.4117,
  lng: -99.1677,
  label: "Zona Centro (Ubicación demo)",
};

export const PLACE_CATEGORIES = {
  all: { id: "all", label: "Todo cercano", icon: "📍", color: "#2563eb" },
  pharmacy: { id: "pharmacy", label: "Farmacia", icon: "💊", color: "#e11d48" },
  cafe: { id: "cafe", label: "Café", icon: "☕", color: "#b45309" },
  restaurant: { id: "restaurant", label: "Comida", icon: "🍽️", color: "#ea580c" },
  hospital: { id: "hospital", label: "Salud", icon: "🏥", color: "#dc2626" },
  atm: { id: "atm", label: "Cajero", icon: "🏧", color: "#0284c7" },
  supermarket: { id: "supermarket", label: "Tienda", icon: "🛒", color: "#16a34a" },
  gas: { id: "gas", label: "Gasolinera", icon: "⛽", color: "#7c3aed" },
};

export const QUICK_VOICE_PROMPTS = [
  { label: "Farmacia abierta", query: "Necesito una farmacia abierta cerca de mí" },
  { label: "Café tranquilo", query: "Busco un café tranquilo con wifi cerca" },
  { label: "Comida rica y económica", query: "¿Dónde puedo comer algo rico y barato por aquí?" },
  { label: "Cajero automático", query: "¿Dónde hay un cajero automático cercano?" },
  { label: "Atención médica", query: "Necesito una clínica o farmacia con médico cerca" },
  { label: "Gasolinera", query: "¿Cuál es la gasolinera más cercana?" },
];

const DEMO_PLACE_TEMPLATES = [
  {
    id: "place-pharmacy-1",
    name: "Farmacia San Pablo 24h",
    category: "pharmacy",
    address: "Av. México 118",
    dLat: 0.0018,
    dLng: 0.0014,
    rating: 4.7,
    open_now: true,
    price_level: "$$",
    tags: ["farmacia", "medicina", "pastilla", "receta", "24 horas", "abierta", "dolor", "salud"],
    reason: "Abierta las 24 horas, con atención rápida y muy cerca de tu punto actual.",
  },
  {
    id: "place-pharmacy-2",
    name: "Farmacia del Ahorro Express",
    category: "pharmacy",
    address: "Calle Sonora 45",
    dLat: -0.0024,
    dLng: 0.0021,
    rating: 4.4,
    open_now: true,
    price_level: "$",
    tags: ["farmacia", "barata", "genéricos", "consultorio", "abierta", "médico"],
    reason: "Precios accesibles y cuenta con consultorio médico al lado.",
  },
  {
    id: "place-cafe-1",
    name: "Café Ninfa & WiFi",
    category: "cafe",
    address: "Calle Amsterdam 82",
    dLat: 0.0012,
    dLng: -0.0019,
    rating: 4.8,
    open_now: true,
    price_level: "$$",
    tags: ["café", "cafetería", "tranquilo", "trabajar", "wifi", "desayuno", "pan"],
    reason: "Ambiente tranquilo, mesas cómodas, enchufes y WiFi estable.",
  },
  {
    id: "place-cafe-2",
    name: "Tostadores del Parque",
    category: "cafe",
    address: "Av. Michoacán 34",
    dLat: -0.0011,
    dLng: -0.0026,
    rating: 4.6,
    open_now: true,
    price_level: "$",
    tags: ["café", "rápido", "para llevar", "económico", "latte"],
    reason: "Excelente café para llevar si buscas algo rápido y a buen precio.",
  },
  {
    id: "place-food-1",
    name: "Fonda La Esquina",
    category: "restaurant",
    address: "Calle Chilpancingo 19",
    dLat: 0.0029,
    dLng: -0.0012,
    rating: 4.7,
    open_now: true,
    price_level: "$",
    tags: ["comida", "comer", "barato", "económico", "menú", "hambre", "almuerzo", "cena"],
    reason: "Comida casera abundante y económica, ideal si buscas comer bien sin gastar mucho.",
  },
  {
    id: "place-food-2",
    name: "Taquería El Buen Pastor",
    category: "restaurant",
    address: "Av. Tamaulipas 102",
    dLat: -0.0031,
    dLng: -0.0009,
    rating: 4.8,
    open_now: true,
    price_level: "$",
    tags: ["tacos", "comida", "rápido", "noche", "abierto", "hambre"],
    reason: "Muy bien calificada por los vecinos, servicio rápido y precios accesibles.",
  },
  {
    id: "place-atm-1",
    name: "Cajero BBVA · Sucursal Parque",
    category: "atm",
    address: "Av. Insurgentes 410",
    dLat: 0.0009,
    dLng: 0.0033,
    rating: 4.2,
    open_now: true,
    price_level: "",
    tags: ["cajero", "efectivo", "dinero", "banco", "retirar", "tarjeta"],
    reason: "Zona iluminada con 3 cajeros disponibles las 24 horas.",
  },
  {
    id: "place-hospital-1",
    name: "Clínica Médica Familiar",
    category: "hospital",
    address: "Calle Bajío 215",
    dLat: 0.0041,
    dLng: 0.0024,
    rating: 4.5,
    open_now: true,
    price_level: "$$",
    tags: ["clínica", "hospital", "doctor", "médico", "urgencias", "emergencia", "salud"],
    reason: "Atención médica general y urgencias leves sin necesidad de cita.",
  },
  {
    id: "place-super-1",
    name: "Mini Súper La Palma",
    category: "supermarket",
    address: "Calle Campeche 64",
    dLat: -0.0016,
    dLng: 0.0011,
    rating: 4.3,
    open_now: true,
    price_level: "$",
    tags: ["tienda", "agua", "súper", "supermercado", "compras", "abarrotes", "botana"],
    reason: "Muy cerca para comprar agua, despensa básica o snacks rápido.",
  },
  {
    id: "place-gas-1",
    name: "Estación de Servicio Central",
    category: "gas",
    address: "Av. Nuevo León 280",
    dLat: -0.0042,
    dLng: 0.0036,
    rating: 4.1,
    open_now: true,
    price_level: "$$",
    tags: ["gasolina", "gasolinera", "combustible", "auto", "carro", "llantas", "aire"],
    reason: "Abierta 24 horas con tienda de conveniencia y calibración de llantas.",
  },
];

const ENGLISH_DEMO_REASONS = {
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
};

const ENGLISH_CATEGORY_LABELS = {
  pharmacy: "Pharmacy",
  cafe: "Cafe",
  restaurant: "Food",
  hospital: "Healthcare",
  atm: "ATM",
  supermarket: "Store",
  gas: "Gas station",
};

export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function generateNearbyDemoPlaces(origin = DEFAULT_LOCATION, language = "es") {
  const isSpanish = String(language).toLowerCase().startsWith("es");
  const baseLat = Number(origin?.lat ?? DEFAULT_LOCATION.lat);
  const baseLng = Number(origin?.lng ?? DEFAULT_LOCATION.lng);

  return DEMO_PLACE_TEMPLATES.map((tpl) => {
    const lat = Number((baseLat + tpl.dLat).toFixed(6));
    const lng = Number((baseLng + tpl.dLng).toFixed(6));
    const distance_m = calculateDistanceMeters(baseLat, baseLng, lat, lng);
    const walk_minutes = Math.max(1, Math.round(distance_m / 78));
    const categoryMeta = PLACE_CATEGORIES[tpl.category] || PLACE_CATEGORIES.all;

    return {
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      category_label: isSpanish
        ? categoryMeta.label
        : ENGLISH_CATEGORY_LABELS[tpl.category] || "Nearby place",
      category_icon: categoryMeta.icon,
      category_color: categoryMeta.color,
      address: tpl.address,
      lat,
      lng,
      distance_m,
      walk_minutes,
      rating: tpl.rating,
      open_now: tpl.open_now,
      price_level: tpl.price_level,
      tags: tpl.tags,
      reason: isSpanish ? tpl.reason : ENGLISH_DEMO_REASONS[tpl.id] || tpl.reason,
    };
  }).sort((a, b) => a.distance_m - b.distance_m);
}

function normalizeText(value = "") {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const CATEGORY_HINTS = [
  { category: "pharmacy", terms: ["farmacia", "medicina", "medicamento", "pastilla", "jarabe", "receta", "pharmacy", "medicine", "drugstore"] },
  { category: "cafe", terms: ["cafe", "cafeteria", "capuchino", "latte", "wifi", "trabajar", "postre", "coffee", "tea"] },
  { category: "restaurant", terms: ["comer", "comida", "hambre", "tacos", "restaurante", "cenar", "desayuno", "almuerzo", "fonda", "food", "restaurant", "eat", "dinner", "lunch"] },
  { category: "atm", terms: ["cajero", "dinero", "efectivo", "banco", "retirar", "atm", "cash", "bank"] },
  { category: "hospital", terms: ["hospital", "clinica", "doctor", "medico", "urgencias", "emergencia", "enfermo", "clinic", "medical", "health"] },
  { category: "supermarket", terms: ["tienda", "super", "supermercado", "agua", "abarrotes", "comprar", "store", "supermarket", "grocery", "shop"] },
  { category: "gas", terms: ["gasolina", "gasolinera", "combustible", "tanque", "llanta", "gas station", "fuel"] },
];

export function simulateVoiceSearch(query = "", origin = DEFAULT_LOCATION, language = "es") {
  const isSpanish = String(language).toLowerCase().startsWith("es");
  const cleanQuery = query.trim();
  const normalized = normalizeText(cleanQuery);
  const allPlaces = generateNearbyDemoPlaces(origin, language);

  let detectedCategory = "all";
  for (const hint of CATEGORY_HINTS) {
    if (hint.terms.some((term) => normalized.includes(term))) {
      detectedCategory = hint.category;
      break;
    }
  }

  const wantsOpen =
    normalized.includes("abiert") ||
    normalized.includes("24") ||
    normalized.includes("ahora") ||
    normalized.includes("open") ||
    normalized.includes("now");
  const wantsCheap =
    normalized.includes("barat") ||
    normalized.includes("economic") ||
    normalized.includes("cheap") ||
    normalized.includes("affordable");

  let matched = allPlaces;
  if (detectedCategory !== "all") {
    matched = matched.filter((place) => place.category === detectedCategory);
  } else if (normalized.length > 0) {
    const words = normalized.split(/\s+/).filter((w) => w.length > 2);
    const byKeyword = allPlaces.filter((place) => {
      const haystack = normalizeText(`${place.name} ${place.category_label} ${place.tags.join(" ")} ${place.reason}`);
      return words.some((word) => haystack.includes(word));
    });
    if (byKeyword.length > 0) {
      matched = byKeyword;
    }
  }

  if (wantsOpen) {
    const openOnly = matched.filter((p) => p.open_now);
    if (openOnly.length > 0) matched = openOnly;
  }

  if (wantsCheap) {
    matched = [...matched].sort((a, b) => (a.price_level.length || 9) - (b.price_level.length || 9));
  }

  const top = matched.slice(0, 5);
  const first = top[0];
  const categoryLabel = isSpanish
    ? PLACE_CATEGORIES[detectedCategory]?.label?.toLowerCase() || "lugares"
    : (ENGLISH_CATEGORY_LABELS[detectedCategory] || "places").toLowerCase();

  const assistant_reply = first && !isSpanish
    ? `I found ${top.length} ${top.length === 1 ? "option" : "options"} nearby${
        detectedCategory !== "all" ? ` in ${categoryLabel}` : ""
      }. The closest is ${first.name}, ${first.distance_m} meters away (about a ${first.walk_minutes}-minute walk).`
    : first
    ? `Encontré ${top.length} ${top.length === 1 ? "opción" : "opciones"} cerca de ti${
        detectedCategory !== "all" ? ` en ${categoryLabel}` : ""
      }. La más cercana es ${first.name}, a ${first.distance_m} metros (unos ${first.walk_minutes} minutos caminando).`
    : !isSpanish
      ? "I couldn't find an exact match, but here are the closest places available."
      : "No encontré lugares exactos para esa búsqueda, pero te muestro las opciones más cercanas disponibles.";

  return {
    query: cleanQuery,
    intent: {
      category: detectedCategory,
      open_now: wantsOpen,
      budget_friendly: wantsCheap,
    },
    assistant_reply,
    places: top.length > 0 ? top : allPlaces.slice(0, 4),
    source: "local-demo",
  };
}
