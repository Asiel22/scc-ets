# CONTEXTO COMPLETO — Proyecto "SCC Backend"

> Documento de contexto autocontenido para retomar el proyecto o pasárselo a otro
> asistente (ChatGPT, etc.). El estado del código actual es la suma de todas las
> sesiones de trabajo.
>
> ⚠️ **Antes de compartir fuera del repo:** `deploy.sh` contiene una contraseña
> real de BD y nombres de secretos de GCP. Redáctalos antes de pegar en cualquier
> chat externo.

---

## 1. Qué es

Backend de un **Sistema de Control de Circulación (SCC)**: sistema gubernamental
para gestionar **infracciones de tránsito** y **logística de grúas/depósitos** en
CDMX. Da servicio a: oficiales de tránsito (app móvil con soporte offline),
administradores del SCC (dashboard web), operadores de grúa, encargados de
corralón e integraciones sistema-a-sistema (SEMOVI). Proyecto académico para un ETS.

## 2. Stack técnico

- **Runtime:** Node.js 20 + TypeScript (strict mode). `"type": "commonjs"`, imports con extensión `.js`.
- **Framework:** Express 5.
- **ORM/DB:** Drizzle ORM + PostgreSQL 15 (UUIDs con `gen_random_uuid()`).
- **Validación:** Zod v4.
- **Auth:** `jsonwebtoken` (JWT) + `bcryptjs`.
- **Archivos:** `multer` (evidencias a disco en `uploads/`).
- **Seguridad/infra:** `helmet`, `cors`, `morgan`, `express-rate-limit`.
- **Docs:** `swagger-jsdoc` + `swagger-ui-express` en `/api-docs`.
- **Tests:** Vitest (13 tests, todos en verde).
- **Deploy:** Docker multi-stage → Google Cloud Run + Cloud SQL (Postgres). Puerto 8080.
- **Scripts npm:** `dev` (tsx watch), `build` (tsc), `start`, `db:generate`, `db:push`, `db:seed`, `test`, `test:watch`.

## 3. Arquitectura y convenciones (reglas de oro)

Clean Architecture por capas estrictas:

- **`controllers/`**: solo HTTP (leen req, llaman al servicio, devuelven respuesta). CERO lógica de negocio.
- **`services/`**: TODA la lógica de negocio, validaciones Zod y queries Drizzle. No conocen Express.
- **`middlewares/`**: intercepción (JWT, roles, API key, rate limit).
- **`routes/`**: definición de endpoints + documentación OpenAPI en JSDoc.

Convenciones clave:

- **Formato de respuesta API (estricto):**
  - Éxito: `{ success: true, data: ... }` (a veces con `message`/campos extra).
  - Error: `{ success: false, code: 'ERROR_CODE', error: 'Mensaje en español', details?: {...} }`.
- **Manejo de errores:** cada servicio lanza una clase de error propia con propiedad `code`
  (`AuthError`, `InfraccionesError`, `GruasError`, `AdminError`, `SemoviError`,
  `OperacionesError`, `EvidenciasError`). El controlador mapea `code → HTTP status`
  con un `Record<ErrorCode, number>`.
- **Nombres:** `snake_case` para columnas DB y payloads JSON; `camelCase` para variables/funciones TS. Mensajes de error en español.
- **Seguridad por defecto:** prevención IDOR (validar `oficial_id = req.user.id` en
  operaciones sobre infracciones); idempotencia en inserts masivos con
  `onConflictDoNothing({ target: offline_sync_id })`.
- **Patrón de inyección para tests:** cada servicio recibe `{ db }` opcional en el
  constructor (`new XService({ db })`), permitiendo inyectar un doble de Drizzle.
  Se exporta también una instancia singleton (`xService`).

## 4. Estructura de carpetas

