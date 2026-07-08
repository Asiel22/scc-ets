# SCC Frontend — Sistema Único de Infracciones CDMX

Aplicación web **React + Vite** del SCC: login por rol, captura de infracciones (con soporte offline), panel administrativo, operación de grúas y depósito, portal ciudadano, quejas, pagos demo e integración SEMOVI simulada.

## Stack técnico

| Capa | Tecnología |
|------|------------|
| UI | React 19 + TypeScript |
| Build | Vite 8 |
| Routing | React Router 6 |
| Estilos | Tailwind CSS v4 |
| Iconos | Lucide React |
| Hosting | Firebase Hosting |

## Rutas principales

| Ruta | Rol / acceso | Descripción |
|------|----------------|-------------|
| `/` | Público | Login |
| `/cambiar-password` | Autenticado | Cambio obligatorio HU002 |
| `/dashboard` | Tránsito | Captura y listado infracciones |
| `/admin` | Admin SCC | Gestión infracciones |
| `/admin/estadisticas` | Admin SCC | KPIs |
| `/admin/semovi` | Admin SCC | Simulador SEMOVI |
| `/admin/quejas` | Admin SCC | Quejas |
| `/admin/finanzas` | Admin SCC | Finanzas demo |
| `/admin/configuracion` | Admin SCC | Usuarios y corralones |
| `/grua` | Operador grúa | Traslados |
| `/deposito` | Encargado depósito | Ingreso/egreso |
| `/medio-ambiente` | Medio ambiente | Solicitudes |
| `/apoyo` | Tránsito | Apoyo en campo |
| `/quejas` | Público | Queja ciudadana |
| `/pagos` | Público | Consulta pagos demo |
| `/ciudadano` | Público | Portal por placa |

## Roles

- `transito` — Captura en campo
- `admin_scc` — Administración completa
- `operador_grua` — Traslados
- `encargado_deposito` — Corralón / depósito
- `medio_ambiente` — Verificaciones ambientales

## Variables de entorno (Vite)

Solo se usa una variable pública (expuesta en el bundle del navegador):

| Variable | Descripción |
|----------|-------------|
| `VITE_API_URL` | URL base del API backend (ej. `http://localhost:8080/api`) |

**Desarrollo:**

```bash
cp .env.example .env
# VITE_API_URL=http://localhost:8080/api
```

**Producción:**

```bash
cp .env.production.example .env.production
# VITE_API_URL=https://scc-backend-878420104051.us-central1.run.app/api
```

`VITE_API_URL` es una URL pública, no un secreto. Aun así, `.env.production` local no se sube a Git; usa `.env.production.example` como referencia.

## Instalación local

```bash
cd scc-frontend
cp .env.example .env
npm install
npm run dev
```

App: `http://localhost:5173`

## Build y preview

```bash
npm run build
npm run preview
```

## Deploy Firebase Hosting

```bash
npm run build
npx firebase-tools@latest deploy --only hosting --project scc-frontend-ets
```

**URL frontend (ETS):**  
https://scc-frontend-ets.web.app

**Backend usado en producción:**  
https://scc-backend-878420104051.us-central1.run.app/api

## Flujos principales

- **Login** — Placa de empleado + contraseña; redirección por rol
- **Tránsito** — Registro infracción, evidencias, offline sync
- **Admin** — Búsqueda, edición, auditoría, estadísticas, usuarios, corralones
- **Grúa / depósito** — Traslado, checklist, ingreso y egreso
- **Ciudadano / quejas / pagos** — Endpoints públicos rate-limited
- **SEMOVI** — Simulación de cámara con API key (demo)
- **Medio ambiente** — Solicitudes y seguimiento

## Modo offline

- Infracciones pendientes en **IndexedDB** (`offlineSyncService`)
- Sincronización automática al recuperar conexión
- Validado en **Chrome mobile**
- **Safari iOS:** limitaciones conocidas de almacenamiento en background; documentado en `docs-ets/`

## Seguridad — no subir secretos

Este frontend **no debe contener**:

- `JWT_SECRET`, `DATABASE_URL`, `SEMOVI_API_KEY` de producción
- Claves privadas Firebase/GCP
- `.env` con datos sensibles

El JWT vive en `localStorage` del navegador tras login; no se embebe en el código fuente.

## Documentación ETS

Ver [`../scc-backend/docs-ets/`](../scc-backend/docs-ets/) (documento consolidado, diagramas, manual demo).

## Entrega

Guías de empaquetado y GitHub:  
[`../scc-backend/docs-ets/ZIP_SEGURO.md`](../scc-backend/docs-ets/ZIP_SEGURO.md)  
[`../scc-backend/docs-ets/GITHUB_ENTREGA.md`](../scc-backend/docs-ets/GITHUB_ENTREGA.md)
