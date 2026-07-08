# Flujo — Medio ambiente y apoyo de tránsito

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_medio_ambiente.mmd](./flujo_medio_ambiente.mmd)  
**Basado en:** `MedioAmbienteDashboardPage`, `ApoyoTransitoPage`, `medio-ambiente.routes.ts`

## Propósito

Documenta la coordinación **HU005 / HU021** entre el oficial de medio ambiente (solicitante) y tránsito (asignado), con estados `pendiente` → `en_camino` → `completada`.

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant MA as Oficial medio ambiente
  participant FEMA as Frontend /medio-ambiente
  participant AT as Agente tránsito
  participant FEAT as Frontend /apoyo
  participant API as Backend API
  participant DB as PostgreSQL

  MA->>FEMA: Solicitar apoyo (GPS + ubicación)
  FEMA->>API: POST /api/medio-ambiente/solicitudes (JWT)
  API->>DB: INSERT solicitudes_apoyo estatus pendiente
  API-->>FEMA: solicitudId
  FEMA-->>MA: Confirmación solicitud enviada

  AT->>FEAT: Ver solicitudes pendientes
  FEAT->>API: GET /api/medio-ambiente/solicitudes (JWT transito)
  API->>DB: SELECT pendientes
  API-->>FEAT: Lista solicitudes

  AT->>FEAT: Atender solicitud
  FEAT->>API: POST /api/medio-ambiente/solicitudes/:id/atender
  API->>DB: UPDATE estatus en_camino · oficial_asignado_id
  API-->>FEAT: Solicitud asignada + notificación simulada

  MA->>FEMA: Consultar estado (aviso web)
  FEMA->>API: GET /api/medio-ambiente/solicitudes
  API->>DB: SELECT por solicitante
  API-->>FEMA: estatus en_camino
  FEMA-->>MA: Apoyo en camino visible

  AT->>FEAT: Completar apoyo
  FEAT->>API: PATCH /api/medio-ambiente/solicitudes/:id/estatus (completada)
  API->>DB: UPDATE estatus completada
  API-->>FEAT: Cierre operativo

  MA->>FEMA: Verificar completada
  FEMA->>API: GET solicitudes
  API-->>FEMA: estatus completada
  FEMA-->>MA: Apoyo finalizado
```

## Notas

- No hay push en tiempo real; medio ambiente **consulta** el estado (pull).
- Rutas protegidas por JWT y rol (`medio_ambiente`, `transito`, `admin_scc`).

## Historias de usuario

HU005 (apoyo tránsito), HU021 (solicitud medio ambiente).
