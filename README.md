# deskathon-2026

Monorepo con una API en Flask, un frontend en React y un paquete compartido de JavaScript.

## Estructura

```text
apps/
  api/          API REST con Flask
  web/          Aplicación React con Vite
packages/
  shared-js/    Librería JavaScript compartida
```

## Requisitos

- Node.js 20 o superior y npm
- Python 3.10 o superior

## Instalación

Instala las dependencias de JavaScript desde la raíz:

```bash
npm install
```

Instala Flask para la API:

```bash
python -m venv apps/api/.venv
```

Activa el entorno virtual y luego instala las dependencias:

```bash
# Windows PowerShell
.\apps\api\.venv\Scripts\Activate.ps1

# macOS/Linux
source apps/api/.venv/bin/activate

pip install -r apps/api/requirements.txt
```

## Desarrollo

En una terminal, inicia la API:

```bash
npm run dev:api
```

En otra terminal, inicia el frontend:

```bash
npm run dev
```

La aplicación estará disponible en http://localhost:5173 y la API en http://localhost:5000/api/health.

También puedes iniciar cada aplicación desde su directorio: `python app.py` en `apps/api` y `npm run dev` en `apps/web`.

## Scripts

- `npm run dev`: inicia el frontend React.
- `npm run dev:api`: inicia la API Flask (requiere el entorno virtual activado).
- `npm run build`: genera la compilación del frontend.
- `npm run preview`: sirve localmente la compilación del frontend.
