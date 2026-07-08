# Arquitectura técnica

> **Diagramas Mermaid (exportables):** ver carpeta [diagramas/](./diagramas/) e índice [README_DIAGRAMAS.md](./diagramas/README_DIAGRAMAS.md).

| Diagrama | Archivo |
|----------|---------|
| **Arquitectura de referencia** | [diagrama_arquitectura.md](./diagramas/diagrama_arquitectura.md) |
| Contexto del sistema | [diagrama_contexto.md](./diagramas/diagrama_contexto.md) |
| Componentes | [diagrama_componentes.md](./diagramas/diagrama_componentes.md) |
| Despliegue | [diagrama_despliegue.md](./diagramas/diagrama_despliegue.md) |
| Casos de uso CU01–CU25 | [diagrama_casos_de_uso.md](./diagramas/diagrama_casos_de_uso.md) |
| Captura infracción | [flujo_captura_infraccion.md](./diagramas/flujo_captura_infraccion.md) |
| Grúa / depósito | [flujo_grua_deposito.md](./diagramas/flujo_grua_deposito.md) |
| Ciudadano pago/queja | [flujo_ciudadano_pago_queja.md](./diagramas/flujo_ciudadano_pago_queja.md) |

## 1. Arquitectura general

Diagrama de referencia (5 capas horizontales): [diagrama_arquitectura.md](./diagramas/diagrama_arquitectura.md).

El SCC sigue un modelo **cliente-servidor desacoplado**:

- **Cliente:** SPA React servida estáticamente desde Firebase Hosting.
- **Servidor:** API REST stateless en Cloud Run.
- **Persistencia:** PostgreSQL (Cloud SQL) para datos relacionales; Google Cloud Storage para binarios de evidencia.
- **Integraciones externas simuladas:** SEMOVI (API key), Finanzas (líneas/pagos demo), Nominatim (geocoding opcional).

```mermaid
flowchart TB
  subgraph Cliente
    Browser[Navegador móvil/desktop]
    IDB[(IndexedDB cola offline)]
  end
  subgraph GCP
    FH[Firebase Hosting]
    CR[Cloud Run scc-backend]
    SQL[(Cloud SQL PostgreSQL)]
    GCS[(Cloud Storage evidencias)]
    SM[Secret Manager]
  end
  Browser --> FH
  Browser --> CR
  Browser --> IDB
  CR --> SQL
  CR --> GCS
  CR --> SM
  CR --> Nominatim[Nominatim OSM]
```

*Versión ampliada con actores e integraciones:* [diagrama_contexto.md](./diagramas/diagrama_contexto.md) · [diagrama_despliegue.md](./diagramas/diagrama_despliegue.md).

## 2. Arquitectura backend

**Stack:** Node.js 20, TypeScript (strict), Express 5, Drizzle ORM, Zod, Vitest.

**Capas (Clean Architecture):**

| Capa | Responsabilidad | Ubicación |
|------|-----------------|-----------|
| Routes | Definición HTTP, OpenAPI JSDoc | `src/routes/` |
| Controllers | Adaptación req/res, mapeo HTTP status | `src/controllers/` |
| Services | Lógica de negocio, validación, queries | `src/services/` |
| Middlewares | Auth, roles, API key, rate limit | `src/middlewares/` |
| DB | Schema, pool, seed | `src/db/` |
| Utils | Geocoding, distancia, estadísticas, ZIP | `src/utils/` |

**Convenciones:**
- Respuesta éxito: `{ success: true, data: ... }`
- Respuesta error: `{ success: false, code, error, details? }`
- Errores de dominio con clases tipadas (`AuthError`, `InfraccionesError`, etc.)

## 3. Arquitectura frontend

**Stack:** React, TypeScript, Vite, React Router, Lucide icons.

**Estructura:**

| Carpeta | Contenido |
|---------|-----------|
| `src/pages/` | Pantallas por rol y portal público |
| `src/services/` | Clientes HTTP por dominio |
| `src/components/` | `ProtectedRoute`, modales, UI |
| `src/config/` | `API_URL` desde `VITE_API_URL` |

**RBAC:** `ProtectedRoute` (`src/components/ProtectedRoute.tsx`) decodifica JWT desde `localStorage` (`scc_token`) y aplica `allowedRoles`. Redirige a `ROLE_HOME` por rol si la ruta no corresponde.

**Storage cliente:**

