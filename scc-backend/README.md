# SCC Backend — Sistema Único de Infracciones CDMX

API REST del **Sistema de Control de Corralones (SCC)** para captura, administración y operación de infracciones de tránsito en CDMX. Incluye autenticación por roles, sincronización offline, integración SEMOVI simulada, grúas, corralones, depósito, finanzas demo, quejas y portal ciudadano.

## Stack técnico

| Capa | Tecnología |
|------|------------|
| Runtime | Node.js 20+ |
| Framework | Express 5 |
| Lenguaje | TypeScript |
| ORM | Drizzle ORM |
| Base de datos | PostgreSQL |
| Auth | JWT + bcrypt |
| Validación | Zod |
| Tests | Vitest |
| Docs API | Swagger UI (`/api-docs`) |
| Cloud | Google Cloud Run + Cloud SQL + Cloud Storage |

## Arquitectura

Clean Architecture por capas:

```
src/
├── routes/        → HTTP + OpenAPI
├── controllers/   → Respuestas estándar { success, data, code, error, details }
├── services/      → Lógica de negocio + Zod
├── middlewares/   → Auth, RBAC, rate limit, API key
├── db/            → Schema Drizzle, seeds, demos
└── utils/         → Helpers transversales
```

## Variables de entorno

Copia `.env.example` a `.env` y completa los valores **en local únicamente**. No subas `.env` a GitHub ni al ZIP de entrega.

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `PORT` | No | Puerto HTTP (default `8080`) |
| `DATABASE_URL` | Sí | Conexión PostgreSQL |
| `JWT_SECRET` | Sí | Secreto largo y aleatorio para firmar JWT |
| `SEMOVI_API_KEY` | Prod | API key header `x-api-key` (HU011) |
| `EVIDENCE_STORAGE_DRIVER` | No | `disk` (local) o `gcs` (Cloud Storage) |
| `GCS_BUCKET_NAME` | GCS | Bucket de evidencias |
| `GCS_EVIDENCE_PREFIX` | No | Prefijo en bucket (default `evidencias`) |
| `HU004_MINUTOS_ESPERA_RECORDATORIO` | No | Minutos antes del recordatorio grúa |
| `HU004_DURACION_RECORDATORIO_MINUTOS` | No | Duración del recordatorio |
| `AUTH_RATE_LIMIT_WINDOW_MINUTES` | No | Ventana rate limit login (default `15`) |
| `AUTH_RATE_LIMIT_MAX` | No | Máx. intentos fallidos por IP (default `50`) |
| `AUTH_RATE_LIMIT_SKIP_SUCCESSFUL` | No | Logins exitosos no consumen cuota (default `true`) |

## Instalación local

```bash
cd scc-backend
cp .env.example .env
# Editar .env con DATABASE_URL y JWT_SECRET locales

npm install
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
npm run dev
```

Servidor: `http://localhost:8080`  
Swagger: `http://localhost:8080/api-docs`  
Health: `http://localhost:8080/health`

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm install` | Instala dependencias |
| `npm run dev` | Servidor en modo watch |
| `npm run build` | Compila TypeScript → `dist/` |
| `npm start` | Ejecuta build compilado |
| `npm run db:push` | Aplica schema a PostgreSQL |
| `npm run db:demo-users` | Usuarios demo idempotentes |
| `npm run db:demo-corralones` | Corralones demo con coordenadas CDMX |
| `npm test` | Suite Vitest |
| `npx tsc --noEmit` | Verificación de tipos |

## Deploy Cloud Run

Usa la plantilla sin secretos:

```bash
cp deploy.example.sh deploy.sh
# Editar placeholders (DATABASE_URL, instancia Cloud SQL, bucket GCS)
chmod +x deploy.sh
./deploy.sh
```

En producción, `JWT_SECRET` y `SEMOVI_API_KEY` deben inyectarse desde **Google Secret Manager** (ver `deploy.example.sh`).

**URL producción (ETS):**  
`https://scc-backend-878420104051.us-central1.run.app/api`

## Módulos implementados (HU001–HU021)

| HU | Módulo |
|----|--------|
| HU001 | Sincronización offline de infracciones |
| HU002 | Auth JWT, sesión única, cambio de contraseña |
| HU003–HU005 | Grúas, recordatorios, apoyo |
| HU006–HU010 | Admin: búsqueda, auditoría, estadísticas, ZIP evidencias |
| HU011 | Integración SEMOVI (API key) |
| HU012–HU015 | Operaciones: traslado, corralones, ingreso/egreso depósito |
| HU016–HU018 | Quejas, finanzas demo, portal ciudadano |
| HU019–HU021 | Notificaciones, medio ambiente, operaciones extendidas |

Documentación académica completa: [`docs-ets/`](./docs-ets/).

## Seguridad

- JWT 8 h con `device_id` (sesión única por dispositivo)
- bcrypt para contraseñas
- Helmet, CORS, rate limiting global y en login
- RBAC por rol (`transito`, `admin_scc`, `operador_grua`, `encargado_deposito`, `medio_ambiente`)
- API key para endpoints SEMOVI
- Respuestas JSON estándar sin exponer `password_hash`

## Tests

```bash
npm test
npx tsc --noEmit
```

## Limitaciones conocidas

- Finanzas y pagos en modo demo (sin pasarela real)
- Integración SEMOVI simulada con API key
- Evidencias en disco local en dev; GCS en producción
- Rate limit de login configurable para demos ETS

## Entrega ETS — no subir secretos

**Nunca incluir en GitHub ni ZIP:**

- `.env`, `.env.local` o variantes con credenciales
- `deploy.sh` con `DATABASE_URL` real (usar `deploy.example.sh`)
- `node_modules/`, `dist/`, `uploads/` con datos reales
- Claves GCP (`service-account*.json`, `*.pem`)

Ver también: [`docs-ets/ZIP_SEGURO.md`](./docs-ets/ZIP_SEGURO.md) y [`docs-ets/GITHUB_ENTREGA.md`](./docs-ets/GITHUB_ENTREGA.md).
