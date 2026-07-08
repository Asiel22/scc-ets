# Historias de usuario finales (HU001–HU021)

Documento consolidado derivado de `docs/historias_de_usuario.md` y verificado contra el código en `scc-backend` y `scc-frontend`.

> **Auditoría frontend (julio 2026):** trazabilidad ruta → componente → servicio HTTP verificada en [18_auditoria_frontend.md](./18_auditoria_frontend.md).

---

## HU001 — Captura de infracción

| Campo | Detalle |
|-------|---------|
| **ID** | HU001 |
| **Título** | Registro y sincronización de infracciones |
| **Actor** | Oficial de tránsito |
| **Descripción** | Como oficial de tránsito, quiero capturar infracciones con placa, motivo, fotos y ubicación, enviándolas al servidor con conexión o guardándolas localmente para sincronizar después, para no perder registros en campo y recibir alertas de inmovilización, robo o adeudos. |
| **Criterios de aceptación** | Campos obligatorios validados; envío online vía sync; cola offline en IndexedDB; alertas por placa (≥3 infracciones previas, robo simulado, adeudos); geocoding a `direccion_formateada`. |
| **Estado** | Implementada |
| **Módulos backend** | `infracciones.service`, `evidencias.service`, `notificaciones-ciudadanas.service` |
| **Pantallas frontend** | `DashboardPage` (`/dashboard`) |
| **Endpoints principales** | `POST /api/infracciones/sync`, `POST /api/infracciones/:id/evidencias`, `GET /api/infracciones/` |
| **Observaciones** | Idempotencia por `offline_sync_id`. Evidencias en disk o GCS según `EVIDENCE_STORAGE_DRIVER`. |

---

## HU002 — Autenticación, login y cambio de contraseña

| Campo | Detalle |
|-------|---------|
| **ID** | HU002 |
| **Título** | Autenticación y control de sesión |
| **Actor** | Usuario interno (todos los roles) |
| **Descripción** | Como usuario autorizado, quiero iniciar sesión con placa y contraseña en un único dispositivo, con sesión de 8 horas y cambio obligatorio de contraseña preliminar, para acceder de forma segura al sistema. |
| **Criterios de aceptación** | Login emite JWT; rota `device_id` (sesión única); logout invalida sesión; cambio de contraseña con reglas de fortaleza; flag `requires_password_change`. |
| **Estado** | Implementada |
| **Módulos backend** | `auth.service`, `auth.middleware` |
| **Pantallas frontend** | `LoginPage` (`/`), `ChangePasswordPage` (`/cambiar-password`) |
| **Endpoints principales** | `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/cambiar-password`, `POST /api/auth/update-password` |
| **Observaciones** | Rate limit en login (10 req/15 min). |

---

## HU003 — Solicitud de grúa

| Campo | Detalle |
|-------|---------|
| **ID** | HU003 |
| **Título** | Solicitud y priorización de grúa |
| **Actor** | Oficial de tránsito |
| **Descripción** | Como oficial de tránsito, quiero solicitar grúa cuando la infracción lo amerite, con asignación priorizada y visibilidad del estado, para coordinar inmovilización. |
| **Criterios de aceptación** | Solicitud persiste en `solicitudes_grua`; prioridad ALTA/NORMAL + FIFO; transición a `esperando_grua`; simulación SLA 15 min; datos de grúa visibles. |
| **Estado** | Implementada |
| **Módulos backend** | `gruas.service`, `infracciones.service` |
| **Pantallas frontend** | `DashboardPage` |
| **Endpoints principales** | `POST /api/infracciones/:id/solicitar-grua`, `POST /api/gruas/solicitar` |
| **Observaciones** | Coexisten flujo de simulación inmediata y persistencia en cola priorizada. |

---

## HU004 — Recordatorio de grúa retrasada

| Campo | Detalle |
|-------|---------|
| **ID** | HU004 |
| **Título** | Recordatorio de seguimiento de grúa |
| **Actor** | Oficial de tránsito |
| **Descripción** | Como oficial en espera, quiero activar un recordatorio si la grúa tarda más de 15 minutos, para atender otras tareas sin perder el seguimiento del vehículo inmovilizado. |
| **Criterios de aceptación** | Opción disponible tras umbral configurable; temporizador 2 h (default); notificación web al vencer; campos `recordatorio_*` en BD. |
| **Estado** | Implementada |
| **Módulos backend** | `gruas.service` |
| **Pantallas frontend** | `DashboardPage` |
| **Endpoints principales** | `GET /api/gruas/:id/estado`, `POST /api/gruas/:id/recordatorio` |
| **Observaciones** | Variables `HU004_MINUTOS_ESPERA_RECORDATORIO` y `HU004_DURACION_RECORDATORIO_MINUTOS`. En demo Cloud Run pueden estar en 1 y 2 minutos. |