| Mecanismo | Uso |
|-----------|-----|
| `localStorage.scc_token` | JWT de sesión |
| `localStorage.scc_user` | Datos usuario post-login |
| `localStorage` (quejas) | Último ID queja para seguimiento |
| `sessionStorage.scc_flash` | Mensaje one-shot tras cambio de contraseña |
| IndexedDB `scc_offline_db` | Cola offline HU001 |

**Offline:** `offlineQueueService.ts` (store `infracciones_pendientes`) + `offlineSyncService.ts` (auto-sync en evento `online` desde `DashboardPage`).

**Servicios HTTP (12):** `authService`, `infraccionesService`, `gruasService`, `adminService`, `operacionesService`, `medioAmbienteService`, `quejasService`, `finanzasService`, `ciudadanoService`, `semoviService`, `offlineQueueService`, `offlineSyncService`.

Detalle en [18_auditoria_frontend.md](./18_auditoria_frontend.md). Vista de componentes: [diagrama_componentes.md](./diagramas/diagrama_componentes.md).

## 4. Clean Architecture aplicada

- **Independencia de frameworks:** servicios no importan Express.
- **Testabilidad:** inyección `{ db }` opcional en constructores de servicios.
- **Reglas de negocio centralizadas:** validación Zod y transacciones Drizzle en services.
- **Controllers delgados:** solo orquestan HTTP.

## 5. Base de datos

- **Motor:** PostgreSQL 15 en Cloud SQL.
- **ORM:** Drizzle con `drizzle-kit push` para sincronización de schema.
- **Conexión prod:** socket Unix `/cloudsql/INSTANCE` vía `DATABASE_URL`.
- **Entidades principales:** ver [09_modelo_datos.md](./09_modelo_datos.md).

## 6. Autenticación JWT

- Emisión en login con expiración **8 horas**.
- Payload: `id`, `userId`, `device_id`, `rol`, `requires_password_change`.
- Middleware valida firma, expiración y **sesión única** (`usuario.device_id === payload.device_id`).
- Secreto en variable `JWT_SECRET` (Secret Manager en prod).

## 7. API key SEMOVI

- Header: `x-api-key`
- Comparación timing-safe contra `SEMOVI_API_KEY`.
- Fallback dev: `segovi-dev-key` (solo desarrollo; prod usa Secret Manager).
- Rutas: `/api/semovi/*`

## 8. Roles y permisos

| Rol | Acceso principal |
|-----|------------------|
| `transito` | Dashboard captura, grúa, apoyo |
| `admin_scc` | Admin completo + acceso a módulos operativos |
| `operador_grua` | Pendientes, traslados, corralones |
| `encargado_deposito` | Corralones, ingreso, egreso |
| `medio_ambiente` | Solicitudes de apoyo |
| Ciudadano | Endpoints públicos `/api/ciudadano`, `/api/quejas`, `/api/finanzas` (consulta) |
| SEMOVI | `/api/semovi` con API key |

## 9. Cloud Run

- Contenedor Docker multi-stage (node:20-alpine).
- Puerto 8080, usuario no-root `node`.
- `--allow-unauthenticated` para API pública con JWT en rutas protegidas.
- `--add-cloudsql-instances` para conexión SQL.
- `trust proxy = 1` para rate limit por IP real.

## 10. Cloud SQL

- Instancia: `scc-backend-ets:us-central1:scc-postgres` *(según deploy.sh)*.
- Base de datos: `scc_db`.
- Credenciales vía `DATABASE_URL` (no documentar valores reales).

## 11. Cloud Storage

- Bucket: `scc-backend-ets-evidencias-878420104051` *(prod, según deploy.sh)*.
- Prefijo: `evidencias/` (`GCS_EVIDENCE_PREFIX`).
- URLs almacenadas como `gcs://bucket/prefix/file`.
- Driver seleccionado por `EVIDENCE_STORAGE_DRIVER=disk|gcs`.

## 12. Firebase Hosting

- **Proyecto Firebase:** `scc-frontend-ets` (`.firebaserc`).
- **URLs:** `https://scc-frontend-ets.web.app` y `https://scc-frontend-ets.firebaseapp.com`.
- **Build:** `npm run build` → carpeta `dist/` (`firebase.json`: `"public": "dist"`).
- **SPA rewrite:** todas las rutas → `/index.html`.
- **Variable build:** `VITE_API_URL` en `.env.production` → backend Cloud Run.
- **Deploy:** `firebase deploy --only hosting` desde `scc-frontend/`.

