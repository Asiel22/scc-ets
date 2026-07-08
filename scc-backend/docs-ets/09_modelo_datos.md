# Modelo de datos

Documentación derivada de `src/db/schema.ts` (Drizzle ORM + PostgreSQL).

> **Diagrama ER exportable:** [diagramas/diagrama_entidad_relacion.md](./diagramas/diagrama_entidad_relacion.md) · fuente Mermaid: [diagrama_entidad_relacion.mmd](./diagramas/diagrama_entidad_relacion.mmd).

## Diagrama entidad-relación

Diagrama simplificado (relaciones). Para atributos completos ver archivo dedicado en [diagramas/](./diagramas/).

```mermaid
erDiagram
  usuarios ||--o{ infracciones : "oficial_id"
  usuarios ||--o{ auditoria_infracciones : "administrador_id"
  usuarios ||--o{ solicitudes_grua : "operador_id"
  usuarios ||--o{ ingresos_deposito : "encargado_id"
  usuarios ||--o{ solicitudes_apoyo : "solicitante"
  usuarios ||--o{ solicitudes_apoyo : "asignado"
  infracciones ||--o{ evidencias : "infraccion_id"
  infracciones ||--o{ auditoria_infracciones : "infraccion_id"
  infracciones ||--o| solicitudes_grua : "infraccion_id"
  infracciones ||--o| ingresos_deposito : "infraccion_id"
  infracciones ||--o{ quejas : "infraccion_id"
  infracciones ||--o{ lineas_captura : "infraccion_id"
  infracciones ||--o{ notificaciones_ciudadanas : "infraccion_id"
  corralones ||--o{ ingresos_deposito : "corralon_id"
```

*Diagrama con atributos por entidad:* [diagrama_entidad_relacion.md](./diagramas/diagrama_entidad_relacion.md).

---

## usuarios

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Credenciales y roles de personal operativo y sistema |
| **Campos principales** | `id` (UUID PK), `placa_empleado` (unique), `password_hash`, `rol`, `device_id`, `requires_password_change`, `activo`, `created_at` |
| **Relaciones** | 1:N infracciones (como oficial); 1:N auditorías; 1:N solicitudes grúa; 1:N ingresos; 1:N apoyos |
| **Reglas** | Sesión única vía `device_id`; contraseña bcrypt; placa única |
| **HUs** | HU002; usuario sistema SEMOVI para HU011 |

---

## infracciones

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Registro central de cada infracción de tránsito |
| **Campos principales** | `id`, `placa_vehiculo`, `motivo`, `latitud`, `longitud`, `direccion_formateada`, `edad_conductor`, `oficial_id` (FK), `estatus`, `offline_sync_id` (unique), timestamps |
| **Relaciones** | N:1 oficial; 1:N evidencias, auditorías, quejas, líneas, notificaciones; 1:1 solicitud grúa/ingreso depósito |
| **Reglas** | `offline_sync_id` obligatorio e idempotente; estatus en máquina de estados |
| **HUs** | HU001, HU003–HU018, HU011, HU020 |

**Enum `infraccion_status`:** `registrada`, `esperando_grua`, `en_traslado`, `en_deposito`, `pagada`, `anulada`

---

## evidencias

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Referencia a archivos fotográficos de infracción |
| **Campos principales** | `id`, `infraccion_id` (FK cascade), `url_archivo`, `created_at` |
| **Relaciones** | N:1 infracción |
| **Reglas** | URL relativa `/uploads/...` o `gcs://...`; cascade delete con infracción |
| **HUs** | HU001, HU009, HU012 |

---

## auditoria_infracciones

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Trazabilidad de cambios administrativos |
| **Campos principales** | `id`, `infraccion_id`, `administrador_id`, `cambios_json` (JSONB), `created_at` |
| **Relaciones** | N:1 infracción, N:1 administrador |
| **Reglas** | Insert en misma transacción que PATCH admin |
| **HUs** | HU007, HU008, HU009 |

---

## solicitudes_grua

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Cola y seguimiento de solicitudes de grúa |
| **Campos principales** | `id`, `infraccion_id`, `operador_id`, `estatus`, `prioridad`, `recordatorio_activo`, `recordatorio_inicio_at`, `recordatorio_fin_at`, timestamps |
| **Relaciones** | N:1 infracción, N:1 operador |
| **Reglas** | Prioridad menor = más urgente; recordatorio HU004 |
| **HUs** | HU003, HU004, HU012 |

