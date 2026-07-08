# Flujo — Ciudadano: consulta, pago demo y quejas

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_ciudadano_pago_queja.mmd](./flujo_ciudadano_pago_queja.mmd)  
**Basado en:** `CiudadanoPortalPage`, `PagosPublicPage`, `QuejasPublicPage`, `ciudadano.routes`, `quejas.routes`

## Propósito

Documenta el recorrido del **ciudadano sin login** por placa: consulta de infracciones, generación de línea de captura, pago simulado y ciclo de quejas con respuesta administrativa.

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant CI as Ciudadano
  participant FE as Frontend /ciudadano · /pagos · /quejas
  participant API as Backend API
  participant DB as PostgreSQL
  participant AD as Admin /admin/quejas

  CI->>FE: Ingresa placa vehículo
  FE->>API: GET /api/ciudadano/vehiculos/:placa/infracciones
  API->>DB: SELECT infracciones + lineas_captura + notificaciones
  API-->>FE: Folios · estatus · total_no_vistas
  FE-->>CI: Lista infracciones

  CI->>FE: Generar línea de captura
  FE->>API: POST /api/ciudadano/vehiculos/:placa/infracciones/:folio/lineas-captura
  API->>DB: INSERT lineas_captura (idempotente si vigente)
  API-->>FE: linea_captura · monto · vencimiento
  FE-->>CI: Línea SCC-YYYYMMDD-XXXXXX

  CI->>FE: Simular pago demo
  FE->>API: POST /api/ciudadano/vehiculos/:placa/infracciones/:folio/pago-demo
  API->>DB: UPDATE lineas_captura pagada · infraccion pagada
  API-->>FE: referencia_pago simulada
  FE-->>CI: Confirmación pago (demo)

  CI->>FE: Crear queja (general o por infracción)
  FE->>API: POST /api/quejas (público, rate limit)
  API->>DB: INSERT quejas estatus recibida
  API-->>FE: quejaId
  FE-->>CI: Folio seguimiento queja

  AD->>FE: Revisar quejas pendientes
  FE->>API: GET /api/quejas (admin) · PATCH /api/quejas/:id
  API->>DB: UPDATE respuesta_admin · estatus resuelta
  API-->>AD: Queja actualizada

  CI->>FE: Consultar seguimiento queja
  FE->>API: GET /api/quejas/:id
  API->>DB: SELECT queja
  API-->>FE: estatus + respuesta_admin
  FE-->>CI: Seguimiento visible
```

## Limitaciones

- **Sin pasarela bancaria real** — pago demo interno.
- **Sin login ciudadano** — acceso por placa sin verificación de identidad.
- Folio público derivado del UUID (8 caracteres), no expone UUID completo.

## Historias de usuario

HU017, HU018, HU019, HU020 (notificaciones en consulta).
