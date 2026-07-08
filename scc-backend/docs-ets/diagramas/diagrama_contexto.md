# Diagrama de contexto — SCC

**Tipo:** Contexto del sistema (C4 — nivel 1)  
**Fuente Mermaid:** [diagrama_contexto.mmd](./diagrama_contexto.mmd)  
**Basado en:** `scc-frontend/src/App.tsx`, `scc-backend/src/routes/`, `deploy.sh`, `.firebaserc`

## Propósito

Ubica al **Sistema Único de Infracciones CDMX (SCC)** en su entorno: actores operativos, ciudadano público, integraciones simuladas (SEMOVI, Finanzas) e infraestructura Google Cloud / Firebase.

## Diagrama

```mermaid
flowchart TB
  subgraph Actores["Actores humanos"]
    Ciudadano["Ciudadano<br/>(sin login)"]
    Agente["Agente de tránsito"]
    Admin["Administrador SCC"]
    OperadorGrua["Operador de grúa"]
    EncargadoDep["Encargado de depósito"]
    MedioAmb["Oficial medio ambiente"]
  end

  subgraph SistemasExt["Sistemas externos (simulados o terceros)"]
    SEMOVI["SEMOVI<br/>(cámaras / integración API key)"]
    FinanzasDemo["Finanzas demo<br/>(líneas y pagos simulados)"]
    Nominatim["Nominatim OSM<br/>(geocoding opcional)"]
  end

  subgraph SCC["Sistema SCC"]
    Frontend["SCC Frontend<br/>React SPA · Firebase Hosting"]
    Backend["SCC Backend<br/>Express API · Cloud Run"]
  end

  subgraph Persistencia["Persistencia GCP"]
    SQL[("PostgreSQL<br/>Cloud SQL")]
    GCS[("Cloud Storage<br/>evidencias fotográficas")]
    SM["Secret Manager<br/>JWT · SEMOVI key"]
  end

  subgraph Hosting["Entrega"]
    FH["Firebase Hosting<br/>scc-frontend-ets"]
    CR["Cloud Run<br/>scc-backend"]
  end

  Ciudadano -->|"HTTPS /ciudadano, /pagos, /quejas"| Frontend
  Agente -->|"HTTPS /dashboard, /apoyo"| Frontend
  Admin -->|"HTTPS /admin/*"| Frontend
  OperadorGrua -->|"HTTPS /grua"| Frontend
  EncargadoDep -->|"HTTPS /deposito"| Frontend
  MedioAmb -->|"HTTPS /medio-ambiente"| Frontend

  Frontend --> FH
  Frontend -->|"REST + JWT / API pública"| Backend
  Backend --> CR

  Backend --> SQL
  Backend --> GCS
  Backend --> SM

  SEMOVI -->|"POST /api/semovi/infracciones<br/>GET /api/semovi/estadisticas<br/>header x-api-key"| Backend
  FinanzasDemo -.->|"Integración simulada<br/>en backend"| Backend
  Backend -->|"Reverse geocoding"| Nominatim

  Admin -.->|"Simulador HU011<br/>/admin/semovi"| SEMOVI
```

## Notas académicas

- El **ciudadano** no dispone de cuenta; accede por placa a rutas públicas del SPA.
- **Finanzas demo** no es un sistema externo desplegado: la lógica de líneas de captura y pago simulado reside en el backend (`finanzas.routes`, `ciudadano.routes`).
- **HU016** (estadísticas SEMOVI) se consume vía API con `x-api-key`; no existe pantalla dedicada en el frontend.
- **HU020:** notificaciones web por placa; correo electrónico no implementado.

## Historias de usuario relacionadas

HU001–HU021 (visión global).
