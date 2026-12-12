import { PLACE_CATEGORIES } from "@deskathon/shared-js";
import { t } from "../i18n.js";

export function normalizeText(value = "") {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORY_TERMS = {
  pharmacy: ["farmacia", "medicina", "medicamento", "pastilla", "receta", "jarabe", "dolor", "pharmacy", "medicine", "drugstore"],
  cafe: ["cafe", "cafeteria", "capuchino", "latte", "wifi", "postre", "te", "coffee", "cafe", "tea"],
  restaurant: ["comer", "comida", "hambre", "tacos", "restaurante", "cenar", "desayuno", "almuerzo", "fonda", "pizza", "food", "restaurant", "eat", "dinner", "lunch"],
  atm: ["cajero", "dinero", "efectivo", "banco", "retirar", "atm", "cash", "bank"],
  hospital: ["hospital", "clinica", "doctor", "medico", "urgencias", "emergencia", "enfermo", "salud", "clinic", "doctor", "medical", "health"],
  supermarket: ["tienda", "super", "supermercado", "agua", "abarrotes", "comprar", "despensa", "store", "supermarket", "grocery", "shop"],
  gas: ["gasolina", "gasolinera", "combustible", "tanque", "llanta", "gas station", "fuel"],
};

const MODIFIERS = [
  { key: "openNow", icon: "🟢", terms: ["abiert", "24", "ahora", "abren", "horario", "open", "now"] },
  { key: "cheap", icon: "💸", terms: ["barat", "economic", "bara", "precio", "cheap", "affordable"] },
  { key: "wifi", icon: "📶", terms: ["wifi", "internet", "trabajar", "enchufe"] },
  { key: "topRated", icon: "⭐", terms: ["mejor", "recomend", "calificad", "rating", "buena", "best", "top rated"] },
  { key: "near", icon: "📍", terms: ["cerca", "cercan", "aqui", "near", "closest"] },
];

export function parseSmartQuery(raw = "", language = "es") {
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
    categoryLabel: category !== "all" ? t(language, `category.${category}`) : null,
    flags,
  };
}

export function describeSmartQuery(parsed, language = "es") {
  const segments = [];
  if (parsed.categoryLabel) segments.push(parsed.categoryLabel);

  const modifiers = MODIFIERS.filter((modifier) => parsed.flags[modifier.key]).map((modifier) =>
    t(language, `modifier.${modifier.key}`),
  );
  if (modifiers.length > 0) segments.push(modifiers.join(", "));

  if (!parsed.categoryLabel && modifiers.length === 0) {
    return t(language, "search.interpretation.empty", { query: parsed.text });
  }
  if (parsed.categoryLabel && modifiers.length > 0) {
    return t(language, "search.interpretation.category", {
      category: parsed.categoryLabel,
      modifiers: modifiers.join(", "),
    });
  }
  return t(
    language,
    parsed.categoryLabel
      ? "search.interpretation.categoryOnly"
      : "search.interpretation.modifierOnly",
    {
      category: parsed.categoryLabel || "",
      modifiers: modifiers.join(", "),
    },
  );
}

const STOP_WORDS = new Set([
  "con", "with", "the", "and", "for", "near", "open", "now",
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

export function buildSmartSuggestions(raw = "", places = [], language = "es") {
  const parsed = parseSmartQuery(raw, language);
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

  const interpretation = describeSmartQuery(parsed, language);

  add({
    id: "intent-search",
    kind: "intelligent",
    icon: parsed.category !== "all" ? PLACE_CATEGORIES[parsed.category].icon : "✨",
    label: interpretation,
    hint: t(language, "search.interpretation.hint"),
    query: parsed.text,
  });

  const categoryMatches = Object.values(PLACE_CATEGORIES).map((category) => ({
    ...category,
    label: t(language, `category.${category.id}`),
  })).filter((category) => {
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
      hint: t(language, "search.categoryHint"),
      query: !language.toLowerCase().startsWith("es")
        ? `Find nearby ${category.label.toLowerCase()}`
        : `Busco ${category.label.toLowerCase()} cerca de mí`,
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
      hint: t(language, "search.placeHint", {
        category: t(language, `category.${place.category}`),
        distance: place.distance_m,
      }),
      query: place.name,
    });
  }

  for (const modifier of MODIFIERS) {
    if (parsed.flags[modifier.key]) continue;
    add({
      id: `modifier-${modifier.key}`,
      kind: "modifier",
      icon: modifier.icon,
      label: t(language, "search.addModifier", {
        modifier: t(language, `modifier.${modifier.key}`),
      }),
      hint: t(language, "search.refine"),
      query: `${parsed.text} ${t(language, `modifier.${modifier.key}`)}`,
    });
    if (suggestions.length >= 7) break;
  }

  return { parsed, interpretation, suggestions: suggestions.slice(0, 7) };
}