```
scc-backend/
├── src/
│   ├── index.ts                      # Bootstrap Express, middlewares globales, montaje de routers
│   ├── config/
│   │   └── swagger.ts                # Config OpenAPI
│   ├── db/
│   │   ├── index.ts                  # Pool pg + drizzle(db) + export schema
│   │   ├── schema.ts                 # Tablas, enums, relaciones y tipos ($inferSelect/$inferInsert)
│   │   └── seed.ts                   # Seed: usuario sistema SEMOVI + oficial de prueba
│   ├── middlewares/
│   │   ├── auth.middleware.ts        # Verifica JWT + sesión única (device_id) → req.user, req.auth
│   │   ├── roles.middleware.ts       # requireRoles([...]) RBAC
│   │   ├── api-key.middleware.ts     # x-api-key para SEMOVI
│   │   └── rate-limit.middleware.ts  # globalLimiter (100/15min) y authLimiter (10/15min)
│   ├── services/
│   │   ├── auth.service.ts
│   │   ├── infracciones.service.ts
│   │   ├── gruas.service.ts
│   │   ├── operaciones.service.ts
│   │   ├── admin.service.ts
│   │   ├── semovi.service.ts
│   │   ├── evidencias.service.ts
│   │   └── __tests__/                # admin, gruas, operaciones (vitest)
│   ├── controllers/                  # 1 por dominio (auth, infracciones, gruas, operaciones, admin, semovi, evidencias)
│   ├── routes/                       # auth, infracciones, gruas, admin, semovi, evidencias
│   └── utils/
│       └── geocoding.ts              # obtenerDireccion() reverse geocoding (Nominatim)
├── uploads/                          # Evidencias en disco (rutas relativas /uploads/<file>)
├── docs/historias_de_usuario.md      # Las 21 HUs
├── drizzle.config.ts                 # out: ./drizzle, dialect postgresql
├── Dockerfile                        # multi-stage node:20-alpine, usuario no-root, EXPOSE 8080
├── deploy.sh                         # gcloud run deploy (Cloud Run + Cloud SQL)
├── .env(.example)                    # PORT, DATABASE_URL, JWT_SECRET (+ SEMOVI_API_KEY en prod)
└── package.json
```

## 5. Modelo de datos (PostgreSQL vía Drizzle)

**Enums:**

- `role`: `transito | medio_ambiente | admin_scc | operador_grua | encargado_deposito`
- `infraccion_status`: `registrada | esperando_grua | en_traslado | en_deposito | pagada | anulada`
- `grua_status`: `pendiente | asignada | en_camino | completada | retrasada`
- `queja_status`: `recibida | en_revision | resuelta`
- `apoyo_status`: `pendiente | en_camino | completada`

**Tablas:**

- **`usuarios`**: `id` (uuid pk), `placa_empleado` (varchar unique), `password_hash` (text),
  `rol` (enum), `device_id` (varchar, nullable ← sesión única),
  **`requires_password_change` (bool NOT NULL default true)**, `activo` (bool default true), `created_at`.
- **`infracciones`**: `id`, `placa_vehiculo` (varchar 20), `motivo` (varchar 255),
  `latitud` (text), `longitud` (text), **`direccion_formateada` (text, nullable)**,
  `oficial_id` (fk→usuarios, restrict), `estatus` (enum default registrada),
  `offline_sync_id` (varchar 100, unique, NOT NULL ← idempotencia), `created_at`, `updated_at`.
- **`evidencias`**: `id`, `infraccion_id` (fk→infracciones, cascade),
  `url_archivo` (text, guarda `/uploads/<file>`), `created_at`.
- **`auditoria_infracciones`**: `id`, `infraccion_id` (fk cascade),
  `administrador_id` (fk→usuarios restrict), `cambios_json` (jsonb), `created_at`.
- **`solicitudes_grua`**: `id`, `infraccion_id` (fk cascade),
  `operador_id` (fk→usuarios set null, nullable), `estatus` (grua_status default pendiente),
  `prioridad` (int default 1, **menor = más urgente**), `recordatorio_activo` (bool default false),
  `created_at`, `updated_at`.
- **`corralones`**: `id`, `nombre`, `latitud`, `longitud`, `capacidad_maxima` (int),
  `ocupacion_actual` (int default 0), `created_at`.
- **`ingresos_deposito`**: `id`, `folio_ingreso` (varchar unique), `infraccion_id` (fk restrict),
  `corralon_id` (fk restrict), `encargado_id` (fk restrict),
  `estado_vehiculo_json` (jsonb ← checklist), `fecha_salida` (timestamp nullable), `created_at`.
- **`quejas`**: `id`, `infraccion_id` (fk cascade), `motivo_queja` (text),
  `estatus` (queja_status default recibida), `created_at`, `updated_at`.
- **`solicitudes_apoyo`**: `id`, `oficial_solicitante_id` (fk cascade),
  `oficial_asignado_id` (fk set null nullable), `latitud`, `longitud`,
  `estatus` (apoyo_status default pendiente), `created_at`.

Hay relaciones Drizzle (`relations`) definidas entre todas ellas, y tipos exportados
`X` (`$inferSelect`) y `NuevaX` (`$inferInsert`).

## 6. Endpoints (montados en `src/index.ts`)