**Enum `grua_status`:** `pendiente`, `asignada`, `en_camino`, `completada`, `retrasada`

---

## corralones

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Depósitos vehiculares con capacidad |
| **Campos principales** | `id`, `nombre`, `latitud`, `longitud`, `capacidad_maxima`, `ocupacion_actual`, `created_at` |
| **Relaciones** | 1:N ingresos_deposito |
| **Reglas** | Ingreso valida `ocupacion_actual < capacidad_maxima` |
| **HUs** | HU013, HU014 |

---

## ingresos_deposito

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Registro de entrada/salida de vehículos en corralón |
| **Campos principales** | `id`, `folio_ingreso` (unique), `infraccion_id`, `corralon_id`, `encargado_id`, `estado_vehiculo_json`, `fecha_salida`, `created_at` |
| **Relaciones** | N:1 infracción, corralón, encargado |
| **Reglas** | Folio único; una placa activa por ingreso; egreso setea `fecha_salida` |
| **HUs** | HU014, HU015 |

---

## quejas

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Quejas ciudadanas generales o vinculadas a infracción |
| **Campos principales** | `id`, `tipo`, `infraccion_id` (nullable), `placa_vehiculo`, `motivo_queja`, `respuesta_admin`, `estatus`, timestamps |
| **Relaciones** | N:1 infracción (opcional) |
| **Reglas** | Motivo mín. 20 caracteres; respuesta admin obligatoria al resolver |
| **HUs** | HU019 |

**Enums:** `queja_tipo` (`infraccion`, `general`); `queja_status` (`recibida`, `en_revision`, `resuelta`)

---

## solicitudes_apoyo

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Coordinación medio ambiente ↔ tránsito |
| **Campos principales** | `id`, `oficial_solicitante_id`, `oficial_asignado_id`, `latitud`, `longitud`, `estatus`, `created_at` |
| **Relaciones** | N:1 solicitante y asignado (usuarios) |
| **Reglas** | Transiciones: pendiente → en_camino → completada |
| **HUs** | HU005, HU021 |

**Enum `apoyo_status`:** `pendiente`, `en_camino`, `completada`

---

## lineas_captura

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Líneas de pago simuladas para infracciones |
| **Campos principales** | `id`, `infraccion_id`, `linea_captura` (unique), `monto`, `estatus`, `fecha_vencimiento`, `pagada_at`, `referencia_pago`, timestamps |
| **Relaciones** | N:1 infracción |
| **Reglas** | Una línea pendiente vigente por infracción; pago actualiza infracción |
| **HUs** | HU017, HU018 |

**Enum `linea_captura_status`:** `pendiente`, `pagada`, `vencida`, `cancelada`

---

## notificaciones_ciudadanas

| Aspecto | Detalle |
|---------|---------|
| **Propósito** | Avisos web de nuevas infracciones por placa (HU020) |
| **Campos principales** | `id`, `placa_vehiculo`, `infraccion_id`, `tipo`, `mensaje`, `vista`, `created_at`, `vista_at` |
| **Relaciones** | N:1 infracción |
| **Reglas** | Unique (`infraccion_id`, `tipo`); índice por placa y vista |
| **HUs** | HU020 |

**Enum `notificacion_ciudadana_tipo`:** `nueva_infraccion`

---

## Notas sobre enums

| Enum PostgreSQL | Valores |
|-----------------|---------|
| `role` | transito, medio_ambiente, admin_scc, operador_grua, encargado_deposito |
| `infraccion_status` | registrada, esperando_grua, en_traslado, en_deposito, pagada, anulada |
| `grua_status` | pendiente, asignada, en_camino, completada, retrasada |
| `queja_status` | recibida, en_revision, resuelta |
| `queja_tipo` | infraccion, general |
| `apoyo_status` | pendiente, en_camino, completada |
| `linea_captura_status` | pendiente, pagada, vencida, cancelada |
| `notificacion_ciudadana_tipo` | nueva_infraccion |

## Supuestos

- No existe tabla de vehículos/ciudadanos con email (limitación HU020).
- No existe tabla de historial de pagos separada; se usa `lineas_captura`.
- Coordenadas almacenadas como `text`, no PostGIS.
