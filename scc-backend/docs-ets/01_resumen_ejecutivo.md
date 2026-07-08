# Resumen ejecutivo

## Nombre del proyecto

**Sistema Único de Infracciones CDMX (SCC)**

## Descripción breve

El SCC es una plataforma integral para la Secretaría de Seguridad Ciudadana (SSC) de la Ciudad de México que digitaliza el ciclo de vida de las infracciones de tránsito: captura en campo por agentes, evidencia fotográfica, operación offline con sincronización, administración y auditoría, logística de grúas y corralones, integración con SEMOVI, finanzas simuladas, portal ciudadano por placa y quejas ciudadanas.

## Problema atendido

La gestión fragmentada de infracciones —captura manual, evidencias dispersas, falta de trazabilidad, coordinación deficiente entre tránsito, grúas, depósitos y ciudadanos— dificulta la operación diaria, la supervisión administrativa y la rendición de cuentas. El SCC centraliza estos procesos en un sistema único con roles diferenciados y trazabilidad auditable.

## Solución propuesta

Aplicación **web responsive** (React + Vite) consumiendo una **API REST** (Node.js + Express + TypeScript) sobre **PostgreSQL**, con evidencias en disco local o **Google Cloud Storage**, desplegada en **Cloud Run** (backend) y **Firebase Hosting** (frontend). Soporta captura offline mediante **IndexedDB** y sincronización idempotente al recuperar conectividad.

## Actores

| Actor | Descripción |
|-------|-------------|
| Oficial de tránsito | Captura infracciones, evidencias, solicita grúa, atiende apoyos |
| Administrador SCC | Supervisión, edición controlada, auditoría, estadísticas, finanzas, quejas |
| Operador de grúa | Atiende pendientes, checklist, inicia traslado |
| Encargado de depósito | Consulta corralones, ingreso y egreso de vehículos |
| Oficial de medio ambiente | Solicita apoyo a tránsito |
| Ciudadano (público) | Consulta por placa, notificaciones web, líneas de captura, pago demo, quejas |
| SEMOVI (sistema) | Registra infracciones automáticas y consulta estadísticas vía API key |

## Alcance funcional

- Autenticación JWT con sesión única por dispositivo y RBAC por rol.
- Captura y sincronización offline de infracciones con alertas vehiculares.
- Evidencias fotográficas (local/GCS) y carpeta ZIP administrativa.
- Grúas: solicitud, priorización, recordatorio retrasado, operador y traslado.
- Depósitos: capacidad de corralones, ingreso con folio único, egreso.
- Administración: búsqueda, edición controlada, auditoría, estadísticas KPI.
- Integración SEMOVI simulada (API key).
- Finanzas demo: líneas de captura y pagos simulados.
- Portal ciudadano, quejas y notificaciones web (sin correo electrónico).
- Solicitudes de apoyo medio ambiente ↔ tránsito.

## Tecnologías principales

| Capa | Tecnología |
|------|------------|
| Backend | Node.js 20, TypeScript, Express 5, Drizzle ORM, PostgreSQL 15, Vitest |
| Frontend | React, TypeScript, Vite, React Router, IndexedDB |
| Infraestructura | Google Cloud Run, Cloud SQL, Cloud Storage, Secret Manager, Firebase Hosting |
| Seguridad | JWT, bcrypt, Helmet, CORS, express-rate-limit, API key SEMOVI |

## Estado final del proyecto

Según auditoría del código y ejecución de pruebas al momento de documentar:

- **Backend:** 252 pruebas unitarias Vitest en verde (17 archivos de test).
- **Frontend:** build de producción generado en `dist/` (Vite).
- **Historias de usuario HU001–HU021:** implementadas en código, con la excepción parcial de **HU020** (notificación por correo no implementada; sí notificación web).
- **Despliegue:** backend en Cloud Run (proyecto GCP `scc-backend-ets`); frontend SPA en Firebase Hosting proyecto **`scc-frontend-ets`** (`https://scc-frontend-ets.web.app`).

## URLs de despliegue

| Componente | URL |
|------------|-----|
| Backend API | `https://scc-backend-878420104051.us-central1.run.app/api` |
| Health check | `https://scc-backend-878420104051.us-central1.run.app/health` |
| Swagger / API docs | `https://scc-backend-878420104051.us-central1.run.app/api-docs` |
| Frontend Firebase | `https://scc-frontend-ets.web.app` |
| Frontend alterno | `https://scc-frontend-ets.firebaseapp.com` |

## Nota sobre HU020

La historia **HU020 — Notificación de nuevas infracciones** está **parcialmente implementada**: el portal ciudadano recibe **avisos web** al consultar la placa (`notificaciones_ciudadanas`). **No se implementa envío por correo electrónico** porque el sistema no dispone de email ciudadano registrado en el modelo de datos ni en el padrón vehicular.
