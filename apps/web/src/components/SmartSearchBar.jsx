import { useEffect, useMemo, useRef, useState } from "react";
import { buildSmartSuggestions } from "../utils/smartSearch.js";

const KIND_LABEL = {
  intelligent: "Inteligente",
  category: "Categoría",
  place: "Lugar cercano",
  modifier: "Filtro",
};

export default function SmartSearchBar({
  value,
  onChange,
  onSubmitQuery,
  onOpenVoice,
  isLoading,
  isListening,
  isRecognitionSupported,
  places = [],
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [debouncedValue, setDebouncedValue] = useState(value);
  const rootRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), 220);
    return () => clearTimeout(timer);
  }, [value]);

  const { interpretation, suggestions } = useMemo(
    () => buildSmartSuggestions(debouncedValue, places),
    [debouncedValue, places],
  );

  const showPanel = open && value.trim().length >= 2 && !isListening;

  useEffect(() => {
    setActiveIndex(-1);
  }, [debouncedValue]);

  useEffect(() => {
    if (isLoading) {
      setOpen(false);
      setActiveIndex(-1);
    }
  }, [isLoading]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  function selectSuggestion(suggestion) {
    setOpen(false);
    setActiveIndex(-1);
    onChange(suggestion.query);
    onSubmitQuery(suggestion.query);
  }

  function submitCurrent() {
    const query = value.trim();
    if (!query || isLoading) return;
    setOpen(false);
    setActiveIndex(-1);
    onSubmitQuery(query);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (showPanel && activeIndex >= 0 && suggestions[activeIndex]) {
      selectSuggestion(suggestions[activeIndex]);
      return;
    }
    submitCurrent();
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!showPanel) {
      if (event.key === "ArrowDown" && suggestions.length > 0) {
        event.preventDefault();
        setOpen(true);
        setActiveIndex(0);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === "Enter") {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        selectSuggestion(suggestions[activeIndex]);
      }
    }
  }

  const canClear = !isListening && value.length > 0 && !isLoading;
  const activeOptionId = activeIndex >= 0 ? `smart-option-${activeIndex}` : undefined;

  return (
    <div className="smart-search" ref={rootRef}>
      <form className="voice-input-bar smart-search__form" role="search" onSubmit={handleSubmit}>
        <div className="voice-input-field">
          <span className="voice-input-field__icon" aria-hidden="true">
            🔎
          </span>
          <input
            type="text"
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Ej. «farmacia abierta cerca» o «café con wifi»"
            aria-label="Busca lugares con lenguaje natural"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showPanel}
            aria-controls="smart-search-listbox"
            aria-activedescendant={activeOptionId}
            disabled={isListening}
          />

          {canClear ? (
            <button
              type="button"
              className="voice-input-clear"
              onClick={() => onChange("")}
              aria-label="Borrar texto"
              title="Borrar texto"
            >
              ✕
            </button>
          ) : null}

          <button
            type="button"
            className={`voice-input-mic ${isListening ? "is-listening" : ""}`}
            onClick={() => {
              setOpen(false);
              onOpenVoice();
            }}
            disabled={isLoading || !isRecognitionSupported}
            aria-label="Abrir asistente de voz"
            title={isRecognitionSupported ? "Hablar" : "Micrófono no disponible"}
          >
            🎙️
          </button>
        </div>

        <button type="submit" disabled={isLoading || isListening || !value.trim()}>
          {isLoading ? "Buscando..." : "Buscar"}
        </button>
      </form>

      {showPanel ? (
        <div className="smart-search__panel" role="listbox" id="smart-search-listbox">
          <div className="smart-search__head">
            <span className="smart-search__spark">✨ Búsqueda inteligente</span>
            <span className="smart-search__interpretation">{interpretation}</span>
          </div>

          {suggestions.length > 0 ? (
            suggestions.map((suggestion, index) => (
              <button
                key={suggestion.id}
                type="button"
                role="option"
                id={`smart-option-${index}`}
                aria-selected={index === activeIndex}
                className={`smart-suggestion ${index === activeIndex ? "is-active" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectSuggestion(suggestion)}
              >
                <span className="smart-suggestion__icon" aria-hidden="true">
                  {suggestion.icon}
                </span>
                <span className="smart-suggestion__body">
                  <strong>{suggestion.label}</strong>
                  <small>{suggestion.hint}</small>
                </span>
                <span className={`smart-suggestion__kind smart-suggestion__kind--${suggestion.kind}`}>
                  {KIND_LABEL[suggestion.kind] || ""}
                </span>
              </button>
            ))
          ) : (
            <p className="smart-search__empty">
              Escribe una categoría o lo que necesitas, por ejemplo “farmacia abierta”.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