Middlewares globales: `helmet`, `morgan('dev')`, `cors`, `express.json({limit:'10mb'})`,
`/api-docs` (público), luego `globalLimiter`. `trust proxy = 1`.

| Método | Ruta | Protección | HU | Qué hace |
|---|---|---|---|---|
| GET | `/health` | — | — | Healthcheck |
| POST | `/api/auth/login` | authLimiter | HU002 | Login placa+password, emite JWT 8h, rota `device_id` (sesión única) |
| POST | `/api/auth/update-password` | JWT | HU002 | Cambio de password validando `device_id` (flujo original) |
| POST | `/api/auth/cambiar-password` | JWT | HU002 | Cambio obligatorio: re-hash + `requires_password_change=false` |
| POST | `/api/auth/logout` | JWT | HU002 | Invalida `device_id` (NULL) |
| GET | `/api/infracciones/` | JWT | HU006 | Lista para dashboard (incluye lat/lng/direccion_formateada) |
| POST | `/api/infracciones/sync` | JWT | HU001 | Sincroniza lote offline (idempotente) + reverse geocoding + alertas |
| POST | `/api/infracciones/:id/solicitar-grua` | JWT | HU003 | Transición a `esperando_grua` + simulación de asignación (SLA 15 min) |
| PATCH | `/api/infracciones/:id/iniciar-traslado` | JWT + roles `operador_grua`,`admin_scc` | HU012/014 | `esperando_grua → en_traslado` |
| PATCH | `/api/infracciones/:id/ingresar-deposito` | JWT + roles `encargado_deposito`,`admin_scc` | HU014 | `en_traslado → en_deposito` |
| POST | `/api/infracciones/:id/evidencias` | JWT + multer | HU001 | Sube foto (JPEG/PNG/WEBP, máx 5MB) a `uploads/` |
| GET | `/api/infracciones/:id/evidencias` | JWT | HU006 | Descarga la foto (evidencia más reciente) con `res.sendFile` |
| POST | `/api/gruas/solicitar` | JWT | HU003 | Persiste `solicitudes_grua` (pendiente) con prioridad ALTA/NORMAL + FIFO |
| GET | `/api/admin/` | JWT + rol `admin_scc` | HU006 | Búsqueda dinámica paginada (filtros AND: placa ilike, estatus, rango fechas) |
| PATCH | `/api/admin/:id` | JWT + rol `admin_scc` | HU007/008 | Modifica infracción (corrección placa ≤3 chars Levenshtein) + auditoría transaccional |
| POST | `/api/semovi/infracciones` | API key (`x-api-key`) | HU011 | Recibe infracción externa, idempotente por `folio_semovi` |
| GET | `/uploads/:filename` | JWT | HU001 | Descarga evidencia por nombre de archivo (con defensa path traversal) |

## 7. Seguridad

- **`authMiddleware`**: exige `Authorization: Bearer <jwt>`. Verifica firma con
  `JWT_SECRET`, exige claims `userId` + `device_id`, carga el usuario y valida
  **sesión única** (`usuario.device_id === payload.device_id`). Puebla `req.user`
  (fila completa) y `req.auth` (payload). Errores:
  `TOKEN_MISSING/EXPIRED/INVALID_TOKEN/MALFORMED_TOKEN/INVALID_SESSION`.
- **JWT payload actual:** `{ id, userId, device_id, rol, requires_password_change }`.
  `id`/`rol`/`requires_password_change` los consume el frontend (RBAC + HU002);
  `userId`/`device_id` los usa el middleware. (`userId` se mantiene por compat; `id` es alias.)
- **`requireRoles([roles])`**: RBAC, se monta después de `authMiddleware`.
- **`apiKeyMiddleware`**: header `x-api-key` vs `SEMOVI_API_KEY` (fallback dev `segovi-dev-key`).
- **Rate limit**: global 100/15min; auth 10/15min.

## 8. Estado de las 21 Historias de Usuario

**Implementadas (total o parcialmente):**

- **HU001** Registro/sync offline de infracciones ✅ (sync idempotente, evidencias, alertas, reverse geocoding).
- **HU002** Auth + sesión única + cambio de contraseña obligatorio ✅ (login/logout/update-password/cambiar-password, `requires_password_change`).
- **HU003** Solicitud y priorización de grúa ✅ (dos flujos: simulación de asignación con SLA 15 min + persistencia en cola priorizada ALTA/NORMAL + FIFO). Pendiente fino: temporizador de 2h (HU004) y cercanía real por lat/lng.
- **HU006** Búsqueda y vista detallada ✅ (búsqueda admin con filtros AND + paginación; listado con ubicación; descarga de evidencia).
- **HU007/HU008** Modificación + auditoría ✅ (Levenshtein ≤3 en placa, auditoría transaccional con diff JSON).
- **HU011** Recepción desde SEMOVI ✅ (API key, idempotente).
- **HU012/HU014** Registro de arrastre / máquina de estados de traslado e ingreso a depósito ✅ (transiciones; el checklist `estado_vehiculo_json` tiene tabla pero falta endpoint de captura).

