# Auditoría frontend — SCC (scc-frontend)

Documento generado por lectura directa del código en `scc-frontend/src/` (julio 2026). Complementa la documentación ETS con trazabilidad precisa ruta → componente → servicio → endpoint.

---

## 1. Stack y organización

| Elemento | Valor verificado |
|----------|------------------|
| Framework | React 19 + TypeScript |
| Build | Vite 8 (`npm run build` → `dist/`) |
| Routing | React Router 6 (`BrowserRouter`) |
| Estilos | Tailwind CSS 4 |
| Iconos | lucide-react |
| HTTP | `fetch` nativo (sin axios) |
| Estado | `useState` / `useEffect` por página (sin Redux/Zustand) |
| Auth cliente | JWT en `localStorage` (`scc_token`, `scc_user`) |
| Offline | IndexedDB vía `offlineQueueService` + `offlineSyncService` |

**Carpetas relevantes:** `src/pages/`, `src/services/`, `src/components/ProtectedRoute.tsx`, `src/config/api.ts`.

---

## 2. Rutas verificadas

Todas las rutas declaradas en `App.tsx` coinciden con la lista solicitada. No hay rutas adicionales ocultas.

| Ruta | Componente | Protección | Roles `allowedRoles` |
|------|------------|------------|----------------------|
| `/` | `LoginPage` | Pública | — |
| `/quejas` | `QuejasPublicPage` | Pública | — |
| `/pagos` | `PagosPublicPage` | Pública | — |
| `/ciudadano` | `CiudadanoPortalPage` | Pública | — |
| `/dashboard` | `DashboardPage` | JWT + RBAC | `transito` |
| `/admin` | `AdminDashboardPage` | JWT + RBAC | `admin_scc` |
| `/admin/estadisticas` | `StatsDashboardPage` | JWT + RBAC | `admin_scc` |
| `/admin/semovi` | `SemoviSimulatorPage` | JWT + RBAC | `admin_scc` |
| `/admin/quejas` | `AdminQuejasPage` | JWT + RBAC | `admin_scc` |
| `/admin/finanzas` | `AdminFinanzasPage` | JWT + RBAC | `admin_scc` |
| `/grua` | `GruaDashboardPage` | JWT + RBAC | `operador_grua`, `admin_scc` |
| `/deposito` | `DepositoDashboardPage` | JWT + RBAC | `encargado_deposito`, `admin_scc` |
| `/medio-ambiente` | `MedioAmbienteDashboardPage` | JWT + RBAC | `medio_ambiente`, `admin_scc` |
| `/apoyo` | `ApoyoTransitoPage` | JWT + RBAC | `transito`, `admin_scc` |
| `/cambiar-password` | `ChangePasswordPage` | JWT (sin rol) | Cualquier autenticado |

**Ciudadano público:** accede sin login a `/ciudadano`, `/pagos`, `/quejas`. Enlaces desde `LoginPage`.

**Nota post-login:** `LoginPage` navega siempre a `/dashboard`; `ProtectedRoute` redirige al *home* del rol si no es tránsito (`ROLE_HOME` en `ProtectedRoute.tsx`).

---

## 3. Tabla ruta → componente → rol → HU

| Ruta | Componente | Rol(es) | HUs principales |
|------|------------|---------|-----------------|
| `/` | LoginPage | Todos (login) | HU002 |
| `/cambiar-password` | ChangePasswordPage | Autenticado | HU002 |
| `/dashboard` | DashboardPage | transito | HU001, HU003, HU004 |
| `/apoyo` | ApoyoTransitoPage | transito | HU005 |
| `/admin` | AdminDashboardPage | admin_scc | HU006, HU007, HU008, HU009 |
| `/admin/estadisticas` | StatsDashboardPage | admin_scc | HU010 |
| `/admin/semovi` | SemoviSimulatorPage | admin_scc | HU011 |
| `/admin/finanzas` | AdminFinanzasPage | admin_scc | HU017, HU018 |
| `/admin/quejas` | AdminQuejasPage | admin_scc | HU019 |
| `/grua` | GruaDashboardPage | operador_grua, admin_scc | HU012, HU013 |
| `/deposito` | DepositoDashboardPage | encargado_deposito, admin_scc | HU013, HU014, HU015 |
| `/medio-ambiente` | MedioAmbienteDashboardPage | medio_ambiente | HU021 |
| `/ciudadano` | CiudadanoPortalPage | Público | HU017, HU018, HU019, HU020 |
| `/pagos` | PagosPublicPage | Público | HU017, HU018 |
| `/quejas` | QuejasPublicPage | Público | HU019 |

