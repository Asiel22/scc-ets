# Flujo — Notificaciones ciudadanas web (HU020)

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_notificaciones.mmd](./flujo_notificaciones.mmd)  
**Basado en:** `notificaciones-ciudadanas.service.ts`, `ciudadano.routes.ts`, `CiudadanoPortalPage`

## Propósito

Documenta el ciclo de **notificaciones web por placa**: creación al registrar infracción, consulta con badge de no vistas y marcado como leídas. **No incluye correo electrónico** (limitación HU020).

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant API as Backend (sync / SEMOVI)
  participant DB as PostgreSQL
  participant CI as Ciudadano
  participant FE as Frontend /ciudadano
  participant SVC as ciudadanoService

  Note over API,DB: Al crear infracción (HU001 / HU011)
  API->>DB: INSERT infracciones
  API->>DB: INSERT notificaciones_ciudadanas<br/>tipo nueva_infraccion · vista=false
  API->>DB: mensaje + placa_vehiculo + infraccion_id

  CI->>FE: Consulta placa en portal
  FE->>SVC: getInfraccionesPorPlaca(placa)
  SVC->>API: GET /api/ciudadano/vehiculos/:placa/infracciones
  API->>DB: SELECT infracciones + COUNT notificaciones vista=false
  API-->>SVC: total_no_vistas + lista
  SVC-->>FE: Datos agregados
  FE-->>CI: Badge "Nueva" / contador no vistas

  CI->>FE: Abrir panel notificaciones
  FE->>SVC: getNotificaciones(placa)
  SVC->>API: GET /api/ciudadano/vehiculos/:placa/notificaciones
  API->>DB: SELECT notificaciones_ciudadanas
  API-->>FE: Lista mensajes

  CI->>FE: Marcar como vistas
  FE->>SVC: marcarVistas(placa, ids opcional)
  SVC->>API: POST /api/ciudadano/vehiculos/:placa/notificaciones/marcar-vistas
  API->>DB: UPDATE vista=true · vista_at=now()
  API-->>FE: OK
  FE-->>CI: Badge actualizado · sin pendientes

  Note over CI,FE: HU020 parcial — solo web, sin correo electrónico
```

## Endpoints

| Acción | Método | Ruta |
|--------|--------|------|
| Consulta con contador | GET | `/api/ciudadano/vehiculos/:placa/infracciones` |
| Listar notificaciones | GET | `/api/ciudadano/vehiculos/:placa/notificaciones` |
| Marcar vistas | POST | `/api/ciudadano/vehiculos/:placa/notificaciones/marcar-vistas` |

## Limitaciones

- Modelo **pull** (sin WebSockets ni email).
- Unique constraint `(infraccion_id, tipo)` evita duplicados por infracción.
- Cualquier persona con la placa puede ver notificaciones (sin autenticación ciudadana).

## Historias de usuario

HU020 (parcial — web sí, email no).