**Con tabla creada pero SIN endpoints todavía (pendientes):**

- **HU004** Recordatorio/temporizador de grúa (existe `recordatorio_activo`).
- **HU005 / HU021** Apoyo tránsito ↔ medio ambiente (existe `solicitudes_apoyo`).
- **HU013 / HU015** Capacidad de corralón / egreso (existen `corralones`, `ingresos_deposito.fecha_salida`).
- **HU019** Quejas (existe tabla `quejas`).

**No iniciadas:** HU009 (zip de evidencias), HU010 (estadísticas/KPIs), HU016 (datos
brutos para SEMOVI), HU017 (líneas de captura Finanzas), HU018 (historial pagos
conductor), HU020 (notificaciones al conductor).

## 9. Cambios realizados en la última sesión

**Tarea 1 — Bug del motor de alertas + reverse geocoding (HU001):**

- Motor de alertas en `infracciones.service.ts`: conteo real de infracciones previas
  por placa y regla **`>= 3`** (antes solo había simulación aleatoria; el bug era que
  "alertaba en la 3ra pero callaba en la 4ta"). Ahora
  `inmovilizar = (infracciones_previas >= 3) || reporte_robo`. `AlertaVehiculo` incluye `infracciones_previas`.
- Nuevo util `src/utils/geocoding.ts` → `obtenerDireccion(lat, lng)`: `fetch` a Nominatim
  (`https://nominatim.openstreetmap.org/reverse?format=json&lat=&lon=`), header `User-Agent`,
  extrae `display_name`, **try/catch con fallback `'Dirección no disponible'`** (nunca lanza).
- En `syncOffline`, antes de insertar en Drizzle se resuelven las coordenadas a dirección
  (`Promise.all`) y se guardan en `direccion_formateada`.
- Nueva columna `infracciones.direccion_formateada` (text nullable).

**Tarea 2 — Datos para la vista detallada del frontend:**

- `listarInfracciones` ahora devuelve además `latitud`, `longitud`, `direccion_formateada`.
- Nuevo endpoint **`GET /api/infracciones/:id/evidencias`** (JWT): método de servicio
  `obtenerEvidenciaDeInfraccion` (evidencia más reciente), controlador que reconstruye la
  ruta en disco con `path.basename` (anti path-traversal), verifica existencia
  (404 `FILE_NOT_FOUND`) y responde con `res.sendFile`. Nuevo error `EVIDENCIA_NOT_FOUND` (404).

**Tarea 3 — Enriquecer el JWT para RBAC/HU002:**

- Columna `usuarios.requires_password_change` (bool NOT NULL default true).
- `jwt.sign` ahora incluye `id`, `rol`, `requires_password_change` (manteniendo
  `userId`/`device_id`). Se actualizaron los tipos `AuthTokenPayload` y `AuthenticatedUser`.

**Tarea 4 — Endpoint de cambio de contraseña obligatorio (HU002):**

- Nuevo `AuthService.cambiarPassword(userId, nuevaContrasena)`: valida fortaleza
  (`passwordSchema`: ≥8, 1 mayúscula, 1 especial), re-hashea con bcrypt y hace `UPDATE`
  de `password_hash` + `requires_password_change=false`.
- Nuevo controlador `cambiarPassword` y ruta **`POST /api/auth/cambiar-password`** (JWT).
  No revalida `device_id` porque `authMiddleware` ya validó la sesión.

**Tarea 5 — HU003 persistencia y priorización de grúas:**

- Nuevo método `GruasService.crearSolicitudGrua(infraccionId, lat, lng, tipoInfraccion)`:
  valida (Zod), verifica que la infracción exista, calcula prioridad e **inserta en
  `solicitudes_grua` (estatus `pendiente`)**.
- `evaluarPrioridad`: **ALTA** para parquímetros / servicios especiales / residentes;
  **NORMAL** el resto. Mapeo a `prioridad` int (ALTA=1, NORMAL=2).
