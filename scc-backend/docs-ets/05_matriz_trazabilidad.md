# Matriz de trazabilidad (HU001–HU021)

> Columna **Servicio frontend** verificada en `scc-frontend/src/services/`. Detalle en [18_auditoria_frontend.md](./18_auditoria_frontend.md).

| HU | Necesidad | SRV | CU | Endpoint backend | Servicio frontend | Pantalla (componente) | Entidad | Pruebas | Estado | Evidencia demo |
|----|-----------|-----|-----|------------------|-------------------|----------------------|---------|---------|--------|----------------|
| HU001 | N02, N03 | SRV02, SRV03 | CU03–CU05 | `POST /sync`, `POST /:id/evidencias` | `infraccionesService`, `offlineQueueService`, `offlineSyncService` | `/dashboard` (`DashboardPage`) | `infracciones`, `evidencias` | `infracciones.service.test.ts` | Implementada | Captura + offline Chrome + sync |
| HU002 | N01 | SRV01 | CU01–CU02 | `POST /auth/login`, `POST /auth/cambiar-password` | `authService` | `/` (`LoginPage`), `/cambiar-password` | `usuarios` | Manual por rol | Implementada | Login móvil por rol |
| HU003 | N04 | SRV05 | CU06 | `POST /gruas/solicitar` | `gruasService` | `/dashboard` | `solicitudes_grua` | `gruas.service.test.ts` | Implementada | Solicitar grúa post-captura |
| HU004 | N05 | SRV05 | CU07 | `GET /gruas/:id/estado`, `POST /:id/recordatorio` | `gruasService` | `/dashboard` | `solicitudes_grua` | `gruas.service.test.ts` | Implementada | Recordatorio activo |
| HU005 | N18 | SRV12 | CU25 | `POST .../solicitudes/:id/atender` | `medioAmbienteService` | `/apoyo` (`ApoyoTransitoPage`) | `solicitudes_apoyo` | `medio-ambiente.service.test.ts` | Implementada | Aceptar apoyo |
| HU006 | N06 | SRV04 | CU08 | `GET /admin/` | `adminService`, `infraccionesService` | `/admin` (`AdminDashboardPage`) | `infracciones` | `admin.service.test.ts` | Implementada | Filtros + panel detalle |
| HU007 | N07 | SRV04 | CU09 | `PATCH /admin/:id` | `adminService` | `/admin` (panel edición) | `infracciones`, `auditoria_*` | `admin.service.test.ts` | Implementada | Editar/anular |
| HU008 | N07 | SRV04 | CU10 | `GET /admin/:id/auditoria` | `adminService` | `/admin` (pestaña auditoría) | `auditoria_infracciones` | `admin.service.test.ts` | Implementada | Historial JSON |
| HU009 | N08 | SRV03 | CU11 | `GET /admin/:id/evidencias/zip` | `adminService` | `/admin` (botón ZIP) | `evidencias` | `evidencias-zip.service.test.ts` | Implementada | Descarga ZIP |
| HU010 | N09 | SRV13 | CU12 | `GET /admin/estadisticas` | `adminService` | `/admin/estadisticas` (`StatsDashboardPage`) | `infracciones` | `estadisticas.test.ts` | Implementada | Gráficas KPI |
| HU011 | N10 | SRV07 | CU13 | `POST /semovi/infracciones` | `semoviService` | `/admin/semovi` (`SemoviSimulatorPage`) | `infracciones` | `semovi.service.test.ts` | Implementada | Simulador cámara |
| HU012 | N11 | SRV05 | CU15 | `POST /operaciones/grua/:id/iniciar-traslado` | `operacionesService` | `/grua` (`GruaDashboardPage`) | `solicitudes_grua` | `operaciones.service.test.ts` | Implementada | Checklist + activos |
| HU013 | N12 | SRV06 | CU16 | `GET /operaciones/corralones` | `operacionesService` | `/deposito`, `/grua` | `corralones` | `operaciones.service.test.ts` | Implementada | Capacidad disponible |
| HU014 | N12 | SRV06 | CU17 | `POST /operaciones/deposito/ingresos` | `operacionesService` | `/deposito` (`DepositoDashboardPage`) | `ingresos_deposito` | `operaciones.service.test.ts` | Implementada | Folio ingreso |
| HU015 | N12 | SRV06 | CU18 | `POST .../deposito/:id/egreso` | `operacionesService` | `/deposito` | `ingresos_deposito` | `operaciones.service.test.ts` | Implementada | Egreso |
| HU016 | N13 | SRV13 | CU14 | `GET /semovi/estadisticas` | — *(sin UI frontend)* | — *(curl/API key)* | `infracciones` | `semovi.service.test.ts` | Backend sí; **UI no** | curl + API key |
| HU017 | N14 | SRV08 | CU19 | `POST /finanzas/lineas-captura`, `POST /ciudadano/.../lineas-captura` | `finanzasService`, `ciudadanoService` | `/admin/finanzas`, `/ciudadano` | `lineas_captura` | `finanzas.service.test.ts` | Implementada | Línea generada |
| HU018 | N14, N15 | SRV08, SRV09 | CU20 | `GET /ciudadano/.../infracciones`, `POST .../pago-demo` | `ciudadanoService`, `finanzasService` | `/ciudadano`, `/pagos` | `lineas_captura` | `ciudadano.service.test.ts` | Implementada | Portal + pago demo |
| HU019 | N16 | SRV10 | CU21–CU22 | `POST /quejas`, `PATCH /quejas/:id/estatus` | `quejasService`, `ciudadanoService` | `/quejas`, `/admin/quejas`, `/ciudadano` | `quejas` | `quejas.service.test.ts` | Implementada | Queja + resolución admin |
| HU020 | N17 | SRV11 | CU23 | `GET /ciudadano/.../notificaciones` | `ciudadanoService` | `/ciudadano` (panel notificaciones) | `notificaciones_ciudadanas` | `notificaciones-ciudadanas.service.test.ts` | **Parcial** (web; sin email) | Badge + marcar vistas |
| HU021 | N18 | SRV12 | CU24 | `POST /medio-ambiente/solicitudes` | `medioAmbienteService` | `/medio-ambiente` (`MedioAmbienteDashboardPage`) | `solicitudes_apoyo` | `medio-ambiente.service.test.ts` | Implementada | Solicitud GPS |

## Leyenda

- **Implementada:** backend + frontend (cuando aplica).
- **Parcial HU020:** notificación web sí; correo no.
- **HU016:** endpoint backend implementado; **no hay pantalla** en el SPA (corrección auditoría frontend).

## Cobertura de pruebas

- Backend: **252 tests Vitest** (17 archivos).
- Frontend: **build exitoso** (`npm run build`); **sin suite E2E** ni tests unitarios frontend.
