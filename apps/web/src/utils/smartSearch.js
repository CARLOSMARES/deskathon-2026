import { PLACE_CATEGORIES } from "@deskathon/shared-js";

export function normalizeText(value = "") {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORY_TERMS = {
  pharmacy: ["farmacia", "medicina", "medicamento", "pastilla", "receta", "jarabe", "dolor"],
  cafe: ["cafe", "cafeteria", "capuchino", "latte", "wifi", "postre", "te"],
  restaurant: ["comer", "comida", "hambre", "tacos", "restaurante", "cenar", "desayuno", "almuerzo", "fonda", "pizza"],
  atm: ["cajero", "dinero", "efectivo", "banco", "retirar"],
  hospital: ["hospital", "clinica", "doctor", "medico", "urgencias", "emergencia", "enfermo", "salud"],
  supermarket: ["tienda", "super", "supermercado", "agua", "abarrotes", "comprar", "despensa"],
  gas: ["gasolina", "gasolinera", "combustible", "tanque", "llanta"],
};

const MODIFIERS = [
  { key: "openNow", icon: "🟢", label: "abierto ahora", terms: ["abiert", "24", "ahora", "abren", "horario"] },
  { key: "cheap", icon: "💸", label: "económico", terms: ["barat", "economic", "bara", "precio"] },
  { key: "wifi", icon: "📶", label: "con wifi", terms: ["wifi", "internet", "trabajar", "enchufe"] },
  { key: "topRated", icon: "⭐", label: "mejor calificado", terms: ["mejor", "recomend", "calificad", "rating", "buena"] },
  { key: "near", icon: "📍", label: "lo más cerca posible", terms: ["cerca", "cercan", "aqui"] },
];

export function parseSmartQuery(raw = "") {
  const text = raw.trim();
  const normalized = normalizeText(text);

  let category = "all";
  for (const [categoryId, terms] of Object.entries(CATEGORY_TERMS)) {
    if (terms.some((term) => normalized.includes(term))) {
      category = categoryId;
      break;
    }
  }

  const flags = {};
  for (const modifier of MODIFIERS) {
    flags[modifier.key] = modifier.terms.some((term) => normalized.includes(term));
  }

  return {
    text,
    normalized,
    category,
    categoryLabel: category !== "all" ? PLACE_CATEGORIES[category]?.label ?? null : null,
    flags,
  };
}

export function describeSmartQuery(parsed) {
  const segments = [];
  if (parsed.categoryLabel) segments.push(parsed.categoryLabel);

  const modifiers = MODIFIERS.filter((modifier) => parsed.flags[modifier.key]).map(
    (modifier) => modifier.label,
  );
  if (modifiers.length > 0) segments.push(modifiers.join(", "));

  if (segments.length === 0) {
    return `Buscar “${parsed.text}” cerca de ti`;
  }

  segments.push("cerca de ti");
  return `Buscar: ${segments.join(" · ")}`;
}

const STOP_WORDS = new Set([
  "con",
  "sin",
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
  "para",
  "por",
  "que",
  "y",
  "o",
  "mi",
  "me",
  "al",
  "en",
  "lo",
  "cerca",
  "aqui",
]);

function placeHaystack(place) {
  return normalizeText(
    [place.name, place.category_label, place.address, (place.tags || []).join(" ")]
      .filter(Boolean)
      .join(" "),
  );
}

export function buildSmartSuggestions(raw = "", places = []) {
  const parsed = parseSmartQuery(raw);
  const normalized = parsed.normalized;

  if (normalized.length < 2) {
    return { parsed, interpretation: "", suggestions: [] };
  }

  const words = normalized
    .split(" ")
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  const suggestions = [];
  const seenQueries = new Set();

  function add(suggestion) {
    const key = normalizeText(suggestion.query);
    if (!key || seenQueries.has(key)) return;
    seenQueries.add(key);
    suggestions.push(suggestion);
  }

  const interpretation = describeSmartQuery(parsed);

  add({
    id: "intent-search",
    kind: "intelligent",
    icon: parsed.category !== "all" ? PLACE_CATEGORIES[parsed.category].icon : "✨",
    label: interpretation,
    hint: "Toca para buscar con esta interpretación",
    query: parsed.text,
  });

  const categoryMatches = Object.values(PLACE_CATEGORIES).filter((category) => {
    if (category.id === "all" || category.id === parsed.category) return false;
    const label = normalizeText(category.label);
    const terms = CATEGORY_TERMS[category.id] || [];
    return (
      label.includes(normalized) ||
      normalized.includes(label) ||
      terms.some((term) => term.includes(normalized) || normalized.includes(term))
    );
  });

  for (const category of categoryMatches.slice(0, 3)) {
    add({
      id: `category-${category.id}`,
      kind: "category",
      icon: category.icon,
      label: category.label,
      hint: "Filtrar por esta categoría",
      query: `Busco ${category.label.toLowerCase()} cerca de mí`,
      category: category.id,
    });
  }

  const placeMatches = places
    .filter((place) => {
      const haystack = placeHaystack(place);
      if (!haystack) return false;
      if (haystack.includes(normalized)) return true;
      return words.length > 0 && words.every((word) => haystack.includes(word));
    })
    .slice(0, 3);

  for (const place of placeMatches) {
    add({
      id: `place-${place.id}`,
      kind: "place",
      icon: place.category_icon || "📍",
      label: place.name,
      hint: `${place.category_label || "Lugar"} · a ${place.distance_m} m`,
      query: place.name,
    });
  }

  for (const modifier of MODIFIERS) {
    if (parsed.flags[modifier.key]) continue;
    add({
      id: `modifier-${modifier.key}`,
      kind: "modifier",
      icon: modifier.icon,
      label: `Añadir “${modifier.label}”`,
      hint: "Refinar la búsqueda",
      query: `${parsed.text} ${modifier.label}`,
    });
    if (suggestions.length >= 7) break;
  }

  return { parsed, interpretation, suggestions: suggestions.slice(0, 7) };
}