- `buscarColaPriorizada` ("grúa ideal"): ordena pendientes por `prioridad ASC` y, ante
  empate, `created_at ASC` (**FIFO**). Devuelve `posicion_en_cola` y `total_en_cola`.
- Nuevo controlador `crearSolicitudGruaController`, nuevo archivo `src/routes/gruas.routes.ts`
  con **`POST /api/gruas/solicitar`** (JWT), montado en `/api/gruas`. Nuevo error `VALIDATION_ERROR` (400) en grúas.
- **Nota:** ya existía `GruasService.solicitarGrua(infraccionId, oficialId)` (con tests y
  endpoint `/api/infracciones/:id/solicitar-grua`) que hace transición de estatus +
  simulación de asignación pero **no** persiste en `solicitudes_grua`. Por eso el nuevo
  método se llama `crearSolicitudGrua`. Conviven ambos flujos; podrían unificarse.

Tras cada tarea: `npx tsc --noEmit` y `npm test` en verde (13 tests), sin errores de lint.

## 10. Trabajo acumulado de sesiones previas

El estado actual del repo es la suma de todas las conversaciones anteriores. Lo ya
construido antes de la última sesión: setup base (TS strict, Drizzle, Pool pg, seed);
HU001 (sync + evidencias upload + descarga por filename); HU002 (login/logout/update-password,
sesión única por `device_id`, `authMiddleware`, rate limiting); HU003 flujo de simulación
de asignación (`solicitarGrua`, SLA 15 min, prioridades P1–P4, flag de temporizador);
HU006 búsqueda admin; HU007/008 modificación + auditoría con Levenshtein; HU011 recepción
SEMOVI con API key; HU012/014 operaciones (máquina de estados); RBAC (`requireRoles`);
Swagger; Dockerfile + `deploy.sh` (Cloud Run + Cloud SQL); y suite de tests (admin, gruas, operaciones).

## 11. Acciones pendientes / próximos pasos

1. **Aplicar migración de esquema a la BD** (columnas nuevas `direccion_formateada` y
   `requires_password_change`): `npm run db:push`. (Nota: `requires_password_change` default
   true marcará a TODOS los usuarios existentes, incluido el sistema SEMOVI, para cambiar
   contraseña; si no se desea, ajustar el seed a `false` para el usuario sistema.)
2. **Nominatim** tiene límite ~1 req/seg; el `sync` usa `Promise.all`. Para lotes grandes
   conviene serializar o cachear (el fallback ya evita caídas).
3. Decidir si unificar `solicitarGrua` (simulación) y `crearSolicitudGrua` (persistencia) en HU003.
4. Evaluar IDOR en `POST /api/gruas/solicitar` (hoy solo exige JWT, no valida dueño de la infracción).
5. HUs pendientes de endpoints: HU004, HU005/021, HU009, HU010, HU013, HU015, HU016–020.

## 12. Cómo correr / desplegar

```bash
# 1. Variables de entorno (.env)
PORT=8080
DATABASE_URL=postgres://user:password@localhost:5432/scc
JWT_SECRET=<secreto-largo-aleatorio>
# (prod) SEMOVI_API_KEY=<key>

# 2. Instalar y preparar BD
npm install
npm run db:push        # aplica el schema (incluye columnas nuevas)
npm run db:seed        # usuario sistema SEMOVI + oficial TRANS-001 / password Trans123!

# 3. Desarrollo
npm run dev            # tsx watch, levanta en :8080, docs en /api-docs

# 4. Tests / typecheck
npm test
npx tsc --noEmit

# 5. Build & prod
npm run build && npm start

# 6. Deploy (Cloud Run + Cloud SQL)
./deploy.sh
```

## 13. Notas / gotchas

- Proyecto CommonJS pero imports con extensión `.js` (aunque los archivos sean `.ts`).
- `latitud`/`longitud` se guardan como **text**, no numéricos.
- Evidencias: la imagen vive **en disco** (`uploads/`); en BD solo se guarda la ruta relativa `/uploads/<file>`.
- IDs malformados se tratan como "no encontrado" (se validan como UUID antes de tocar la BD para evitar errores de casteo de Postgres).
- El seed borra `infracciones` y `usuarios` antes de sembrar.
- Toda la salida de error sigue el formato `{ success:false, code, error }` y los `code` mapean a HTTP status en cada controlador.

## 14. Credenciales de prueba (seed)

- **placa_empleado:** `TRANS-001`
- **password:** `Trans123!`
- **rol:** `transito`
- Usuario de sistema SEMOVI con ID fijo `00000000-0000-0000-0000-000000000000` (rol `admin_scc`).
