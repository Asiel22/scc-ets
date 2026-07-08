# Casos de uso principales

> **Diagrama consolidado CU01–CU25:** [diagramas/diagrama_casos_de_uso.md](./diagramas/diagrama_casos_de_uso.md) · fuente Mermaid: [diagrama_casos_de_uso.mmd](./diagramas/diagrama_casos_de_uso.mmd).

## CU01 — Iniciar sesión

| Campo | Detalle |
|-------|---------|
| **ID** | CU01 |
| **Nombre** | Iniciar sesión |
| **Actor primario** | Usuario interno |
| **Actores secundarios** | — |
| **Precondiciones** | Usuario activo en BD; credenciales válidas |
| **Flujo principal** | 1. Usuario ingresa placa y contraseña. 2. Sistema valida credenciales. 3. Genera `device_id` y JWT (8 h). 4. Redirige según rol o a cambio de contraseña si `requires_password_change`. |
| **Flujos alternos** | A1: Credenciales incorrectas → error 401. A2: Sesión previa en otro dispositivo → invalidada al rotar `device_id`. |
| **Excepciones** | Rate limit excedido; JWT_SECRET no configurado |
| **Postcondiciones** | Sesión activa con token almacenado en cliente |
| **Reglas de negocio** | Una sesión activa por usuario; login limitado 10/15 min por IP |
| **HU relacionadas** | HU002 |

---

## CU02 — Cambiar contraseña

| Campo | Detalle |
|-------|---------|
| **ID** | CU02 |
| **Nombre** | Cambiar contraseña |
| **Actor primario** | Usuario autenticado |
| **Actores secundarios** | — |
| **Precondiciones** | JWT válido; sesión `device_id` coincidente |
| **Flujo principal** | 1. Usuario envía nueva contraseña. 2. Sistema valida fortaleza (≥8, mayúscula, especial). 3. Re-hashea con bcrypt. 4. Actualiza `requires_password_change=false`. |
| **Flujos alternos** | A1: Flujo obligatorio post-primer-login vía `/cambiar-password`. |
| **Excepciones** | Contraseña débil → VALIDATION_ERROR |
| **Postcondiciones** | Contraseña actualizada |
| **Reglas de negocio** | bcrypt 10 rondas |
| **HU relacionadas** | HU002 |

---

## CU03 — Capturar infracción

| Campo | Detalle |
|-------|---------|
| **ID** | CU03 |
| **Nombre** | Capturar infracción |
| **Actor primario** | Oficial de tránsito |
| **Actores secundarios** | Servicio geocoding (Nominatim) |
| **Precondiciones** | Sesión tránsito activa |
| **Flujo principal** | 1. Oficial captura placa, motivo, edad opcional, GPS. 2. Toma foto. 3. Si hay red, sincroniza lote. 4. Sistema inserta infracción, resuelve dirección, evalúa alertas, crea notificación ciudadana. 5. Sube evidencia asociada. |
| **Flujos alternos** | A1: Sin red → CU05. |
| **Excepciones** | Campos incompletos; sync duplicado ignorado |
| **Postcondiciones** | Infracción en estatus `registrada` |
| **Reglas de negocio** | `offline_sync_id` único; alerta inmovilizar si ≥3 previas |
| **HU relacionadas** | HU001, HU020 |

---

## CU04 — Adjuntar evidencia

| Campo | Detalle |
|-------|---------|
| **ID** | CU04 |
| **Nombre** | Adjuntar evidencia fotográfica |
| **Actor primario** | Oficial de tránsito / Operador grúa |
| **Actores secundarios** | Almacenamiento disk/GCS |
| **Precondiciones** | Infracción existente; archivo JPEG/PNG/WEBP ≤5 MB |
| **Flujo principal** | 1. Cliente envía multipart `foto`. 2. Backend almacena archivo. 3. Registra URL en `evidencias`. |
| **Flujos alternos** | A1: Producción usa GCS (`gcs://bucket/prefix/...`). |
| **Excepciones** | Tipo o tamaño inválido |
| **Postcondiciones** | Evidencia vinculada a infracción |
| **Reglas de negocio** | Anti path-traversal en descarga |
| **HU relacionadas** | HU001, HU012 |

---

## CU05 — Registrar infracción offline y sincronizar

| Campo | Detalle |
|-------|---------|
| **ID** | CU05 |
| **Nombre** | Cola offline y sincronización |
| **Actor primario** | Oficial de tránsito |
| **Actores secundarios** | IndexedDB (navegador) |
| **Precondiciones** | Navegador con IndexedDB disponible |
| **Flujo principal** | 1. Sin red, infracción se guarda en `scc_offline_db`. 2. Al detectar conexión, servicio de sync envía lote a `POST /sync`. 3. Sube fotos pendientes. 4. Marca registros sincronizados. |
| **Flujos alternos** | A1: Token expirado → re-login y reintento. |
| **Excepciones** | IndexedDB no disponible (Safari iOS limitado); datos borrados por usuario |
| **Postcondiciones** | Cola vacía o registros en error |
| **Reglas de negocio** | Idempotencia server-side |
| **HU relacionadas** | HU001 |