---

## HU005 — Apoyo a medio ambiente desde tránsito

| Campo | Detalle |
|-------|---------|
| **ID** | HU005 |
| **Título** | Recibir solicitudes de apoyo de medio ambiente |
| **Actor** | Oficial de tránsito |
| **Descripción** | Como oficial de tránsito, quiero recibir y aceptar solicitudes de apoyo de medio ambiente, para acudir a finalizar infracciones conjuntas. |
| **Criterios de aceptación** | Listado de solicitudes pendientes; acción "Aceptar apoyo" asigna oficial y cambia estatus a `en_camino`; notificación simulada al solicitante. |
| **Estado** | Implementada |
| **Módulos backend** | `medio-ambiente.service` |
| **Pantallas frontend** | `ApoyoTransitoPage` (`/apoyo`) |
| **Endpoints principales** | `GET /api/medio-ambiente/solicitudes`, `POST /api/medio-ambiente/solicitudes/:id/atender` |
| **Observaciones** | Ruta simulada hacia coordenadas del solicitante (sin mapa turn-by-turn real). |

---

## HU006 — Dashboard administrativo

| Campo | Detalle |
|-------|---------|
| **ID** | HU006 |
| **Título** | Búsqueda y visualización de infracciones |
| **Actor** | Administrador SCC |
| **Descripción** | Como administrador, quiero buscar infracciones con filtros combinados (AND) y vistas resumida/detallada, para localizar registros y revisar evidencias y estado en depósito. |
| **Criterios de aceptación** | Filtros placa, estatus, fechas; paginación; vista con ubicación, motivo, evidencias, depósito. |
| **Estado** | Implementada |
| **Módulos backend** | `admin.service`, `infracciones.service` |
| **Pantallas frontend** | `AdminDashboardPage` (`/admin`) |
| **Endpoints principales** | `GET /api/admin/`, `GET /api/infracciones/:id/evidencias` |
| **Observaciones** | Incluye indicador `en_deposito` y datos de corralón. |

---

## HU007 — Edición controlada

| Campo | Detalle |
|-------|---------|
| **ID** | HU007 |
| **Título** | Modificación de infracciones |
| **Actor** | Administrador SCC |
| **Descripción** | Como administrador, quiero corregir errores menores en placa o anular infracciones con autorización, para mantener integridad operativa sin borrar historial. |
| **Criterios de aceptación** | Corrección placa ≤3 caracteres (Levenshtein); anulación requiere `autorizacion_anulacion` y motivo; diff mínimo aplicado. |
| **Estado** | Implementada |
| **Módulos backend** | `admin.service` |
| **Pantallas frontend** | `AdminDashboardPage` |
| **Endpoints principales** | `PATCH /api/admin/:id` |
| **Observaciones** | Validación transaccional con auditoría. |

---

## HU008 — Auditoría de modificaciones

| Campo | Detalle |
|-------|---------|
| **ID** | HU008 |
| **Título** | Auditoría de cambios de una infracción |
| **Actor** | Administrador SCC |
| **Descripción** | Como administrador, quiero consultar el historial de modificaciones (qué, cuándo, quién), para garantizar trazabilidad. |
| **Criterios de aceptación** | Registro en `auditoria_infracciones` con `cambios_json`; consulta ordenada descendente; placa del administrador visible. |
| **Estado** | Implementada |
| **Módulos backend** | `admin.service` |
| **Pantallas frontend** | `AdminDashboardPage` |
| **Endpoints principales** | `GET /api/admin/:id/auditoria` |
| **Observaciones** | Incluido en ZIP de evidencias (`auditoria.json`). |

---

## HU009 — Carpeta ZIP de evidencias

| Campo | Detalle |
|-------|---------|
| **ID** | HU009 |
| **Título** | Generación de carpeta de evidencias |
| **Actor** | Administrador SCC |
| **Descripción** | Como administrador, quiero descargar un ZIP con datos de la infracción, auditoría, depósito y fotografías, para archivo estructurado. |
| **Criterios de aceptación** | ZIP generado desde vista detallada; incluye JSON, resumen TXT y carpeta `evidencias/`. |
| **Estado** | Implementada |
| **Módulos backend** | `evidencias-zip.service` |
| **Pantallas frontend** | `AdminDashboardPage` |
| **Endpoints principales** | `GET /api/admin/:id/evidencias/zip` |
| **Observaciones** | Generación en memoria con JSZip. |