**HU016 (estadísticas SEMOVI):** no hay pantalla frontend; solo API backend con `x-api-key`. El simulador SEMOVI (`/admin/semovi`) registra infracciones (HU011), no consulta estadísticas.

---

## 4. Tabla servicio frontend → endpoints → auth → HU

| Servicio | Método(s) | Endpoint(s) | Auth | HU |
|----------|-----------|-------------|------|-----|
| `authService` | login | `POST /auth/login` | Público | HU002 |
| | logout (local) | — | — | HU002 |
| | actualizarPassword | `POST /auth/cambiar-password` | JWT | HU002 |
| `infraccionesService` | getInfracciones | `GET /infracciones` | JWT | HU001 |
| | syncInfracciones | `POST /infracciones/sync` | JWT | HU001 |
| | uploadEvidencia | `POST /infracciones/:id/evidencias` | JWT multipart | HU001 |
| | getEvidenciaBlob | `GET /infracciones/:id/evidencias` | JWT | HU006, HU009 |
| `gruasService` | solicitarGrua | `POST /gruas/solicitar` | JWT | HU003 |
| | obtenerEstadoSolicitud | `GET /gruas/:id/estado` | JWT | HU004 |
| | activarRecordatorio | `POST /gruas/:id/recordatorio` | JWT | HU004 |
| `adminService` | buscarInfracciones | `GET /admin` | JWT admin | HU006 |
| | actualizarInfraccion | `PATCH /admin/:id` | JWT admin | HU007 |
| | obtenerAuditoria | `GET /admin/:id/auditoria` | JWT admin | HU008 |
| | obtenerEstadisticas | `GET /admin/estadisticas` | JWT admin | HU010 |
| | descargarZipEvidencias | `GET /admin/:id/evidencias/zip` | JWT admin | HU009 |
| `operacionesService` | listarSolicitudesGruaPendientes | `GET /operaciones/grua/pendientes` | JWT | HU012 |
| | listarTrasladosActivosGrua | `GET /operaciones/grua/activos` | JWT | HU012 |
| | iniciarTraslado | `POST /operaciones/grua/:id/iniciar-traslado` | JWT | HU012 |
| | listarCorralones | `GET /operaciones/corralones` | JWT | HU013 |
| | listarPendientesIngresoDeposito | `GET /operaciones/deposito/pendientes-ingreso` | JWT | HU014 |
| | crearIngresoDeposito | `POST /operaciones/deposito/ingresos` | JWT | HU014 |
| | listarIngresosDeposito | `GET /operaciones/deposito/ingresos` | JWT | HU014, HU015 |
| | registrarEgreso | `POST /operaciones/deposito/:id/egreso` | JWT | HU015 |
| `medioAmbienteService` | crearSolicitudApoyo | `POST /medio-ambiente/solicitudes` | JWT | HU021 |
| | listarSolicitudesApoyo | `GET /medio-ambiente/solicitudes` | JWT | HU005, HU021 |
| | atenderSolicitudApoyo | `POST /medio-ambiente/solicitudes/:id/atender` | JWT | HU005 |
| | actualizarEstatusSolicitudApoyo | `PATCH /medio-ambiente/solicitudes/:id/estatus` | JWT | HU005, HU021 |
| `quejasService` | crearQueja | `POST /quejas` | Público | HU019 |
| | consultarQueja | `GET /quejas/:id` | Público | HU019 |
| | listarQuejas | `GET /quejas` | JWT admin | HU019 |
| | actualizarEstatusQueja | `PATCH /quejas/:id/estatus` | JWT admin | HU019 |
| `finanzasService` | crearLineaCaptura | `POST /finanzas/lineas-captura` | JWT admin | HU017 |
| | consultarLineaCapturaPublica | `GET /finanzas/lineas-captura/:linea` | Público | HU017, HU018 |
| | listarPagos | `GET /finanzas/pagos` | JWT admin | HU018 |
| | simularPago | `POST /finanzas/lineas-captura/:linea/simular-pago` | JWT admin | HU017 |
| | consultarHistorial | `GET /finanzas/historial` | JWT admin | HU018 |
| `ciudadanoService` | consultarInfraccionesPorPlaca | `GET /ciudadano/vehiculos/:placa/infracciones` | Público | HU018, HU020 |
| | listarNotificacionesPorPlaca | `GET /ciudadano/vehiculos/:placa/notificaciones` | Público | HU020 |
| | marcarNotificacionesVistas | `POST .../notificaciones/marcar-vistas` | Público | HU020 |
| | generarLineaPorPlaca | `POST .../lineas-captura` | Público | HU017, HU018 |
| | crearQuejaPorPlaca | `POST .../quejas` | Público | HU019 |
| | pagarLineaDemoCiudadano | `POST /ciudadano/lineas-captura/:linea/pago-demo` | Público | HU018 |
| `semoviService` | registrarInfraccionAutomatica | `POST /semovi/infracciones` | API key header | HU011 |
| `offlineQueueService` | CRUD IndexedDB | — (local) | — | HU001 |
| `offlineSyncService` | syncPendingInfracciones | sync + upload vía infraccionesService | JWT | HU001 |

