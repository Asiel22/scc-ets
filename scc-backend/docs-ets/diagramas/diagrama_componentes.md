# Diagrama de componentes — SCC

**Tipo:** Vista de componentes lógicos  
**Fuente Mermaid:** [diagrama_componentes.mmd](./diagrama_componentes.mmd)  
**Basado en:** `scc-frontend/src/`, `scc-backend/src/`

## Propósito

Describe la descomposición interna del SCC: capas del SPA React, servicios HTTP del cliente, API Express en capas (routes → controllers → services → Drizzle) y almacenamiento persistente.

## Diagrama

```mermaid
flowchart TB
  subgraph Cliente["Cliente — Firebase Hosting"]
    subgraph SPA["Frontend React / Vite"]
      Router["React Router<br/>App.tsx"]
      PR["ProtectedRoute<br/>RBAC JWT"]
      Login["LoginPage"]
      Portal["Portal ciudadano<br/>/ciudadano · /pagos · /quejas"]
      DashT["Dashboard tránsito<br/>DashboardPage"]
      DashA["Dashboard admin<br/>AdminDashboardPage · Stats · Finanzas · Quejas"]
      PanelG["Panel grúa<br/>GruaDashboardPage"]
      PanelD["Panel depósito<br/>DepositoDashboardPage"]
      PanelMA["Panel medio ambiente<br/>MedioAmbienteDashboardPage"]
      Apoyo["Apoyo tránsito<br/>ApoyoTransitoPage"]
      IDB[("IndexedDB<br/>scc_offline_db")]
    end

    subgraph ServiciosFE["Servicios frontend (fetch)"]
      authSvc["authService"]
      infSvc["infraccionesService"]
      offQ["offlineQueueService"]
      offS["offlineSyncService"]
      gruasSvc["gruasService"]
      adminSvc["adminService"]
      opSvc["operacionesService"]
      maSvc["medioAmbienteService"]
      quejasSvc["quejasService"]
      finSvc["finanzasService"]
      ciuSvc["ciudadanoService"]
      semSvc["semoviService"]
    end
  end

  subgraph Servidor["Servidor — Cloud Run"]
    subgraph API["Backend Express 5"]
      Routes["Routes<br/>auth · infracciones · gruas · operaciones<br/>admin · semovi · finanzas · quejas<br/>ciudadano · medio-ambiente · evidencias"]
      Ctrl["Controllers"]
      MW["Middlewares<br/>auth · roles · apiKey · rateLimit"]
      SvcBE["Services<br/>lógica de negocio · Zod"]
      Drizzle["Drizzle ORM"]
    end
  end

  subgraph Datos["Persistencia"]
    PG[("PostgreSQL")]
    GCS[("Cloud Storage<br/>evidencias/")]
  end

  subgraph Ext["Integraciones"]
    APISEMOVI["API SEMOVI<br/>x-api-key"]
  end

  Router --> PR
  PR --> Login & Portal & DashT & DashA & PanelG & PanelD & PanelMA & Apoyo
  DashT --> offQ & offS & infSvc
  DashT --> IDB
  Portal --> ciuSvc & finSvc & quejasSvc
  DashA --> adminSvc & finSvc & quejasSvc & semSvc
  PanelG --> gruasSvc & opSvc
  PanelD --> opSvc
  PanelMA --> maSvc
  Apoyo --> maSvc & opSvc

  ServiciosFE -->|"HTTPS VITE_API_URL"| Routes
  Routes --> MW --> Ctrl --> SvcBE --> Drizzle
  SvcBE --> PG
  SvcBE --> GCS
  Routes -->|"semovi.routes"| APISEMOVI
```

## Convenciones

| Capa backend | Responsabilidad |
|--------------|-----------------|
| Routes | Contrato HTTP y OpenAPI JSDoc |
| Controllers | Adaptación req/res |
| Services | Reglas de negocio y transacciones |
| Middlewares | JWT, roles, API key, rate limit |
| Drizzle ORM | Acceso tipado a PostgreSQL |

## Limitaciones documentadas

- Sin Redux/Zustand: estado local por página.
- Sin WebSockets: notificaciones ciudadanas por consulta (pull).
- `semoviService` en frontend embebe key demo solo para simulador admin (HU011).

## Historias de usuario relacionadas

HU001–HU021 según módulo (detalle en [18_auditoria_frontend.md](../18_auditoria_frontend.md)).
