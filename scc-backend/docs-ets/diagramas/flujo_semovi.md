# Flujo — Integración SEMOVI (simulada)

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_semovi.mmd](./flujo_semovi.mmd)  
**Basado en:** `semovi.routes.ts`, `SemoviSimulatorPage`, `semoviService.ts`

## Propósito

Documenta la recepción de infracciones automáticas vía **API key** (HU011) y la consulta de **estadísticas agregadas** (HU016), sin pantalla dedicada en el frontend para lo segundo.

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant CAM as SEMOVI / cámara automática
  participant SIM as Simulador admin /admin/semovi
  participant API as Backend /api/semovi
  participant DB as PostgreSQL
  participant GCS as Cloud Storage
  participant EXT as Cliente externo HU016

  alt Infracción automática (HU011)
    CAM->>API: POST /api/semovi/infracciones
    Note over CAM,API: Header x-api-key (Secret Manager en prod)
    API->>API: Validar API key · usuario sistema SEMOVI
    API->>DB: INSERT infraccion (origen automático)
    API->>DB: INSERT notificacion ciudadana
    opt Evidencia por URL
      API->>GCS: Referenciar o almacenar evidencia
      API->>DB: INSERT evidencias (url_archivo)
    end
    API-->>CAM: 201 infraccionId + folio
  else Simulación desde admin (HU011)
    SIM->>API: POST /api/semovi/infracciones (vía semoviService)
    API->>DB: Mismo flujo que cámara
    API-->>SIM: Confirmación en UI
  end

  alt Estadísticas agregadas (HU016)
    EXT->>API: GET /api/semovi/estadisticas?desde=&hasta=
    Note over EXT,API: x-api-key · sin UI frontend
    API->>DB: Agregaciones KPIs manual vs automático
    API-->>EXT: JSON estadístico (sin datos admin sensibles)
  end
```

## Endpoints

| HU | Método | Ruta | Auth |
|----|--------|------|------|
| HU011 | POST | `/api/semovi/infracciones` | `x-api-key` |
| HU016 | GET | `/api/semovi/estadisticas` | `x-api-key` |

## Limitaciones

- Integración **simulada**; no hay conexión a infraestructura real de cámaras CDMX.
- El simulador admin (`/admin/semovi`) **no** consulta estadísticas HU016.
- API key en producción desde Secret Manager (`scc-semovi-key`); no documentar valores.

## Historias de usuario

HU011 (registro automático), HU016 (estadísticas API-only).