Base URL: `VITE_API_URL` o default en `src/config/api.ts` → Cloud Run `/api`.

---

## 5. RBAC frontend (`ProtectedRoute`)

Orden de comprobaciones:

1. Sin `scc_token` → redirect `/`.
2. `requires_password_change === true` y ruta ≠ `/cambiar-password` → redirect `/cambiar-password`.
3. Rol no en `allowedRoles` → redirect `ROLE_HOME[rol]`:

| Rol | Home |
|-----|------|
| transito | `/dashboard` |
| admin_scc | `/admin` |
| operador_grua | `/grua` |
| encargado_deposito | `/deposito` |
| medio_ambiente | `/medio-ambiente` |

`admin_scc` puede entrar a `/grua`, `/deposito`, `/medio-ambiente`, `/apoyo` porque figura en esos `allowedRoles`.

---

## 6. Flujos UI principales (por página)

### LoginPage (`/`)
- Campos: placa empleado, contraseña.
- Estados: `loading`, `error`, `notice` (flash desde `sessionStorage.scc_flash`).
- Post-login: navega a `/dashboard` (RBAC corrige ruta).
- Enlaces públicos: `/ciudadano`, `/quejas`, `/pagos`.

### ChangePasswordPage (`/cambiar-password`)
- Validación cliente: 8+ chars, mayúscula, minúscula, número, especial.
- Éxito: logout + `sessionStorage` mensaje + redirect login.
- Endpoint: `authService.actualizarPassword` → `POST /auth/cambiar-password`.

### DashboardPage (`/dashboard`) — HU001, HU003, HU004
- Formulario: placa (regex 6–7 alfanum.), motivo (select), edad conductor opcional, foto cámara.
- GPS alta precisión; precalentamiento al montar.
- Online: sync → upload evidencia → alertas → opción solicitar grúa.
- Offline: cola IndexedDB; banner `WifiOff`; botón sync manual; auto-sync en evento `online`.
- Grúa: `gruasService.solicitarGrua`, estado, recordatorio.
- Estados: `loading`, `error`, `success`, `offlineNotice`, `syncMessage`, contador pendientes.

### AdminDashboardPage (`/admin`)
- Filtros AND: placa, estatus, fechas; paginación.
- Panel lateral: detalle, evidencia (blob JWT), edición, auditoría, ZIP.
- Estados: `loading`, `refreshing`, `error`, secciones edit/audit.

### StatsDashboardPage (`/admin/estadisticas`)
- Filtros fecha; KPIs y listas para gráficas (`adminService.obtenerEstadisticas`).

### SemoviSimulatorPage (`/admin/semovi`)
- Formulario cámara simulada; `semoviService` con API key embebida demo.
- **Limitación:** no consume `GET /semovi/estadisticas` (HU016 sin UI).

### GruaDashboardPage (`/grua`)
- Tabs/listas: pendientes + traslados activos.
- Modal checklist → `operacionesService.iniciarTraslado`.
- Manejo `OPERADOR_GRUA_OCUPADO`.

### DepositoDashboardPage (`/deposito`)
- Corralones, pendientes ingreso, ingresos activos, egreso.
- Checklist ingreso similar a grúa.