**Nota:** el backend GCP usa proyecto/recursos `scc-backend-ets`; el **hosting del SPA** está en proyecto Firebase **`scc-frontend-ets`** (distinto nombre, verificado en código).

## 13. Secret Manager

Secretos referenciados en deploy:
- `scc-jwt-secret` → `JWT_SECRET`
- `scc-semovi-key` → `SEMOVI_API_KEY`

## 14. IndexedDB offline

- Base: `scc_offline_db`, store `infracciones_pendientes`.
- Campos: placa, motivo, GPS, foto (Blob), status, IDs backend post-sync.
- Sync: `POST /api/infracciones/sync` + upload evidencias.

## 15. Flujo de datos — captura infracción

Diagrama completo (online + offline + consultas): [flujo_captura_infraccion.md](./diagramas/flujo_captura_infraccion.md).

```mermaid
sequenceDiagram
  participant O as Oficial
  participant F as Frontend
  participant IDB as IndexedDB
  participant API as Backend
  participant DB as PostgreSQL
  participant GCS as Cloud Storage

  O->>F: Captura placa, motivo, foto, GPS
  alt Online
    F->>API: POST /infracciones/sync
    API->>DB: INSERT idempotente
    API->>API: Geocoding + alertas + notificación
    F->>API: POST /infracciones/:id/evidencias
    API->>GCS: Store foto
    API->>DB: INSERT evidencia
  else Offline
    F->>IDB: Guardar pendiente
    Note over F,IDB: Al reconectar
    F->>API: Sync lote + upload fotos
  end
```

## 16. Flujo de datos — ciudadano por placa

Diagrama completo (línea, pago demo, quejas): [flujo_ciudadano_pago_queja.md](./diagramas/flujo_ciudadano_pago_queja.md).

```mermaid
sequenceDiagram
  participant C as Ciudadano
  participant F as Portal /ciudadano
  participant API as Backend
  participant DB as PostgreSQL

  C->>F: Ingresa placa
  F->>API: GET /ciudadano/vehiculos/:placa/infracciones
  API->>DB: Query sin UUID expuesto
  API-->>F: Folios + estado pago + notificaciones
  C->>F: Generar línea
  F->>API: POST .../lineas-captura
  C->>F: Pago demo
  F->>API: POST .../pago-demo
  API->>DB: linea pagada + infraccion pagada
```

## 17. Flujo grúa / depósito

Secuencia operativa: [flujo_grua_deposito.md](./diagramas/flujo_grua_deposito.md).

```mermaid
stateDiagram-v2
  [*] --> registrada
  registrada --> esperando_grua: Solicitar grúa
  esperando_grua --> en_traslado: Operador inicia traslado
  en_traslado --> en_deposito: Ingreso corralón
  en_deposito --> pagada: Egreso / pago
  registrada --> anulada: Admin anula
  pagada --> [*]
  anulada --> [*]
```

## 18. Diagrama textual de componentes

Diagrama Mermaid estructurado: [diagrama_componentes.md](./diagramas/diagrama_componentes.md).

```
[Firebase Hosting]
    LoginPage, DashboardPage, AdminDashboardPage, GruaDashboardPage,
    DepositoDashboardPage, CiudadanoPortalPage, ...

        │ HTTPS + Bearer JWT (rutas internas)
        ▼
[Cloud Run — Express]
    auth │ infracciones │ gruas │ operaciones │ admin │ semovi
    finanzas │ quejas │ ciudadano │ medio-ambiente │ evidencias

        │                    │
        ▼                    ▼
[Cloud SQL]            [Cloud Storage]
 usuarios              fotos evidencia
 infracciones
 solicitudes_grua
 corralones
 ...
```

## 19. Decisiones técnicas

1. **Express 5 + TypeScript strict** para tipado y mantenibilidad académica.
2. **Drizzle** sobre SQL raw para schema como código versionado.
3. **Vitest** por velocidad y compatibilidad ESM/CJS del proyecto.
4. **Multer + GCS abstraction** para evidencias environment-aware.
5. **Folio ciudadano** (8 chars del UUID) para privacidad en portal público.
6. **Rate limiting** por capas (global, auth, public).

## 20. Limitaciones técnicas

- Sin WebSockets: notificaciones web son pull (consulta por placa).
- CORS abierto en demo.
- Geocoding Nominatim con límite ~1 req/s.
- Cloud Run cold start posible en demo.
- IndexedDB no garantizado en todos los navegadores móviles.
- No hay CDN dedicado para evidencias (signed URLs no implementadas en demo).
