# Flujo — Captura de infracción (online y offline)

**Tipo:** Diagrama de secuencia  
**Fuente Mermaid:** [flujo_captura_infraccion.mmd](./flujo_captura_infraccion.mmd)  
**Basado en:** `DashboardPage.tsx`, `offlineQueueService.ts`, `offlineSyncService.ts`, `infracciones.service.ts`

## Propósito

Describe el flujo **HU001** de captura de infracción por el agente de tránsito, incluyendo la rama offline con IndexedDB y la consulta posterior por admin y ciudadano.

## Diagrama

```mermaid
sequenceDiagram
  autonumber
  participant AT as Agente de tránsito
  participant FE as Frontend /dashboard
  participant IDB as IndexedDB
  participant API as Backend API
  participant DB as PostgreSQL
  participant GCS as Cloud Storage
  participant AD as Admin /admin
  participant CI as Portal ciudadano /ciudadano

  AT->>FE: Captura placa, motivo, foto, GPS
  alt Conexión disponible (online)
    FE->>API: POST /api/infracciones/sync (JWT)
    API->>DB: INSERT idempotente (offline_sync_id)
    API->>API: Geocoding · alertas · notificación ciudadana
    API->>DB: INSERT notificaciones_ciudadanas
    API-->>FE: infraccionId + folio
    FE->>API: POST /api/infracciones/:id/evidencias (multipart)
    API->>GCS: Almacenar foto (driver gcs/disk)
    API->>DB: INSERT evidencias (url_archivo)
    API-->>FE: URL evidencia
    FE-->>AT: Confirmación éxito
  else Sin conexión (offline)
    FE->>IDB: Guardar en infracciones_pendientes (Blob foto)
    FE-->>AT: Pendiente en cola local
    Note over FE,IDB: Evento online / auto-sync
    FE->>IDB: Leer pendientes
    FE->>API: POST /api/infracciones/sync (lote)
    API->>DB: INSERT idempotente
    FE->>API: POST evidencias por cada ID sincronizado
    API->>GCS: Subir Blob
    API->>DB: INSERT evidencias
    FE->>IDB: Marcar sincronizado / eliminar
    FE-->>AT: Cola vacía · banner sync OK
  end

  AD->>API: GET /api/admin/infracciones (JWT admin)
  API->>DB: SELECT + auditoría
  API-->>AD: Listado y detalle

  CI->>API: GET /api/ciudadano/vehiculos/:placa/infracciones
  API->>DB: Query por placa (folio público)
  API-->>CI: Infracciones + notificaciones no vistas
```

## Endpoints clave

| Paso | Método | Ruta |
|------|--------|------|
| Sync | POST | `/api/infracciones/sync` |
| Evidencia | POST | `/api/infracciones/:id/evidencias` |
| Admin | GET | `/api/admin/infracciones` |
| Ciudadano | GET | `/api/ciudadano/vehiculos/:placa/infracciones` |

## Limitaciones

- Offline validado en **Chrome mobile**; **Safari iOS** con limitaciones en IndexedDB (documentado en código).
- No hay Service Worker PWA; solo cola de datos.

## Historias de usuario

HU001, HU003, HU004, HU006–HU009, HU020 (notificación al crear).
