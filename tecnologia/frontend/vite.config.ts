import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Atajos de la documentación interactiva de la API (Swagger UI): `/api/docs` y `/api/openapi.json`.
// El proxy HTTPS de validación solo reenvía `/api/v1/*` a la API y entrega todo lo demás a Vite, cuyo comodín devuelve la aplicación web. Para que los atajos lleguen a la API,
// este servidor de desarrollo los reenvía a `/api/v1/docs` y `/api/v1/openapi.json`. Solo ocurre con `API_DOCS=true` (la misma variable que enciende la documentación en la API) y
// solo en el servidor de desarrollo: `server.proxy` no forma parte de ningún build, así que no existe en producción.
const destinoDocumentacion = process.env['API_DOCS_DESTINO'] ?? 'http://127.0.0.1:3000';
const atajosDocumentacion = process.env['API_DOCS'] === 'true' ? {
  '^/api/docs(/|$)': { target: destinoDocumentacion, rewrite: (ruta: string) => ruta.replace(/^\/api\/docs/, '/api/v1/docs') },
  '^/api/openapi\\.json$': { target: destinoDocumentacion, rewrite: () => '/api/v1/openapi.json' },
} : undefined;

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, ...(atajosDocumentacion ? { proxy: atajosDocumentacion } : {}) },
});
