# Diagrama de arquitectura de referencia — SCC

**Tipo:** Arquitectura de referencia en capas (flujo horizontal)  
**Fuente Mermaid:** [diagrama_arquitectura.mmd](./diagrama_arquitectura.mmd)  
**Basado en:** `08_arquitectura_tecnica.md`, `scc-frontend/src/`, `scc-backend/src/`

## Propósito

Presenta la **arquitectura de referencia del Sistema Único de Infracciones CDMX (SCC)** en cinco capas horizontales — de adquisición a presentación — con gestión transversal de trazabilidad, seguridad y calidad. El formato sigue el estilo académico de diagramas de referencia por capas (adquisición → integración → repositorio → analítica → presentación).

## Diagrama

```mermaid
flowchart LR
  subgraph L1["Capa de adquisición de datos"]
    direction TB
    S1["Captura en campo<br/>tránsito · grúa · depósito<br/>GPS · foto · placa"]
    S2["Portal ciudadano<br/>consulta placa · quejas<br/>líneas · pago demo"]
    S3["Integración SEMOVI<br/>POST /api/semovi/infracciones"]
    S4["Geocoding externo<br/>Nominatim OSM"]
  end

  subgraph L2["Capa de integración de datos"]
    direction TB
    I0["Recepción HTTP<br/>Helmet · CORS · rate limit"]
    subgraph BE["SCC Backend · Cloud Run"]
      direction TB
      I1["Controllers<br/>adaptación req/res"]
      I2["Services + Zod<br/>reglas de negocio"]
    end
    I3["Transformación y carga<br/>sync offline idempotente<br/>evidencias · notificaciones<br/>auditoría transaccional"]
    I0 --> I1 --> I2 --> I3
  end

  subgraph L3["Capa de repositorio de datos"]
    direction TB
    R0[("Cloud SQL PostgreSQL<br/>11 entidades · Drizzle ORM")]
    R1[("Cloud Storage<br/>evidencias fotográficas")]
    R2[("IndexedDB cliente<br/>cola offline HU001")]
    R3["Secret Manager<br/>JWT · SEMOVI key"]
  end

  subgraph L4["Capa de analítica"]
    direction TB
    A1["Dashboard admin<br/>KPIs y series · HU010"]
    A2["Estadísticas SEMOVI<br/>GET /estadisticas · HU016"]
    A3["Auditoría infracciones<br/>cambios_json · HU008"]
    A4["Finanzas demo<br/>líneas · pagos simulados"]
  end

  subgraph L5["Capa de presentación"]
    direction TB
    P0["Firebase Hosting<br/>React 19 · Vite · SPA"]
    P1["Agente tránsito<br/>/dashboard · /apoyo"]
    P2["Administrador SCC<br/>/admin · estadísticas · finanzas"]
    P3["Operadores<br/>/grua · /deposito · /medio-ambiente"]
    P4["Ciudadano<br/>/ciudadano · /pagos · /quejas"]
    P0 --> P1 & P2 & P3 & P4
  end

  S1 & S2 & S3 & S4 --> I0
  I3 --> R0
  I3 --> R1
  I3 --> R2
  I3 --> R3
  R0 --> A1 & A3 & A4
  R0 --> A2
  R1 --> A3
  A1 & A2 & A3 & A4 --> P0

  subgraph TX1["Gestión de trazabilidad"]
    direction LR
    T1["auditoria_infracciones · folios públicos<br/>offline_sync_id · device_id sesión"]
  end

  subgraph TX2["Gestión de seguridad y calidad"]
    direction LR
    T2["JWT · RBAC · API key SEMOVI<br/>validación Zod · checklist depósito/grúa"]
  end

  L2 -.-> TX1
  L3 -.-> TX1
  L2 -.-> TX2
  L3 -.-> TX2
```

## Funciones de cada capa

| Capa | Función en el SCC |
|------|-------------------|
| **Adquisición de datos** | Recolectar infracciones en campo (captura manual/offline), consultas ciudadanas por placa, infracciones automáticas SEMOVI y coordenadas enriquecidas vía geocoding. |
| **Integración de datos** | Validar entradas (Zod), aplicar reglas de negocio (services), sincronizar lotes offline, cargar evidencias, generar notificaciones y registrar auditoría en transacciones Drizzle. |
| **Repositorio de datos** | Persistir datos relacionales en Cloud SQL, binarios en Cloud Storage, cola temporal offline en IndexedDB del navegador y secretos en Secret Manager. |
| **Analítica** | Exponer KPIs administrativos, estadísticas agregadas para SEMOVI (API), trazabilidad de cambios y reportes de finanzas demo. |
| **Presentación** | Entregar la SPA React por rol (RBAC) y portal público ciudadano, servida desde Firebase Hosting. |

## Capas transversales

| Gestión | Alcance |
|---------|---------|
| **Trazabilidad** | Tabla `auditoria_infracciones`, folios públicos en portal, `offline_sync_id` idempotente, sesión única por `device_id`. |
| **Seguridad y calidad** | JWT 8 h, RBAC frontend/backend, API key SEMOVI, rate limiting, validación Zod y checklists operativos en grúa/depósito. |

## Flujo de datos (resumen)

```
Fuentes → API Express → Repositorios → Analítica → Usuarios (SPA)
         ↑________________ transversales ________________|
```

## Diagramas relacionados

| Vista | Archivo |
|-------|---------|
| Actores externos | [diagrama_contexto.md](./diagrama_contexto.md) |
| Módulos detallados | [diagrama_componentes.md](./diagrama_componentes.md) |
| Topología GCP | [diagrama_despliegue.md](./diagrama_despliegue.md) |

## Limitaciones

- HU016 (estadísticas SEMOVI): analítica vía API; **sin pantalla frontend**.
- HU020: notificaciones web; **sin correo electrónico**.
- Finanzas y pagos: **simulación demo**, no pasarela bancaria real.
- IndexedDB offline: limitaciones documentadas en Safari iOS.

## Exportación

Para mejor legibilidad en PDF o diapositivas, exportar desde [Mermaid Live Editor](https://mermaid.live) en orientación **horizontal amplia** (PNG escala 2×–3×). Ver [README_DIAGRAMAS.md](./README_DIAGRAMAS.md).
