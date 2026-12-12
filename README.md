# VozMaps · deskathon-2026

Asistente de mapas por voz impulsado por **Google Gemini API** y **Google Maps Platform** para encontrar lugares cercanos y trazar rutas paso a paso sin conocimientos técnicos.

## Estructura

```text
apps/
  api/          API REST con Flask + servicios de Gemini, Places y Routes
  web/          Aplicación React con Vite (voz, mapa interactivo y guía)
packages/
  shared-js/    Constantes, endpoints y utilidades JavaScript compartidas
scripts/
  dev.mjs       Script para iniciar backend y frontend juntos
```

## Requisitos

- Node.js 20 o superior y `pnpm`
- Python 3.10 o superior

## Dónde obtener las API Keys

Copia la plantilla de variables de entorno del backend antes de empezar:

```bash
cp apps/api/.env.example apps/api/.env
```

> El archivo `apps/api/.env` está ignorado por Git (`.gitignore`), así que tus llaves privadas nunca se subirán al repositorio.

### 1. `GEMINI_API_KEY` (Google AI Studio)

1. Entra a [Google AI Studio](https://aistudio.google.com/apikey) e inicia sesión con tu cuenta de Google.
2. Haz clic en **Create API key** (Crear clave de API) y elige o crea un proyecto de Google Cloud.
3. Copia la clave generada y pégala en `apps/api/.env` en `GEMINI_API_KEY=...`.
4. Puedes dejar `GEMINI_MODEL=gemini-3.5-flash-lite` (o cambiarlo por otro modelo compatible como `gemini-2.5-flash`).

### 2. `GOOGLE_MAPS_API_KEY` (Google Cloud Console)

1. Entra a [Google Cloud Console](https://console.cloud.google.com/) y selecciona (o crea) un proyecto.
2. En el menú lateral ve a **APIs y servicios → Biblioteca** (*APIs & Services → Library*) y habilita estas **3 APIs modernas** (no las heredadas/legacy):
   - **Places API (New)** — para buscar lugares cercanos y abiertos.
   - **Routes API** — para calcular el camino y las indicaciones paso a paso.
   - **Maps JavaScript API** — para mostrar el mapa interactivo y la ruta trazada en el navegador.
3. Ve a **APIs y servicios → Credenciales** (*Credentials*), haz clic en **+ Crear credenciales → Clave de API** (*Create credentials → API key*).
4. Copia la clave y pégala en `apps/api/.env` en `GOOGLE_MAPS_API_KEY=...`.

> **Recomendación de seguridad:** Si vas a desplegar en producción, restringe tu `GOOGLE_MAPS_API_KEY` en Google Cloud Console por APIs habilitadas (las 3 anteriores) y, para uso web, por referentes HTTP autorizados.

### Ejemplo de `apps/api/.env`

```env
GEMINI_API_KEY=tu_clave_de_gemini
GEMINI_MODEL=gemini-3.5-flash-lite
GOOGLE_MAPS_API_KEY=tu_clave_de_google_maps
PORT=5000
```

## Instalación

1. Instala las dependencias de JavaScript desde la raíz:

```bash
pnpm install
```

2. Crea el entorno virtual e instala las dependencias de Python para la API:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r apps/api/requirements.txt
```

*(En Windows PowerShell, activa el entorno con `.\.venv\Scripts\Activate.ps1`.)*

## Desarrollo

Para iniciar **backend + frontend** con un solo comando:

```bash
pnpm dev:all
```

O si prefieres dos terminales separadas:

```bash
# Terminal 1 (API Flask)
pnpm dev:api

# Terminal 2 (Frontend React)
pnpm dev
```

La aplicación estará disponible en http://localhost:5173 y la API en http://localhost:5000/api/health.

## Docker Compose

Con Docker instalado, inicia la aplicación completa desde la raíz:

```bash
docker compose up --build
```

Abre http://localhost:8080. Para búsquedas reales configura `apps/api/.env` con
`GEMINI_API_KEY` y `GOOGLE_MAPS_API_KEY`; sin esas claves la API funciona en modo demo.
La clave de Gemini habilita el procesamiento de audio del servidor. Si Gemini no está
configurado, la aplicación usa el reconocimiento de voz del navegador cuando está disponible.

## Despliegue en Vercel

`vercel.json` configura dos servicios: `api` (Flask, en `apps/api`) y `web` (Vite, en
`apps/web`). Las solicitudes `/api/*` se envían a la API y el resto al frontend. Configura
`GEMINI_API_KEY`, `GEMINI_MODEL` (opcional) y `GOOGLE_MAPS_API_KEY` como variables de
entorno del servicio `api` en Vercel. El frontend consume la API mediante rutas relativas
`/api/*`, así que no requiere una URL de binding entre servicios.

## Idiomas y SEO

El idioma se detecta automáticamente desde las preferencias del dispositivo/navegador y se actualiza si estas cambian; no hay selector ni preferencia manual que reemplace la configuración del dispositivo. Español e inglés están incluidos y los demás locales se traducen dinámicamente con Gemini. Para traducir la interfaz a esos locales, configura `GEMINI_API_KEY`; si la API no está disponible, se muestra inglés y un aviso. El locale detectado también se usa para reconocimiento de voz, transcripción, respuestas habladas, Google Places y rutas. La disponibilidad de voces y reconocimiento depende del navegador y de las voces instaladas en el dispositivo. El diálogo de ruta incluye un mapa que sigue la ubicación GPS en vivo.

La página incluye metadatos de descripción, robots, Open Graph y Twitter Cards, datos estructurados y actualiza el título, la descripción y el atributo `lang` al cambiar de idioma.

## Endpoints principales de la API

- `GET /api/health` — estado del servidor y si Gemini / Google Maps están configurados.
- `GET /api/config` — configuración pública para inicializar Google Maps en el frontend.
- `GET /api/places/nearby` — lugares cercanos por coordenadas, categoría e idioma (`language` acepta locales BCP 47 como `pt-BR`).
- `POST /api/translations` — traduce el catálogo de la interfaz al locale solicitado con Gemini.
- `POST /api/voice-search` — búsqueda por texto en lenguaje natural con Gemini + Places; acepta `language`.
- `POST /api/voice-audio` — recibe audio grabado, idioma (`language`) y lo transcribe con Gemini para buscar lugares.
- `POST /api/route` — calcula la ruta paso a paso con Google Routes API (`WALK`, `DRIVE`, `BICYCLE`) en el locale solicitado.

## Scripts disponibles

- `pnpm dev:all`: inicia juntos la API Flask y el frontend React.
- `pnpm dev`: inicia solo el frontend React.
- `pnpm dev:api`: inicia solo la API Flask usando `.venv/bin/python`.
- `pnpm build`: genera la compilación de producción del frontend.
- `pnpm preview`: sirve localmente la compilación del frontend.