### MedioAmbienteDashboardPage + ApoyoTransitoPage
- MA: crear solicitud GPS, listar propias.
- Tránsito: listar pendientes, aceptar apoyo, completar.

### CiudadanoPortalPage (`/ciudadano`)
- Consulta placa; badge notificaciones HU020; generar línea; pago demo modal; quejas.
- Usa `folio_ciudadano` (no UUID).

### PagosPublicPage / QuejasPublicPage
- Consulta línea pública / seguimiento queja por ID.
- `localStorage` guarda último ID queja para conveniencia.

---

## 7. Manejo de estado y storage

| Mecanismo | Clave / nombre | Uso |
|-----------|----------------|-----|
| `localStorage` | `scc_token` | JWT |
| `localStorage` | `scc_user` | Objeto usuario post-login |
| `localStorage` | `scc_last_queja_id` | Último ID queja (portal/quejas) |
| `sessionStorage` | `scc_flash` | Mensaje one-shot post cambio password |
| IndexedDB | `scc_offline_db` / `infracciones_pendientes` | Cola offline HU001 |

No se usa `sessionStorage` para sesión JWT.

---

## 8. Offline frontend (HU001)

**Cola (`offlineQueueService.ts`):**
- DB: `scc_offline_db`, versión 1.
- Store: `infracciones_pendientes` (keyPath `id`).
- Registro: placa, motivo, edad, lat/lng, `foto` Blob, status (`pendiente`|`sincronizando`|`error`), `backend_infraccion_id`, `evidencia_subida`.

**Sync (`offlineSyncService.ts`):**
- Secuencia: sync lote → obtener ID → upload foto → eliminar de cola.
- `offline_sync_id` = UUID del item local.
- Auto-sync: `DashboardPage` escucha `online` y llama `syncPendingInfracciones`.
- Detección red: `navigator.onLine`, `isNetworkError`, `shouldQueueOffline`.

**Limitaciones documentadas:**
- Safari iOS: comentarios explícitos en código sobre `fetch`/`TypeError`; comportamiento offline **no garantizado**.
- Validado en diseño para **Chrome móvil** (demo ETS).
- Sin Service Worker / PWA.

---

## 9. Firebase Hosting

| Parámetro | Valor verificado (`.firebaserc`, `firebase.json`) |
|-----------|-----------------------------------------------------|
| Project ID | **`scc-frontend-ets`** |
| Public dir | `dist` |
| SPA rewrite | `** → /index.html` |
| Build env | `.env.production` → `VITE_API_URL` Cloud Run |
| Deploy | `npm run build && firebase deploy --only hosting` |

**URLs frontend (convención Firebase):**
- https://scc-frontend-ets.web.app
- https://scc-frontend-ets.firebaseapp.com

**Corrección aplicada:** documentación previa citaba `scc-backend-ets.web.app`; el Project ID real del frontend es `scc-frontend-ets`.

**Backend API (sin cambio):** https://scc-backend-878420104051.us-central1.run.app/api

---

## 10. Limitaciones frontend detectadas

1. **HU016 sin UI** — estadísticas SEMOVI solo vía API externa.
2. **API key SEMOVI en cliente** — `semoviService.ts` incluye key demo hardcodeada; no usar en producción real.
3. **Login siempre apunta a `/dashboard`** — depende de `ProtectedRoute` para redirigir otros roles.
4. **Sin tests automatizados frontend** — no hay Vitest/Jest en `package.json`.
5. **Bundle > 500 kB** — warning Vite; sin code-splitting.
6. **Pago demo** — modal en portal; no pasarela bancaria.
7. **HU020** — solo UI web; sin correo.

---

## 11. Recomendaciones post-entrega

1. Redirigir post-login según `rol` del JWT (evitar paso intermedio por `/dashboard`).
2. Mover API key SEMOVI a proxy backend; no embeber en SPA.
3. Añadir pantalla admin o herramienta para HU016 stats.
4. Suite E2E (Playwright) por rol y flujo offline Chrome.
5. Code-splitting por rutas para reducir bundle inicial.
6. PWA + Service Worker para offline robusto.

---

## 12. Build verificado

```
npm run build  →  exit 0 (Vite, dist/ generado)
```

Sin suite de tests frontend en el repositorio.