---

## CU06 — Solicitar grúa

| Campo | Detalle |
|-------|---------|
| **ID** | CU06 |
| **Nombre** | Solicitar grúa |
| **Actor primario** | Oficial de tránsito |
| **Actores secundarios** | Operador grúa (indirecto) |
| **Precondiciones** | Infracción `registrada`; pertenece al oficial |
| **Flujo principal** | 1. Oficial solicita grúa. 2. Sistema evalúa prioridad y SLA. 3. Persiste solicitud y cambia estatus si asignada. 4. Muestra datos logísticos. |
| **Flujos alternos** | A1: Retraso >15 min → ofrece recordatorio (CU07). |
| **Excepciones** | Estatus inválido; solicitud duplicada |
| **Postcondiciones** | Solicitud en `solicitudes_grua` |
| **Reglas de negocio** | Prioridad ALTA/NORMAL + FIFO |
| **HU relacionadas** | HU003 |

---

## CU07 — Consultar estado de grúa / recordatorio

| Campo | Detalle |
|-------|---------|
| **ID** | CU07 |
| **Nombre** | Seguimiento y recordatorio de grúa |
| **Actor primario** | Oficial de tránsito |
| **Precondiciones** | Solicitud de grúa existente |
| **Flujo principal** | 1. Consulta estado. 2. Si > umbral y pendiente, marca retrasada. 3. Si disponible, activa recordatorio 2 h. 4. Al vencer, notifica web. |
| **Flujos alternos** | — |
| **Excepciones** | Recordatorio no disponible aún |
| **Postcondiciones** | `recordatorio_activo=true` con ventana temporal |
| **Reglas de negocio** | Umbrales configurables por env |
| **HU relacionadas** | HU003, HU004 |

---

## CU08 — Supervisar infracciones

| Campo | Detalle |
|-------|---------|
| **ID** | CU08 |
| **Nombre** | Supervisión administrativa |
| **Actor primario** | Administrador SCC |
| **Precondiciones** | Rol `admin_scc` |
| **Flujo principal** | 1. Aplica filtros AND. 2. Visualiza listado paginado. 3. Abre detalle con evidencia y depósito. |
| **Flujos alternos** | — |
| **Excepciones** | Parámetros de filtro inválidos |
| **Postcondiciones** | — |
| **Reglas de negocio** | Paginación max 100 |
| **HU relacionadas** | HU006 |

---

## CU09 — Editar / anular infracción

| Campo | Detalle |
|-------|---------|
| **ID** | CU09 |
| **Nombre** | Edición controlada |
| **Actor primario** | Administrador SCC |
| **Precondiciones** | Infracción existente |
| **Flujo principal** | 1. Admin envía cambios. 2. Sistema valida diff (placa ≤3 chars). 3. Si anula, exige autorización y motivo. 4. Persiste cambio + auditoría en transacción. |
| **Flujos alternos** | — |
| **Excepciones** | Sin cambios; corrección excesiva |
| **Postcondiciones** | Registro de auditoría creado |
| **Reglas de negocio** | Levenshtein ≤3 en placa |
| **HU relacionadas** | HU007, HU008 |

---

## CU10 — Consultar auditoría

| Campo | Detalle |
|-------|---------|
| **ID** | CU10 |
| **Nombre** | Consulta de auditoría |
| **Actor primario** | Administrador SCC |
| **Flujo principal** | 1. Solicita historial por ID infracción. 2. Sistema devuelve entradas con `cambios_json` y administrador. |
| **HU relacionadas** | HU008 |

---

## CU11 — Descargar ZIP de evidencias

| Campo | Detalle |
|-------|---------|
| **ID** | CU11 |
| **Nombre** | Exportar carpeta ZIP |
| **Actor primario** | Administrador SCC |
| **Flujo principal** | 1. Solicita ZIP. 2. Sistema compone JSON, TXT, fotos desde disk/GCS. 3. Devuelve archivo descargable. |
| **HU relacionadas** | HU009 |

---

## CU12 — Consultar estadísticas admin

| Campo | Detalle |
|-------|---------|
| **ID** | CU12 |
| **Nombre** | Dashboard estadístico |
| **Actor primario** | Administrador SCC |
| **Flujo principal** | 1. Selecciona rango fechas. 2. Sistema calcula KPIs y series. 3. Frontend renderiza gráficas. |
| **HU relacionadas** | HU010 |

---

## CU13 — Registrar infracción SEMOVI

| Campo | Detalle |
|-------|---------|
| **ID** | CU13 |
| **Nombre** | Infracción automática SEMOVI |
| **Actor primario** | SEMOVI |
| **Precondiciones** | Header `x-api-key` válido |
| **Flujo principal** | 1. SEMOVI envía payload. 2. Sistema valida e idempotiza. 3. Registra infracción y notificación ciudadana. |
| **HU relacionadas** | HU011, HU020 |

---

## CU14 — Consultar estadísticas SEMOVI

