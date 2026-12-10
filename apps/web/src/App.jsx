export default function App({ projectName }) {
  return (
    <main className="card">
      <span className="eyebrow">Monorepo listo</span>
      <h1>{projectName}</h1>
      <p>Frontend React, API Flask y librerías JavaScript en un solo espacio de trabajo.</p>
      <a href="/api/health" target="_blank" rel="noreferrer">
        Verificar API
      </a>
    </main>
  );
}