---

## HU010 — Estadísticas administrativas

| Campo | Detalle |
|-------|---------|
| **ID** | HU010 |
| **Título** | Visualización de estadísticas de infracciones |
| **Actor** | Administrador SCC |
| **Descripción** | Como administrador, quiero KPIs y gráficas por zona, edad y tipo, para análisis estratégico. |
| **Criterios de aceptación** | Módulo de estadísticas; gráficas por zona, edad, tipo; tendencia diaria; filtros por fecha. |
| **Estado** | Implementada |
| **Módulos backend** | `admin.service`, `utils/estadisticas` |
| **Pantallas frontend** | `StatsDashboardPage` (`/admin/estadisticas`) |
| **Endpoints principales** | `GET /api/admin/estadisticas` |
| **Observaciones** | Zona derivada de `direccion_formateada` o coordenadas. |

---

## HU011 — Integración SEMOVI / cámaras

| Campo | Detalle |
|-------|---------|
| **ID** | HU011 |
| **Título** | Recepción de infracciones desde SEMOVI |
| **Actor** | SEMOVI (sistema) |
| **Descripción** | Como SEMOVI, quiero transmitir datos de infracciones automáticas al SCC para registro validado e idempotente. |
| **Criterios de aceptación** | Autenticación API key; validación payload; idempotencia por `offline_sync_id` determinístico; usuario sistema SEMOVI como oficial. |
| **Estado** | Implementada |
| **Módulos backend** | `semovi.service`, `api-key.middleware` |
| **Pantallas frontend** | `SemoviSimulatorPage` (`/admin/semovi`) |
| **Endpoints principales** | `POST /api/semovi/infracciones` |
| **Observaciones** | Simulador admin para demo; integración real simulada con API key. |

---

## HU012 — Operador de grúa / inicio de traslado

| Campo | Detalle |
|-------|---------|
| **ID** | HU012 |
| **Título** | Registro de arrastre y recepción de evidencias de grúas |
| **Actor** | Operador de grúa |
| **Descripción** | Como operador, quiero ver pendientes, completar checklist obligatorio e iniciar traslado con evidencias, para trazabilidad del arrastre. |
| **Criterios de aceptación** | Listado pendientes/activos; checklist cristales, carrocería, luces, objetos; estatus `en_traslado` / `en_camino`. |
| **Estado** | Implementada |
| **Módulos backend** | `operaciones.service`, `gruas.service` |
| **Pantallas frontend** | `GruaDashboardPage` (`/grua`) |
| **Endpoints principales** | `GET /api/operaciones/grua/pendientes`, `GET /api/operaciones/grua/activos`, `POST /api/operaciones/grua/:infraccion_id/iniciar-traslado` |
| **Observaciones** | Un traslado activo por operador (`OPERADOR_GRUA_OCUPADO`). |

---

## HU013 — Consulta capacidad corralones

| Campo | Detalle |
|-------|---------|
| **ID** | HU013 |
| **Título** | Reporte de capacidad de depósito |
| **Actor** | SSC (operador grúa / encargado depósito) |
| **Descripción** | Como operador, quiero conocer ocupación y capacidad disponible de corralones, preferentemente ordenados por cercanía, para evitar saturación. |
| **Criterios de aceptación** | Listado con `capacidad_maxima`, `ocupacion_actual`, `capacidad_disponible`; orden por distancia si hay coordenadas. |
| **Estado** | Implementada |
| **Módulos backend** | `operaciones.service`, `utils/distancia` |
| **Pantallas frontend** | `DepositoDashboardPage`, `GruaDashboardPage` |
| **Endpoints principales** | `GET /api/operaciones/corralones` |
| **Observaciones** | Corralones demo vía `npm run db:demo-corralones`. |

---

## HU014 — Ingreso a depósito

| Campo | Detalle |
|-------|---------|
| **ID** | HU014 |
| **Título** | Registro de ingreso a depósito |
| **Actor** | Encargado de corralón |
| **Descripción** | Como encargado, quiero registrar ingreso con folio único y checklist, validando capacidad y unicidad por placa activa. |
| **Criterios de aceptación** | Folio único; una placa no puede tener dos ingresos activos; incrementa ocupación; estatus `en_deposito`. |
| **Estado** | Implementada |
| **Módulos backend** | `operaciones.service` |
| **Pantallas frontend** | `DepositoDashboardPage` (`/deposito`) |
| **Endpoints principales** | `GET /api/operaciones/deposito/pendientes-ingreso`, `POST /api/operaciones/deposito/ingresos` |
| **Observaciones** | `estado_vehiculo_json` persiste checklist de ingreso. |

