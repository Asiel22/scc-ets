# Referencia de API REST

Base URL producción: `https://scc-backend-878420104051.us-central1.run.app/api`

Formato de respuesta estándar documentado en [08_arquitectura_tecnica.md](./08_arquitectura_tecnica.md). **No incluir secretos en peticiones de documentación.**

---

## Health / API docs

| Método | Ruta | Auth | Propósito | HU |
|--------|------|------|-----------|-----|
| GET | `/health` | Público | Healthcheck | — |
| GET | `/api-docs` | Público | Swagger UI interactivo | — |

---

## Auth (`/api/auth`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/login` | Público + authLimiter | Login placa/contraseña | `{ placa_empleado, password }` | `{ success, token, expiresIn, usuario }` | HU002 |
| POST | `/logout` | JWT | Invalidar sesión | — | `{ success, message }` | HU002 |
| POST | `/update-password` | JWT | Cambio contraseña | `{ new_password }` | `{ success, updated }` | HU002 |
| POST | `/cambiar-password` | JWT | Cambio obligatorio primer login | `{ nuevaContrasena }` | `{ success, updated }` | HU002 |

---

## Infracciones (`/api/infracciones`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| GET | `/` | JWT | Listado dashboard tránsito | — | `{ success, data: Infraccion[] }` | HU001, HU006 |
| POST | `/sync` | JWT | Sync lote offline | `[{ placa_vehiculo, motivo, latitud, longitud, offline_sync_id, edad_conductor? }]` | `{ recibidas, insertadas, alertas[] }` | HU001 |
| POST | `/:id/solicitar-grua` | JWT transito | Solicitar grúa | — | `{ infraccion, logistica, requiere_temporizador }` | HU003 |
| PATCH | `/:id/iniciar-traslado` | JWT operador_grua/admin | Legacy traslado | — | `{ success, data: Infraccion }` | HU012 |
| PATCH | `/:id/ingresar-deposito` | JWT encargado/admin | Legacy ingreso | — | `{ success, data: Infraccion }` | HU014 |
| POST | `/:id/evidencias` | JWT + multipart | Subir foto | `foto` (file) | `{ success, data: Evidencia }` | HU001 |
| GET | `/:id/evidencias` | JWT | Descargar evidencia | — | Binary image | HU006 |

---

## Grúas (`/api/gruas`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/solicitar` | JWT | Persistir solicitud priorizada | `{ infraccion_id, latitud, longitud, tipo_infraccion }` | `{ solicitud, prioridad_label, posicion_en_cola }` | HU003 |
| GET | `/:id/estado` | JWT | Estado + recordatorio | — | `{ solicitud, seguimiento, recordatorio }` | HU004 |
| POST | `/:id/recordatorio` | JWT | Activar temporizador | `{ duracion_minutos? }` | `{ recordatorio_activo, recordatorio_fin_at }` | HU004 |

---

## Operaciones (`/api/operaciones`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| GET | `/grua/pendientes` | JWT operador/admin | Pendientes traslado | — | `{ success, data[] }` | HU012 |
| GET | `/grua/activos` | JWT operador/admin | Traslados activos | — | `{ success, data[] }` | HU012 |
| POST | `/grua/:infraccion_id/iniciar-traslado` | JWT operador/admin | Traslado + checklist | `{ checklist: { cristales, carroceria, luces, objetos_visibles } }` | Traslado iniciado | HU012 |
| GET | `/corralones` | JWT depósito/grúa/admin | Capacidad corralones | `?latitud=&longitud=` | `{ success, data[] }` | HU013 |
| GET | `/deposito/pendientes-ingreso` | JWT depósito/admin | Vehículos en traslado | — | `{ success, data[] }` | HU014 |
| GET | `/deposito/ingresos` | JWT depósito/admin | Listar ingresos | `?activos=true` | `{ success, data[] }` | HU014, HU015 |
| POST | `/deposito/ingresos` | JWT depósito/admin | Registrar ingreso | `{ infraccion_id, corralon_id, estado_vehiculo }` | `{ folio_ingreso, ... }` | HU014 |
| POST | `/deposito/:ingreso_id/egreso` | JWT depósito/admin | Registrar egreso | `{ motivo_egreso? }` | Ingreso actualizado | HU015 |

---

## Admin (`/api/admin`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| GET | `/` | JWT admin_scc | Búsqueda paginada | `?placa_vehiculo=&estatus=&fecha_inicio=&fecha_fin=&page=&limit=` | `{ items, pagination, filters }` | HU006 |
| GET | `/estadisticas` | JWT admin_scc | KPIs agregados | `?fecha_inicio=&fecha_fin=` | `{ resumen, por_estatus, por_tipo, por_zona, por_edad, tendencia_diaria }` | HU010 |
| PATCH | `/:id` | JWT admin_scc | Editar/anular | `{ placa_vehiculo?, estatus?, motivo_anulacion?, autorizacion_anulacion?, edad_conductor? }` | `{ infraccion, auditoria }` | HU007, HU008 |
| GET | `/:id/auditoria` | JWT admin_scc | Historial auditoría | — | `{ items[] }` | HU008 |
| GET | `/:id/evidencias/zip` | JWT admin_scc | Descargar ZIP | — | application/zip | HU009 |

