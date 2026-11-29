# JointVault · Frontend

React 19 + TypeScript + Vite + React Router. Interfaz oscura estilo manga/cómic, textos en inglés.

## Ejecutar

```bash
cd frontend
pnpm install
pnpm dev          # http://localhost:5173
```

Para usar datos reales, levanta también el backend (`cd backend && pnpm dev`). Vite reenvía `/api` y `/health`
a `http://localhost:3000` (ver `vite.config.ts`), así que el backend no necesita CORS en desarrollo.

Otros scripts: `pnpm typecheck`, `pnpm build`, `pnpm preview`.

## Datos simulados vs API real

Cada módulo tiene dos implementaciones de la misma interfaz, igual que tu backend con `IFranchiseRepository`:

| Archivo | Interfaz | Live (HTTP) | Simulado |
| --- | --- | --- | --- |
| `src/api/franchises.ts` | `FranchisesApi` | ya existe en el backend (falta PATCH) | ✓ |
| `src/api/characters.ts` | `CharactersApi` | ya existe en el backend (falta PATCH) | ✓ |
| `src/api/catalog.ts` | `ArcsApi`, `ProductLinesApi` | pendiente | ✓ |
| `src/api/figures.ts` | `FiguresApi`, `PhotosApi` | pendiente | ✓ |
| `src/api/accessories.ts` | `AccessoriesApi` | pendiente | ✓ |
| `src/api/finances.ts` | `FinancesApi` | pendiente (tablas propuestas) | ✓ |

- **Simulado**: vive en el `localStorage` del navegador (`src/api/mock/`), arranca con datos de ejemplo y aplica
  las mismas reglas que tu esquema SQL (FK compuestas, triggers de arcos, CHECKs, ON DELETE RESTRICT), devolviendo
  los mismos códigos (400, 404, 409) que tu `handleDatabaseError`.
- **Live**: llama a tu API. Se cambia por módulo en la página **Backend Map** (`/backend`).

### Flujo sugerido para cada módulo nuevo

1. Abre **Backend Map** y revisa los endpoints del módulo: método, ruta, body, respuesta, errores y reglas.
2. Implementa repository → service → controller → routes en el backend (y sus pruebas).
3. En Backend Map, cambia ese módulo a **Live** y prueba las pantallas que lo usan.
4. Si cambias una ruta o la forma de la respuesta, actualiza el objeto `live` del archivo `src/api/*.ts`
   y `src/api/contract.ts`.

Cambia los módulos a Live en orden de dependencias (franchises → characters → arcs / product lines → figures → …):
una figura simulada puede apuntar a una franquicia que no existe en tu base real.

## Estructura

```
src/
├── api/            interfaces + implementaciones live/mock, contrato de endpoints
│   └── mock/       "base de datos" del navegador y datos de ejemplo
├── components/     Layout, UI base, tarjetas de figura, gráficas, formularios compartidos
├── hooks/          useAsync (carga de datos), useToast (notificaciones)
├── lib/            enums (valores de BD ↔ etiquetas en inglés), formato COP/fechas, imágenes
├── pages/          una página por ruta
├── styles/app.css  tokens de diseño y estilos
└── types/domain.ts tipos que reflejan las tablas SQL (snake_case)
```

## Enums

La base de datos guarda los estados en español (`'Deseada'`, `'En colección'`…). `src/lib/enums.ts` los
asocia a la etiqueta en inglés que muestra la UI; las peticiones siempre envían el valor de la BD.
Si algún día cambias los valores en PostgreSQL, solo cambia ese archivo.

## Pantallas

| Ruta | Para qué |
| --- | --- |
| `/` | Resumen: en colección, deseadas, gasto del año, próximos lanzamientos, prioridades |
| `/figures` | Catálogo con filtros en la URL (franquicia, personaje, línea, arco, estados, prioridad, archivadas) |
| `/figures/new`, `/figures/:id/edit` | Formulario con las validaciones del esquema |
| `/figures/:id` | Fotos (principal única), datos, accesorios, costo real y ahorro |
| `/releases` | Calendario de lanzamientos y cola de compra reordenable (`purchase_order`) |
| `/accessories` | Todos los accesorios con filtros |
| `/finances` | Presupuesto mensual, gasto por mes / fuente / tipo, ahorros y libro de pagos |
| `/franchises`, `/characters`, `/arcs`, `/product-lines` | Tablas de referencia |
| `/backend` | Estado del backend, fuente de datos por módulo y contrato de la API |