| Campo | Detalle |
|-------|---------|
| **ID** | CU14 |
| **Nombre** | Estadísticas para SEMOVI |
| **Actor primario** | SEMOVI |
| **Flujo principal** | 1. GET con API key y filtros fecha. 2. Respuesta agregada manual/automático. |
| **HU relacionadas** | HU016 |

---

## CU15 — Operador inicia traslado

| Campo | Detalle |
|-------|---------|
| **ID** | CU15 |
| **Nombre** | Inicio de traslado con checklist |
| **Actor primario** | Operador de grúa |
| **Flujo principal** | 1. Lista pendientes. 2. Completa checklist. 3. Inicia traslado → `en_traslado`/`en_camino`. 4. Opcionalmente adjunta evidencias. |
| **Excepciones** | Operador ya con traslado activo |
| **HU relacionadas** | HU012 |

---

## CU16 — Consultar corralones

| Campo | Detalle |
|-------|---------|
| **ID** | CU16 |
| **Nombre** | Capacidad de corralones |
| **Actor primario** | Encargado depósito / Operador grúa |
| **Flujo principal** | 1. Consulta listado. 2. Opcionalmente con GPS ordena por distancia. |
| **HU relacionadas** | HU013 |

---

## CU17 — Ingresar vehículo a depósito

| Campo | Detalle |
|-------|---------|
| **ID** | CU17 |
| **Nombre** | Ingreso a depósito |
| **Actor primario** | Encargado de corralón |
| **Flujo principal** | 1. Selecciona infracción en traslado. 2. Elige corralón con capacidad. 3. Registra checklist ingreso. 4. Genera folio único. |
| **Excepciones** | Corralón lleno; placa duplicada activa |
| **HU relacionadas** | HU014 |

---

## CU18 — Registrar egreso

| Campo | Detalle |
|-------|---------|
| **ID** | CU18 |
| **Nombre** | Egreso de depósito |
| **Actor primario** | Encargado de corralón |
| **Flujo principal** | 1. Selecciona ingreso activo. 2. Confirma egreso. 3. Actualiza ocupación e infracción a `pagada`. |
| **HU relacionadas** | HU015 |

---

## CU19 — Generar línea de captura

| Campo | Detalle |
|-------|---------|
| **ID** | CU19 |
| **Nombre** | Línea de captura |
| **Actor primario** | Admin / Ciudadano |
| **Flujo principal** | 1. Identifica infracción (UUID admin o folio+placa ciudadano). 2. Genera línea si no hay vigente. 3. Devuelve monto y vencimiento. |
| **HU relacionadas** | HU017 |

---

## CU20 — Consultar / pagar adeudo ciudadano

| Campo | Detalle |
|-------|---------|
| **ID** | CU20 |
| **Nombre** | Portal ciudadano |
| **Actor primario** | Ciudadano |
| **Flujo principal** | 1. Ingresa placa. 2. Consulta infracciones y notificaciones. 3. Genera línea. 4. Ejecuta pago demo. |
| **HU relacionadas** | HU018, HU017, HU020 |

---

## CU21 — Registrar queja ciudadana

| Campo | Detalle |
|-------|---------|
| **ID** | CU21 |
| **Nombre** | Queja pública |
| **Actor primario** | Ciudadano |
| **Flujo principal** | 1. Redacta queja (general o por infracción). 2. Sistema registra y devuelve ID seguimiento. |
| **HU relacionadas** | HU019 |

---

## CU22 — Resolver queja administrativa

| Campo | Detalle |
|-------|---------|
| **ID** | CU22 |
| **Nombre** | Gestión de quejas |
| **Actor primario** | Administrador SCC |
| **Flujo principal** | 1. Lista quejas. 2. Cambia estatus. 3. Al resolver, ingresa `respuesta_admin`. |
| **HU relacionadas** | HU019 |

---

## CU23 — Notificar nueva infracción

| Campo | Detalle |
|-------|---------|
| **ID** | CU23 |
| **Nombre** | Notificación web |
| **Actor primario** | Sistema |
| **Actores secundarios** | Ciudadano |
| **Flujo principal** | 1. Al crear infracción, inserta en `notificaciones_ciudadanas`. 2. Ciudadano consulta por placa. 3. Marca como vistas. |
| **Flujos alternos** | Email **no implementado** |
| **HU relacionadas** | HU020 |

---

## CU24 — Solicitar apoyo de medio ambiente

| Campo | Detalle |
|-------|---------|
| **ID** | CU24 |
| **Nombre** | Solicitud apoyo MA |
| **Actor primario** | Oficial medio ambiente |
| **Flujo principal** | 1. Captura GPS. 2. Envía solicitud pendiente. 3. Recibe confirmación. |
| **HU relacionadas** | HU021 |

---

## CU25 — Atender apoyo de medio ambiente

| Campo | Detalle |
|-------|---------|
| **ID** | CU25 |
| **Nombre** | Atención apoyo tránsito |
| **Actor primario** | Oficial de tránsito |
| **Flujo principal** | 1. Ve solicitudes pendientes. 2. Acepta → en_camino. 3. Completa → completada. |
| **HU relacionadas** | HU005, HU021 |
