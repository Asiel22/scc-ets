# Flujo — Grúa y depósito

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_grua_deposito.mmd](./flujo_grua_deposito.mmd)  
**Basado en:** `GruaDashboardPage`, `DepositoDashboardPage`, `operaciones.routes`, `gruas.routes`

## Propósito

Documenta la cadena operativa **HU003, HU012–HU015**: solicitud de grúa por tránsito, traslado por operador, ingreso y egreso en corralón, y consulta administrativa.

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant AT as Agente tránsito /dashboard
  participant FE as Frontend
  participant API as Backend API
  participant DB as PostgreSQL
  participant OG as Operador grúa /grua
  participant ED as Encargado depósito /deposito
  participant AD as Admin SCC /admin

  AT->>FE: Solicitar grúa sobre infracción
  FE->>API: POST /api/infracciones/:id/solicitar-grua (JWT)
  API->>DB: INSERT solicitudes_grua · estatus infraccion esperando_grua
  API-->>FE: Solicitud creada

  OG->>FE: Ver pendientes
  FE->>API: GET /api/gruas/... · GET /api/operaciones/...
  API->>DB: SELECT solicitudes pendientes
  API-->>OG: Cola priorizada

  OG->>FE: Iniciar traslado
  FE->>API: POST /api/operaciones/grua/:infraccion_id/iniciar-traslado
  API->>DB: estatus grua en_camino · infraccion en_traslado
  API-->>OG: Traslado activo

  ED->>FE: Registrar ingreso en corralón
  FE->>API: POST /api/operaciones/deposito/ingresos
  API->>DB: INSERT ingresos_deposito · ocupacion corralon++
  API->>DB: infraccion en_deposito
  API-->>ED: Folio ingreso

  ED->>FE: Registrar egreso (fecha_salida)
  FE->>API: POST /api/operaciones/deposito/:ingreso_id/egreso
  API->>DB: UPDATE ingresos_deposito.fecha_salida
  API->>DB: ocupacion corralon-- · infraccion pagada (si aplica)
  API-->>ED: Egreso confirmado

  AD->>FE: Consultar historial y auditoría
  FE->>API: GET /api/admin/infracciones · GET /api/admin/auditoria
  API->>DB: SELECT infracciones · auditoria_infracciones
  API-->>AD: Trazabilidad completa
```

## Máquina de estados (infracción)

`registrada` → `esperando_grua` → `en_traslado` → `en_deposito` → `pagada` (o `anulada` por admin).

## Historias de usuario

HU003, HU004, HU012, HU013, HU014, HU015, HU007–HU009 (auditoría admin).