---

## HU015 — Egreso de depósito

| Campo | Detalle |
|-------|---------|
| **ID** | HU015 |
| **Título** | Gestión de egreso y actualización de estatus |
| **Actor** | Encargado de corralón |
| **Descripción** | Como encargado, quiero registrar salida del vehículo para liberar espacio y actualizar estatus en el SCC. |
| **Criterios de aceptación** | `fecha_salida` registrada; ocupación decrementada; infracción pasa a `pagada` (no existe enum `fuera_de_deposito`). |
| **Estado** | Implementada |
| **Módulos backend** | `operaciones.service` |
| **Pantallas frontend** | `DepositoDashboardPage` |
| **Endpoints principales** | `GET /api/operaciones/deposito/ingresos`, `POST /api/operaciones/deposito/:ingreso_id/egreso` |
| **Observaciones** | Egreso idempotente rechazado si ya registrado. |

---

## HU016 — Estadísticas SEMOVI

| Campo | Detalle |
|-------|---------|
| **ID** | HU016 |
| **Título** | Consulta de datos estadísticos para SEMOVI |
| **Actor** | SEMOVI (sistema) |
| **Descripción** | Como SEMOVI, quiero obtener datos agregados de infracciones para análisis externo, sin exponer datos administrativos sensibles. |
| **Criterios de aceptación** | Endpoint autenticado por API key; KPIs con desglose manual vs automático; filtros por fecha. |
| **Estado** | Implementada en backend; **sin UI frontend** |
| **Módulos backend** | `semovi.service`, `utils/estadisticas` |
| **Pantallas frontend** | **Sin pantalla** — HU016 no tiene UI en `scc-frontend`; solo API (`GET /api/semovi/estadisticas` con `x-api-key`) |
| **Servicios frontend** | — *(no implementado en SPA)* |
| **Endpoints principales** | `GET /api/semovi/estadisticas` |
| **Observaciones** | `/admin/semovi` (`SemoviSimulatorPage`) cubre **HU011** únicamente. Estadísticas SEMOVI vía curl/Postman o integración externa. |

---

## HU017 — Líneas de captura

| Campo | Detalle |
|-------|---------|
| **ID** | HU017 |
| **Título** | Comunicación de líneas de captura con Finanzas |
| **Actor** | SSC / Ciudadano |
| **Descripción** | Como SSC o ciudadano, quiero generar línea de captura para una infracción, simulando integración con Finanzas. |
| **Criterios de aceptación** | Línea única vigente por infracción (idempotente); formato `SCC-YYYYMMDD-XXXXXX`; monto y vigencia configurables. |
| **Estado** | Implementada |
| **Módulos backend** | `finanzas.service`, `ciudadano.service` |
| **Pantallas frontend** | `AdminFinanzasPage`, `CiudadanoPortalPage`, `PagosPublicPage` |
| **Endpoints principales** | `POST /api/finanzas/lineas-captura`, `GET /api/finanzas/lineas-captura/:linea`, `POST /api/ciudadano/vehiculos/:placa/lineas-captura` |
| **Observaciones** | Simulación; no hay conexión real con Secretaría de Finanzas. |

---

## HU018 — Pagos pendientes, historial y portal ciudadano

| Campo | Detalle |
|-------|---------|
| **ID** | HU018 |
| **Título** | Consulta de pagos pendientes e historial |
| **Actor** | Conductor / Administrador |
| **Descripción** | Como conductor, quiero consultar infracciones y estado de pago por placa; como admin, listar pagos e historial. |
| **Criterios de aceptación** | Listado por placa sin UUID expuesto (`folio_ciudadano`); pagos pendientes/pagados; pago demo desde portal. |
| **Estado** | Implementada |
| **Módulos backend** | `finanzas.service`, `ciudadano.service` |
| **Pantallas frontend** | `CiudadanoPortalPage` (`/ciudadano`), `PagosPublicPage` (`/pagos`), `AdminFinanzasPage` |
| **Endpoints principales** | `GET /api/ciudadano/vehiculos/:placa/infracciones`, `GET /api/finanzas/pagos`, `GET /api/finanzas/historial`, `POST /api/ciudadano/lineas-captura/:linea/pago-demo` |
| **Observaciones** | Pago demo explícitamente no bancario. |

---

