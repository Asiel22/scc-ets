# Diagrama de despliegue — SCC

**Tipo:** Despliegue físico/lógico  
**Fuente Mermaid:** [diagrama_despliegue.mmd](./diagrama_despliegue.mmd)  
**Basado en:** `deploy.sh`, `firebase.json`, `.firebaserc`, `.env.production`

## Propósito

Representa cómo se despliegan y comunican los componentes en producción: SPA en Firebase Hosting, API en Cloud Run, datos en Cloud SQL, binarios en Cloud Storage y secretos en Secret Manager.

## Diagrama

```mermaid
flowchart TB
  subgraph Internet["Internet público"]
    User["Usuario<br/>navegador / móvil"]
  end

  subgraph Firebase["Firebase — proyecto scc-frontend-ets"]
    FH["Firebase Hosting"]
    SPA["SPA estática<br/>dist/ · rewrite → index.html"]
  end

  subgraph GCP["Google Cloud — proyecto scc-backend-ets"]
    CR["Cloud Run<br/>scc-backend :8080"]
    SQL[("Cloud SQL PostgreSQL<br/>scc-postgres · scc_db")]
    GCS[("Cloud Storage<br/>bucket evidencias")]
    SM["Secret Manager<br/>scc-jwt-secret<br/>scc-semovi-key"]
  end

  subgraph Ext["Integración externa"]
    SEMOVI["SEMOVI / cámara<br/>header x-api-key"]
  end

  User -->|"HTTPS"| FH
  FH --> SPA
  User -->|"HTTPS REST<br/>VITE_API_URL"| CR
  SPA -.->|"fetch API"| CR

  CR -->|"socket Unix<br/>/cloudsql/INSTANCE"| SQL
  CR -->|"EVIDENCE_STORAGE_DRIVER=gcs"| GCS
  CR -->|"JWT_SECRET<br/>SEMOVI_API_KEY"| SM

  SEMOVI -->|"POST/GET /api/semovi/*"| CR
```

## URLs verificadas (sin secretos)

| Componente | URL / recurso |
|------------|---------------|
| Frontend | `https://scc-frontend-ets.web.app` |
| Backend API | `https://scc-backend-878420104051.us-central1.run.app/api` |
| Cloud SQL | Instancia `scc-backend-ets:us-central1:scc-postgres` |

## Comandos de despliegue

```bash
# Backend
cd scc-backend && ./deploy.sh

# Frontend
cd scc-frontend && npm run build
firebase use scc-frontend-ets && firebase deploy --only hosting
```

## Notas

- El frontend y el backend residen en **proyectos GCP/Firebase distintos** (`scc-frontend-ets` vs `scc-backend-ets`).
- Cloud Run está configurado `--allow-unauthenticated`; la autorización se aplica por JWT en rutas protegidas.
- La API key SEMOVI se inyecta desde Secret Manager en producción; no documentar valores.