---

## Medio Ambiente (`/api/medio-ambiente`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/solicitudes` | JWT medio_ambiente | Crear solicitud apoyo | `{ latitud, longitud }` | Solicitud pendiente | HU021 |
| GET | `/solicitudes` | JWT MA/transito/admin | Listar solicitudes | `?estatus=&page=&limit=` | Paginado | HU005, HU021 |
| POST | `/solicitudes/:id/atender` | JWT transito | Aceptar apoyo | — | Asignación + notificación | HU005 |
| PATCH | `/solicitudes/:id/estatus` | JWT | Actualizar estatus | `{ estatus }` | Solicitud actualizada | HU005, HU021 |

---

## Quejas (`/api/quejas`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/` | Público + publicLimiter | Crear queja | `{ tipo, motivo_queja, referencia_infraccion?, placa_vehiculo? }` | `{ id, estatus }` | HU019 |
| GET | `/` | JWT admin_scc | Listar quejas admin | `?estatus=&page=&limit=` | Paginado | HU019 |
| GET | `/:id` | Público + publicLimiter | Consultar queja | — | Detalle + estatus | HU019 |
| PATCH | `/:id/estatus` | JWT admin_scc | Resolver queja | `{ estatus, respuesta_admin? }` | Queja actualizada | HU019 |

---

## Finanzas (`/api/finanzas`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/lineas-captura` | JWT admin_scc | Generar línea | `{ infraccion_id, monto, dias_vigencia? }` | Línea captura | HU017 |
| GET | `/lineas-captura/:linea` | Público + publicLimiter | Consultar línea | — | Línea + resumen infracción | HU017, HU018 |
| GET | `/pagos` | JWT admin_scc | Listar pagos | `?estatus=&placa_vehiculo=&page=` | Paginado | HU018 |
| GET | `/historial` | JWT admin_scc | Historial pagos | `?placa_vehiculo=&infraccion_id=` | Paginado | HU018 |
| POST | `/lineas-captura/:linea/simular-pago` | JWT admin_scc | Pago simulado admin | `{ referencia_pago? }` | Línea pagada | HU017 |

---

## Ciudadano (`/api/ciudadano`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| GET | `/vehiculos/:placa/infracciones` | Público + publicLimiter | Consulta por placa | `?estatus=&page=&limit=` | Infracciones + folio_ciudadano + notificaciones | HU018, HU020 |
| GET | `/vehiculos/:placa/notificaciones` | Público + publicLimiter | Notificaciones web | `?solo_no_vistas=&limit=` | Lista avisos | HU020 |
| POST | `/vehiculos/:placa/notificaciones/marcar-vistas` | Público + publicLimiter | Marcar vistas | `{ ids? }` | Contador actualizado | HU020 |
| POST | `/vehiculos/:placa/lineas-captura` | Público + publicLimiter | Línea desde portal | `{ folio_ciudadano, monto?, dias_vigencia? }` | Línea captura | HU017, HU018 |
| POST | `/vehiculos/:placa/quejas` | Público + publicLimiter | Queja por placa | `{ tipo, motivo_queja, folio_ciudadano? }` | Queja creada | HU019 |
| POST | `/lineas-captura/:linea/pago-demo` | Público + publicLimiter | **Pago demo** (no bancario) | `{ referencia_pago? }` | Pago confirmado | HU018 |

---

## SEMOVI (`/api/semovi`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| POST | `/infracciones` | API key `x-api-key` | Registrar infracción cámara | `{ placa_vehiculo, motivo, latitud, longitud, camara_id?, capturada_en?, evidencia_url? }` | Infracción creada/idempotente | HU011 |
| GET | `/estadisticas` | API key | KPIs SEMOVI | `?fecha_inicio=&fecha_fin=` | Estadísticas agregadas | HU016 |

---

## Evidencias (`/uploads`)

| Método | Ruta | Auth | Propósito | Request básico | Response básico | HU |
|--------|------|------|-----------|----------------|-----------------|-----|
| GET | `/uploads/:filename` | JWT | Descarga por nombre archivo | — | Binary (disk) | HU001 |

---

## Rate limits

| Limiter | Rutas | Límite |
|---------|-------|--------|
| globalLimiter | Todas (post /api-docs) | 100 / 15 min |
| authLimiter | `/api/auth/login` | 10 / 15 min |
| publicLimiter | Ciudadano, quejas, finanzas consulta | 30 / 15 min |

## Autenticación — resumen

| Tipo | Header | Uso |
|------|--------|-----|
| JWT | `Authorization: Bearer <token>` | Usuarios internos |
| API key | `x-api-key: <key>` | SEMOVI |
| Ninguna | — | Health, login, endpoints públicos rate-limited |

**Nota:** Los valores de JWT_SECRET y SEMOVI_API_KEY se configuran por entorno; no documentar valores reales.