## HU019 — Quejas ciudadanas

| Campo | Detalle |
|-------|---------|
| **ID** | HU019 |
| **Título** | Envío y seguimiento de quejas |
| **Actor** | Conductor / Administrador |
| **Descripción** | Como conductor, quiero presentar queja y consultar estatus; como admin, revisar y resolver con respuesta. |
| **Criterios de aceptación** | Registro público rate-limited; estatus recibida → en_revision → resuelta; respuesta admin obligatoria al resolver. |
| **Estado** | Implementada |
| **Módulos backend** | `quejas.service`, `ciudadano.service` |
| **Pantallas frontend** | `QuejasPublicPage` (`/quejas`), `AdminQuejasPage` (`/admin/quejas`), `CiudadanoPortalPage` |
| **Endpoints principales** | `POST /api/quejas`, `GET /api/quejas/:id`, `GET /api/quejas` (admin), `PATCH /api/quejas/:id/estatus` |
| **Observaciones** | Soporta quejas generales y por infracción (UUID o folio corto). |

---

## HU020 — Notificación web de nuevas infracciones

| Campo | Detalle |
|-------|---------|
| **ID** | HU020 |
| **Título** | Notificación de nuevas infracciones |
| **Actor** | Conductor |
| **Descripción** | Como conductor, quiero ser notificado cuando se registre una infracción asociada a mi placa, para conocer oportunamente la multa. |
| **Criterios de aceptación** | Aviso en plataforma web implementado; correo **no implementado**. |
| **Estado** | **Parcialmente implementada** (web sí; email no) |
| **Módulos backend** | `notificaciones-ciudadanas.service`, `infracciones.service`, `semovi.service` |
| **Pantallas frontend** | `CiudadanoPortalPage` |
| **Endpoints principales** | `GET /api/ciudadano/vehiculos/:placa/notificaciones`, `POST /api/ciudadano/vehiculos/:placa/notificaciones/marcar-vistas` |
| **Observaciones** | **No existe email ciudadano en el modelo de datos.** Tabla `notificaciones_ciudadanas` con tipo `nueva_infraccion`. |

---

## HU021 — Solicitud de apoyo desde medio ambiente

| Campo | Detalle |
|-------|---------|
| **ID** | HU021 |
| **Título** | Solicitud de apoyo desde Medio Ambiente |
| **Actor** | Oficial de medio ambiente |
| **Descripción** | Como oficial de medio ambiente, quiero enviar solicitud de apoyo con mi ubicación, para que tránsito acuda a finalizar la infracción. |
| **Criterios de aceptación** | Captura automática de ubicación; confirmación de envío; estatus pendiente hasta asignación. |
| **Estado** | Implementada |
| **Módulos backend** | `medio-ambiente.service` |
| **Pantallas frontend** | `MedioAmbienteDashboardPage` (`/medio-ambiente`) |
| **Endpoints principales** | `POST /api/medio-ambiente/solicitudes`, `GET /api/medio-ambiente/solicitudes`, `PATCH /api/medio-ambiente/solicitudes/:id/estatus` |
| **Observaciones** | Complementa HU005 en el lado tránsito. |

---

## Anexo — Servicios frontend por HU (verificado)

| HU | Servicio(s) frontend | Componente |
|----|---------------------|------------|
| HU001 | `infraccionesService`, `offlineQueueService`, `offlineSyncService` | `DashboardPage` |
| HU002 | `authService` | `LoginPage`, `ChangePasswordPage` |
| HU003–HU004 | `gruasService` | `DashboardPage` |
| HU005 | `medioAmbienteService` | `ApoyoTransitoPage` |
| HU006–HU009 | `adminService`, `infraccionesService` | `AdminDashboardPage` |
| HU010 | `adminService` | `StatsDashboardPage` |
| HU011 | `semoviService` | `SemoviSimulatorPage` |
| HU012–HU013 | `operacionesService` | `GruaDashboardPage` |
| HU013–HU015 | `operacionesService` | `DepositoDashboardPage` |
| HU016 | — | Sin UI (solo API) |
| HU017–HU018 | `finanzasService`, `ciudadanoService` | `AdminFinanzasPage`, `CiudadanoPortalPage`, `PagosPublicPage` |
| HU019 | `quejasService`, `ciudadanoService` | `QuejasPublicPage`, `AdminQuejasPage`, `CiudadanoPortalPage` |
| HU020 | `ciudadanoService` | `CiudadanoPortalPage` |
| HU021 | `medioAmbienteService` | `MedioAmbienteDashboardPage` |
