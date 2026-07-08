# Problema, necesidades y propuesta de solución

## 1. Planteamiento del problema

En la operación diaria de la SSC-CDMX, los agentes de tránsito registran infracciones en condiciones de conectividad variable, adjuntan evidencias fotográficas y, en casos de inmovilización, coordinan grúas y depósitos. Paralelamente, los administradores requieren supervisar, corregir y auditar registros; SEMOVI transmite infracciones automáticas; y los ciudadanos necesitan consultar adeudos, pagar y presentar quejas.

Los procesos manuales o dispersos generan:

- Pérdida o retraso de capturas sin conexión.
- Evidencias no centralizadas ni exportables de forma estructurada.
- Falta de trazabilidad en correcciones administrativas.
- Coordinación ineficiente grúa–depósito.
- Ausencia de un canal ciudadano unificado por placa.

## 2. Necesidades detectadas

| ID | Necesidad |
|----|-----------|
| N01 | Autenticación segura con roles y sesión única por dispositivo |
| N02 | Captura de infracciones con geolocalización y evidencia fotográfica |
| N03 | Operación offline con sincronización confiable |
| N04 | Solicitud y seguimiento de grúas con priorización |
| N05 | Recordatorio cuando la grúa se retrasa |
| N06 | Supervisión administrativa con búsqueda y vistas resumida/detallada |
| N07 | Edición controlada y auditoría de cambios |
| N08 | Exportación ZIP de evidencias |
| N09 | Estadísticas e indicadores para toma de decisiones |
| N10 | Recepción de infracciones desde SEMOVI |
| N11 | Operación de grúa con checklist y traslado |
| N12 | Gestión de corralones: capacidad, ingreso y egreso |
| N13 | Estadísticas para SEMOVI |
| N14 | Líneas de captura y consulta de pagos |
| N15 | Portal ciudadano por placa |
| N16 | Quejas ciudadanas con seguimiento |
| N17 | Notificaciones web de nuevas infracciones |
| N18 | Coordinación tránsito ↔ medio ambiente |
| N19 | Despliegue en nube con persistencia durable de evidencias |

## 3. Objetivo general

Desarrollar e implementar un **Sistema Único de Infracciones (SCC)** que integre captura en campo, administración, logística operativa, servicios ciudadanos e integración SEMOVI, desplegado en infraestructura cloud con trazabilidad auditable.

## 4. Objetivos específicos

1. Implementar autenticación JWT con control de acceso basado en roles (RBAC).
2. Permitir captura y sincronización offline de infracciones con evidencias.
3. Automatizar flujos de grúa, depósito y apoyo de medio ambiente.
4. Proveer módulos administrativos de búsqueda, edición, auditoría, estadísticas y ZIP.
5. Integrar recepción y consulta estadística SEMOVI mediante API key.
6. Simular finanzas (líneas de captura y pagos demo) y portal ciudadano.
7. Desplegar backend en Cloud Run y frontend en Firebase Hosting con PostgreSQL y GCS.

## 5. Alcance

- 21 historias de usuario (HU001–HU021) documentadas y trazadas al código.
- API REST documentada con OpenAPI/Swagger.
- Frontend multirol con rutas protegidas y portal público.
- Pruebas unitarias backend (Vitest).
- Scripts de despliegue y usuarios demo.

## 6. Fuera de alcance

- Pasarela de pago bancaria real.
- Integración con padrón vehicular oficial de CDMX.
- Notificación por correo electrónico (HU020 parcial).
- Aplicación nativa iOS/Android independiente.
- WebSockets o push notifications nativas.
- Service Worker / PWA completa para offline.
- Pruebas E2E automatizadas.

## 7. Propuesta de solución

Arquitectura **cliente-servidor** con **Clean Architecture** en el backend (controllers → services → DB) y SPA React en el frontend. PostgreSQL como fuente de verdad relacional; GCS para evidencias en producción; IndexedDB para cola offline en el navegador del agente.

```mermaid
flowchart LR
  subgraph Clientes
    A[Agente tránsito]
    B[Admin / Grúa / Depósito]
    C[Ciudadano público]
    D[SEMOVI API]
  end
  subgraph Frontend
    F[React SPA Firebase Hosting]
  end
  subgraph Backend
    G[Express API Cloud Run]
  end
  subgraph Datos
    H[(Cloud SQL PostgreSQL)]
    I[(Cloud Storage evidencias)]
  end
  A --> F
  B --> F
  C --> F
  F --> G
  D --> G
  G --> H
  G --> I
```

## 8. Servicios propuestos

| ID | Servicio | Descripción | HUs principales |
|----|----------|-------------|-----------------|
| **SRV01** | Autenticación y control de acceso | Login, logout, cambio de contraseña, JWT, sesión única, RBAC | HU002 |
| **SRV02** | Captura y gestión de infracciones | Sync offline, listado, alertas vehiculares, geocoding | HU001 |
| **SRV03** | Evidencias fotográficas | Upload, descarga, almacenamiento disk/GCS | HU001, HU009 |
| **SRV04** | Administración y supervisión | Búsqueda paginada, detalle, edición, auditoría | HU006, HU007, HU008 |
| **SRV05** | Grúas y traslados | Solicitud, priorización, recordatorio, operador | HU003, HU004, HU012 |
| **SRV06** | Depósitos / corralones | Capacidad, ingreso, egreso, folios | HU013, HU014, HU015 |
| **SRV07** | Integración SEMOVI | Recepción infracciones automáticas vía API key | HU011 |
| **SRV08** | Finanzas y pagos | Líneas de captura, pagos demo, historial | HU017, HU018 |
| **SRV09** | Portal ciudadano | Consulta por placa, folio ciudadano, pago demo | HU018 |
| **SRV10** | Quejas ciudadanas | Registro público, seguimiento, resolución admin | HU019 |
| **SRV11** | Notificaciones web | Avisos por placa en portal (sin email) | HU020 |
| **SRV12** | Medio ambiente y apoyo | Solicitud, aceptación tránsito, completado | HU005, HU021 |
| **SRV13** | Estadísticas y reportes | KPIs admin y datos agregados SEMOVI | HU010, HU016 |
