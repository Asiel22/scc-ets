# Diagrama entidad-relación — SCC

**Tipo:** Modelo de datos lógico  
**Fuente Mermaid:** [diagrama_entidad_relacion.mmd](./diagrama_entidad_relacion.mmd)  
**Basado en:** `scc-backend/src/db/schema.ts` (Drizzle ORM)

## Propósito

Documenta las **11 entidades principales** del esquema PostgreSQL, sus relaciones de cardinalidad y atributos clave. Complementa la descripción tabular en [09_modelo_datos.md](../09_modelo_datos.md).

## Diagrama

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

  usuarios {
    uuid id PK
    varchar placa_empleado UK
    text password_hash
    enum rol
    varchar device_id
    boolean requires_password_change
    boolean activo
    timestamp created_at
  }

  infracciones {
    uuid id PK
    varchar placa_vehiculo
    varchar motivo
    text latitud
    text longitud
    text direccion_formateada
    integer edad_conductor
    uuid oficial_id FK
    enum estatus
    varchar offline_sync_id UK
    timestamp created_at
    timestamp updated_at
  }

  evidencias {
    uuid id PK
    uuid infraccion_id FK
    text url_archivo
    timestamp created_at
  }

  auditoria_infracciones {
    uuid id PK
    uuid infraccion_id FK
    uuid administrador_id FK
    jsonb cambios_json
    timestamp created_at
  }

  solicitudes_grua {
    uuid id PK
    uuid infraccion_id FK
    uuid operador_id FK
    enum estatus
    integer prioridad
    boolean recordatorio_activo
    timestamp recordatorio_inicio_at
    timestamp recordatorio_fin_at
    timestamp created_at
    timestamp updated_at
  }

  corralones {
    uuid id PK
    varchar nombre
    text latitud
    text longitud
    integer capacidad_maxima
    integer ocupacion_actual
    timestamp created_at
  }

  ingresos_deposito {
    uuid id PK
    varchar folio_ingreso UK
    uuid infraccion_id FK
    uuid corralon_id FK
    uuid encargado_id FK
    jsonb estado_vehiculo_json
    timestamp fecha_salida
    timestamp created_at
  }

  quejas {
    uuid id PK
    enum tipo
    uuid infraccion_id FK
    varchar placa_vehiculo
    text motivo_queja
    text respuesta_admin
    enum estatus
    timestamp created_at
    timestamp updated_at
  }

  solicitudes_apoyo {
    uuid id PK
    uuid oficial_solicitante_id FK
    uuid oficial_asignado_id FK
    text latitud
    text longitud
    enum estatus
    timestamp created_at
  }

  lineas_captura {
    uuid id PK
    uuid infraccion_id FK
    varchar linea_captura UK
    integer monto
    enum estatus
    timestamp fecha_vencimiento
    timestamp pagada_at
    varchar referencia_pago
    timestamp created_at
    timestamp updated_at
  }

  notificaciones_ciudadanas {
    uuid id PK
    varchar placa_vehiculo
    uuid infraccion_id FK
    enum tipo
    text mensaje
    boolean vista
    timestamp created_at
    timestamp vista_at
  }
```

## Entidad central

`infracciones` concentra la mayoría de relaciones operativas: evidencias, grúa, depósito, quejas, líneas de captura y notificaciones ciudadanas.

## Limitaciones del modelo

- No existe tabla de **vehículos** ni **ciudadanos** con email (HU020 parcial).
- Coordenadas como `text`, no PostGIS.
- Pagos registrados en `lineas_captura`, sin historial bancario separado.

## Historias de usuario relacionadas

Todas HU001–HU021 según entidad (ver [09_modelo_datos.md](../09_modelo_datos.md)).
