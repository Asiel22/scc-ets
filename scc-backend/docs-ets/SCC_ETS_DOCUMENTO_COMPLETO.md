---
title: "Sistema Único de Infracciones CDMX (SCC)"
subtitle: "Documentación ETS — Entrega Final"
author: "Proyecto SCC — Entrega de Trabajo de Semestre"
date: "Julio 2026"
lang: es
toc: true
toc-depth: 2
---

# Portada

| Campo | Valor |
|-------|-------|
| **Proyecto** | Sistema Único de Infracciones CDMX (SCC) |
| **Tipo de documento** | Documentación ETS consolidada |
| **Institución / contexto** | Secretaría de Seguridad Ciudadana CDMX (simulación académica) |
| **Stack** | React + Vite · Node.js + Express · PostgreSQL · Google Cloud |
| **Estado** | 252 tests backend · build frontend verificado · despliegue Cloud Run + Firebase |
| **Frontend** | https://scc-frontend-ets.web.app |
| **Backend API** | https://scc-backend-878420104051.us-central1.run.app/api |
| **Swagger** | https://scc-backend-878420104051.us-central1.run.app/api-docs |
| **Fuente** | Ingeniería inversa de `scc-backend` y `scc-frontend` |
| **Versión documento** | Julio 2026 — sin secretos de infraestructura |

> **Nota de confidencialidad:** este documento no contiene contraseñas, JWT, API keys ni credenciales de base de datos. Las contraseñas demo se obtienen por canal autorizado del equipo/docente.

---

# Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Problema y necesidades](#2-problema-y-necesidades)
3. [Propuesta de servicios](#3-propuesta-de-servicios)
4. [Metodología y entregables](#4-metodología-y-entregables)
5. [Historias de usuario (HU001–HU021)](#5-historias-de-usuario-hu001hu021)
6. [Casos de uso (CU01–CU25)](#6-casos-de-uso-cu01cu25)
7. [Matriz de trazabilidad](#7-matriz-de-trazabilidad)
8. [Gestión de riesgos](#8-gestión-de-riesgos)
9. [Reporte de seguimiento](#9-reporte-de-seguimiento)
10. [Arquitectura técnica](#10-arquitectura-técnica)
11. [Modelo de datos](#11-modelo-de-datos)
12. [API endpoints](#12-api-endpoints)
13. [Seguridad y privacidad](#13-seguridad-y-privacidad)
14. [Plan de pruebas](#14-plan-de-pruebas)
15. [Despliegue](#15-despliegue)
16. [Manual de demostración](#16-manual-de-demostración)
17. [Limitaciones y trabajo futuro](#17-limitaciones-y-trabajo-futuro)
18. [Conclusiones](#18-conclusiones)
19. [Anexos y evidencias](#19-anexos-y-evidencias)

*Documentos fuente detallados en `docs-ets/` (00–18). Exportación: [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md).*

---

# 1. Resumen ejecutivo

El **Sistema Único de Infracciones CDMX (SCC)** es una plataforma web que digitaliza el ciclo de vida de las infracciones de tránsito: captura en campo (con soporte offline), evidencia fotográfica, administración y auditoría, logística de grúas y corralones, integración SEMOVI simulada, finanzas demo, portal ciudadano por placa y quejas.

**Problema atendido:** gestión fragmentada, evidencias dispersas, falta de trazabilidad y coordinación deficiente entre tránsito, grúas, depósitos y ciudadanos.

**Solución:** SPA React (Firebase Hosting) + API REST Express (Cloud Run) + PostgreSQL (Cloud SQL) + evidencias en Cloud Storage; cola offline IndexedDB con sync idempotente.

## Actores

| Actor | Rol |
|-------|-----|
| Oficial de tránsito | Captura, grúa, apoyo |
| Administrador SCC | Supervisión, auditoría, stats, finanzas, quejas |
| Operador de grúa | Traslados con checklist |
| Encargado de depósito | Ingreso y egreso en corralón |
| Oficial medio ambiente | Solicitudes de apoyo |
| Ciudadano | Portal público por placa |
| SEMOVI | API key — infracciones automáticas y estadísticas |

## Estado final

| Componente | Estado |
|------------|--------|
| Backend | 252 tests Vitest passing |
| Frontend | Build Vite OK; hosting `scc-frontend-ets` |
| HUs | 20 completas + **HU020 parcial** (web sí, correo no) |
| HU016 | Backend sí; **sin UI frontend** |

## URLs de despliegue

| Componente | URL |
|------------|-----|
| Frontend | https://scc-frontend-ets.web.app |
| Backend API | https://scc-backend-878420104051.us-central1.run.app/api |
| Health | https://scc-backend-878420104051.us-central1.run.app/health |
| Swagger | https://scc-backend-878420104051.us-central1.run.app/api-docs |

*Detalle ampliado: [01_resumen_ejecutivo.md](./01_resumen_ejecutivo.md)*

---

# 2. Problema y necesidades

## Planteamiento

Los agentes registran infracciones con conectividad variable; administradores requieren supervisión auditable; SEMOVI transmite infracciones automáticas; ciudadanos consultan adeudos y quejas. Los procesos manuales generan pérdida de capturas offline, evidencias no centralizadas, falta de trazabilidad y coordinación ineficiente grúa–depósito.

## Necesidades (N01–N19)

| ID | Necesidad |
|----|-----------|
| N01 | Autenticación segura con roles y sesión única |
| N02 | Captura con geolocalización y evidencia fotográfica |
| N03 | Operación offline con sincronización confiable |
| N04–N05 | Grúa con priorización y recordatorio |
| N06–N09 | Admin: búsqueda, edición, auditoría, ZIP, estadísticas |
| N10–N13 | SEMOVI e integración estadística |
| N14–N17 | Finanzas demo, portal ciudadano, quejas, notificaciones web |
| N18 | Coordinación tránsito ↔ medio ambiente |
| N19 | Despliegue cloud con evidencias durables (GCS) |

## Objetivos

**General:** integrar captura, administración, logística, servicios ciudadanos e integración SEMOVI con trazabilidad auditable.

**Específicos:** JWT/RBAC, offline sync, flujos grúa/depósito/apoyo, módulos admin, API key SEMOVI, finanzas demo, despliegue Cloud Run + Firebase.

## Fuera de alcance

Pasarela bancaria real · padrón vehicular oficial · **correo electrónico HU020** · app nativa · WebSockets · PWA completa · E2E automatizado.

*Detalle: [02_problema_necesidades_propuesta.md](./02_problema_necesidades_propuesta.md)*

---

# 3. Propuesta de servicios

| ID | Servicio | HUs principales |
|----|----------|-----------------|
| SRV01 | Autenticación y control de acceso | HU002 |
| SRV02 | Captura y gestión de infracciones | HU001 |
| SRV03 | Evidencias fotográficas | HU001, HU009 |
| SRV04 | Administración y supervisión | HU006–HU008 |
| SRV05 | Grúas y traslados | HU003, HU004, HU012 |
| SRV06 | Depósitos / corralones | HU013–HU015 |
| SRV07 | Integración SEMOVI | HU011 |
| SRV08 | Finanzas y pagos **demo** | HU017, HU018 |
| SRV09 | Portal ciudadano | HU018 |
| SRV10 | Quejas ciudadanas | HU019 |
| SRV11 | Notificaciones web (sin email) | HU020 |
| SRV12 | Medio ambiente y apoyo | HU005, HU021 |
| SRV13 | Estadísticas y reportes | HU010, HU016 |

---

# 4. Metodología y entregables

## Metodología

Desarrollo iterativo por fases funcionales (auth → captura → admin → operaciones → SEMOVI → finanzas → quejas → offline/deploy), con trazabilidad HU → código → pruebas documentada por ingeniería inversa.

## Entregables ETS

| # | Entregable | Ubicación |
|---|------------|-----------|
| 1 | Documentación ETS (00–18) | `docs-ets/` |
| 2 | Diagramas Mermaid | `docs-ets/diagramas/` |
| 3 | Documento consolidado | `SCC_ETS_DOCUMENTO_COMPLETO.md` |
| 4 | Código backend + 252 tests | `scc-backend/` |
| 5 | Código frontend SPA | `scc-frontend/` |
| 6 | Despliegue Cloud Run + Firebase | URLs verificadas arriba |
| 7 | Swagger OpenAPI | `/api-docs` |

---

# 5. Historias de usuario (HU001–HU021)

## Resumen por estado

| Rango | Estado |
|-------|--------|
| HU001–HU019, HU021 | Implementadas |
| HU016 | Backend implementado; **sin pantalla frontend** |
| HU020 | **Parcial** — notificación web sí; **correo no** (sin email ciudadano en BD) |

## HU001 — Captura de infracción

| Campo | Detalle |
|-------|---------|
| Actor | Oficial de tránsito |
| Descripción | Captura placa, motivo, foto, GPS; online o offline IndexedDB |
| Estado | Implementada |
| Pantalla | `/dashboard` (`DashboardPage`) |
| Endpoints | `POST /api/infracciones/sync`, `POST /:id/evidencias` |

## HU002 — Autenticación

| Campo | Detalle |
|-------|---------|
| Actor | Usuario interno |
| Descripción | Login JWT 8 h, sesión única `device_id`, cambio contraseña obligatorio |
| Estado | Implementada |
| Pantallas | `/`, `/cambiar-password` |
| Endpoints | `POST /api/auth/login`, `POST /api/auth/cambiar-password` |

## HU003 — Solicitud de grúa

| Campo | Detalle |
|-------|---------|
| Actor | Oficial de tránsito |
| Estado | Implementada |
| Pantalla | `/dashboard` |
| Endpoints | `POST /api/infracciones/:id/solicitar-grua`, `POST /api/gruas/solicitar` |

## HU004 — Recordatorio grúa retrasada

| Campo | Detalle |
|-------|---------|
| Actor | Oficial de tránsito |
| Estado | Implementada |
| Pantalla | `/dashboard` |
| Endpoints | `GET /api/gruas/:id/estado`, `POST /api/gruas/:id/recordatorio` |

## HU005 — Apoyo tránsito a medio ambiente

| Campo | Detalle |
|-------|---------|
| Actor | Oficial de tránsito |
| Estado | Implementada |
| Pantalla | `/apoyo` |
| Endpoints | `GET /api/medio-ambiente/solicitudes`, `POST .../:id/atender` |

## HU006 — Dashboard administrativo

| Campo | Detalle |
|-------|---------|
| Actor | Administrador SCC |
| Estado | Implementada |
| Pantalla | `/admin` |
| Endpoints | `GET /api/admin/` |

## HU007 — Edición controlada

| Campo | Detalle |
|-------|---------|
| Actor | Administrador SCC |
| Estado | Implementada |
| Pantalla | `/admin` |
| Endpoints | `PATCH /api/admin/:id` (Levenshtein ≤3 en placa) |

## HU008 — Auditoría

| Campo | Detalle |
|-------|---------|
| Actor | Administrador SCC |
| Estado | Implementada |
| Pantalla | `/admin` |
| Endpoints | `GET /api/admin/:id/auditoria` |

## HU009 — ZIP evidencias

| Campo | Detalle |
|-------|---------|
| Actor | Administrador SCC |
| Estado | Implementada |
| Pantalla | `/admin` |
| Endpoints | `GET /api/admin/:id/evidencias/zip` |

## HU010 — Estadísticas admin

| Campo | Detalle |
|-------|---------|
| Actor | Administrador SCC |
| Estado | Implementada |
| Pantalla | `/admin/estadisticas` |
| Endpoints | `GET /api/admin/estadisticas` |

## HU011 — Integración SEMOVI

| Campo | Detalle |
|-------|---------|
| Actor | SEMOVI / simulador admin |
| Estado | Implementada |
| Pantalla | `/admin/semovi` |
| Endpoints | `POST /api/semovi/infracciones` (API key) |

## HU012 — Operador grúa / traslado

| Campo | Detalle |
|-------|---------|
| Actor | Operador de grúa |
| Estado | Implementada |
| Pantalla | `/grua` |
| Endpoints | `POST /api/operaciones/grua/:id/iniciar-traslado` |

## HU013 — Capacidad corralones

| Campo | Detalle |
|-------|---------|
| Actor | Operador grúa / encargado depósito |
| Estado | Implementada |
| Pantallas | `/grua`, `/deposito` |
| Endpoints | `GET /api/operaciones/corralones` |

## HU014 — Ingreso a depósito

| Campo | Detalle |
|-------|---------|
| Actor | Encargado de corralón |
| Estado | Implementada |
| Pantalla | `/deposito` |
| Endpoints | `POST /api/operaciones/deposito/ingresos` |

## HU015 — Egreso de depósito

| Campo | Detalle |
|-------|---------|
| Actor | Encargado de corralón |
| Estado | Implementada |
| Pantalla | `/deposito` |
| Endpoints | `POST /api/operaciones/deposito/:ingreso_id/egreso` |

## HU016 — Estadísticas SEMOVI

| Campo | Detalle |
|-------|---------|
| Actor | SEMOVI (sistema) |
| Estado | **Backend sí; sin UI frontend** |
| Pantalla | — (curl/Postman con `x-api-key`) |
| Endpoints | `GET /api/semovi/estadisticas` |

## HU017 — Líneas de captura

| Campo | Detalle |
|-------|---------|
| Actor | Admin / ciudadano |
| Estado | Implementada (**simulación Finanzas**) |
| Pantallas | `/admin/finanzas`, `/ciudadano` |
| Endpoints | `POST /api/finanzas/lineas-captura`, `POST /api/ciudadano/.../lineas-captura` |

## HU018 — Portal ciudadano y pagos

| Campo | Detalle |
|-------|---------|
| Actor | Conductor / admin |
| Estado | Implementada |
| Pantallas | `/ciudadano`, `/pagos`, `/admin/finanzas` |
| Endpoints | `GET /api/ciudadano/vehiculos/:placa/infracciones`, `POST .../pago-demo` |

> **Pagos:** endpoints `pago-demo` y `simular-pago` son **demostración académica**, no pasarela bancaria.

## HU019 — Quejas ciudadanas

| Campo | Detalle |
|-------|---------|
| Actor | Conductor / administrador |
| Estado | Implementada |
| Pantallas | `/quejas`, `/admin/quejas`, `/ciudadano` |
| Endpoints | `POST /api/quejas`, `PATCH /api/quejas/:id/estatus` |

## HU020 — Notificación de infracciones

| Campo | Detalle |
|-------|---------|
| Actor | Conductor |
| Estado | **Parcial** |
| Implementado | Notificación **web** en portal por placa (`notificaciones_ciudadanas`) |
| No implementado | **Correo electrónico** — criterio opcional en HU original; no hay email ciudadano en modelo de datos |
| Pantalla | `/ciudadano` |
| Endpoints | `GET .../notificaciones`, `POST .../marcar-vistas` |

## HU021 — Solicitud apoyo medio ambiente

| Campo | Detalle |
|-------|---------|
| Actor | Oficial medio ambiente |
| Estado | Implementada |
| Pantalla | `/medio-ambiente` |
| Endpoints | `POST /api/medio-ambiente/solicitudes` |

*Detalle completo: [03_historias_usuario_finales.md](./03_historias_usuario_finales.md) · Frontend: [18_auditoria_frontend.md](./18_auditoria_frontend.md)*

---

# 6. Casos de uso (CU01–CU25)

| CU | Nombre | Actor primario | HU |
|----|--------|----------------|-----|
| CU01 | Iniciar sesión | Usuario interno | HU002 |
| CU02 | Cambiar contraseña | Usuario autenticado | HU002 |
| CU03 | Capturar infracción | Oficial tránsito | HU001, HU020 |
| CU04 | Adjuntar evidencia | Tránsito / grúa | HU001, HU012 |
| CU05 | Offline y sincronizar | Oficial tránsito | HU001 |
| CU06 | Solicitar grúa | Oficial tránsito | HU003 |
| CU07 | Estado grúa / recordatorio | Oficial tránsito | HU003, HU004 |
| CU08 | Supervisar infracciones | Admin SCC | HU006 |
| CU09 | Editar / anular | Admin SCC | HU007, HU008 |
| CU10 | Consultar auditoría | Admin SCC | HU008 |
| CU11 | Descargar ZIP | Admin SCC | HU009 |
| CU12 | Estadísticas admin | Admin SCC | HU010 |
| CU13 | Infracción SEMOVI | SEMOVI | HU011, HU020 |
| CU14 | Estadísticas SEMOVI | SEMOVI | HU016 |
| CU15 | Iniciar traslado | Operador grúa | HU012 |
| CU16 | Consultar corralones | Grúa / depósito | HU013 |
| CU17 | Ingresar a depósito | Encargado depósito | HU014 |
| CU18 | Registrar egreso | Encargado depósito | HU015 |
| CU19 | Generar línea captura | Admin / ciudadano | HU017 |
| CU20 | Portal y pago demo | Ciudadano | HU017, HU018, HU020 |
| CU21 | Registrar queja | Ciudadano | HU019 |
| CU22 | Resolver queja | Admin SCC | HU019 |
| CU23 | Notificación web | Sistema / ciudadano | HU020 |
| CU24 | Solicitar apoyo MA | Medio ambiente | HU021 |
| CU25 | Atender apoyo | Tránsito | HU005, HU021 |

*Diagrama UML: [diagramas/diagrama_casos_de_uso.md](./diagramas/diagrama_casos_de_uso.md) · Flujos detallados: [04_casos_de_uso.md](./04_casos_de_uso.md)*

---

# 7. Matriz de trazabilidad

| HU | Necesidad | SRV | CU | Endpoint backend | Servicio frontend | Pantalla | Entidad | Pruebas | Estado | Evidencia demo |
|----|-----------|-----|-----|------------------|-------------------|----------|---------|---------|--------|----------------|
| HU001 | N02, N03 | SRV02, SRV03 | CU03–CU05 | `POST /sync`, `POST /:id/evidencias` | `infraccionesService`, `offlineQueueService`, `offlineSyncService` | `/dashboard` | `infracciones`, `evidencias` | `infracciones.service.test.ts` | Implementada | Captura + offline Chrome |
| HU002 | N01 | SRV01 | CU01–CU02 | `POST /auth/login`, `POST /auth/cambiar-password` | `authService` | `/`, `/cambiar-password` | `usuarios` | Manual | Implementada | Login por rol |
| HU003 | N04 | SRV05 | CU06 | `POST /gruas/solicitar` | `gruasService` | `/dashboard` | `solicitudes_grua` | `gruas.service.test.ts` | Implementada | Solicitar grúa |
| HU004 | N05 | SRV05 | CU07 | `GET /gruas/:id/estado`, `POST /:id/recordatorio` | `gruasService` | `/dashboard` | `solicitudes_grua` | `gruas.service.test.ts` | Implementada | Recordatorio |
| HU005 | N18 | SRV12 | CU25 | `POST .../solicitudes/:id/atender` | `medioAmbienteService` | `/apoyo` | `solicitudes_apoyo` | `medio-ambiente.service.test.ts` | Implementada | Aceptar apoyo |
| HU006 | N06 | SRV04 | CU08 | `GET /admin/` | `adminService` | `/admin` | `infracciones` | `admin.service.test.ts` | Implementada | Filtros |
| HU007 | N07 | SRV04 | CU09 | `PATCH /admin/:id` | `adminService` | `/admin` | `infracciones`, `auditoria_*` | `admin.service.test.ts` | Implementada | Editar/anular |
| HU008 | N07 | SRV04 | CU10 | `GET /admin/:id/auditoria` | `adminService` | `/admin` | `auditoria_infracciones` | `admin.service.test.ts` | Implementada | Historial JSON |
| HU009 | N08 | SRV03 | CU11 | `GET /admin/:id/evidencias/zip` | `adminService` | `/admin` | `evidencias` | `evidencias-zip.service.test.ts` | Implementada | ZIP |
| HU010 | N09 | SRV13 | CU12 | `GET /admin/estadisticas` | `adminService` | `/admin/estadisticas` | `infracciones` | `estadisticas.test.ts` | Implementada | KPIs |
| HU011 | N10 | SRV07 | CU13 | `POST /semovi/infracciones` | `semoviService` | `/admin/semovi` | `infracciones` | `semovi.service.test.ts` | Implementada | Simulador |
| HU012 | N11 | SRV05 | CU15 | `POST /operaciones/grua/:id/iniciar-traslado` | `operacionesService` | `/grua` | `solicitudes_grua` | `operaciones.service.test.ts` | Implementada | Checklist |
| HU013 | N12 | SRV06 | CU16 | `GET /operaciones/corralones` | `operacionesService` | `/deposito`, `/grua` | `corralones` | `operaciones.service.test.ts` | Implementada | Capacidad |
| HU014 | N12 | SRV06 | CU17 | `POST /operaciones/deposito/ingresos` | `operacionesService` | `/deposito` | `ingresos_deposito` | `operaciones.service.test.ts` | Implementada | Folio ingreso |
| HU015 | N12 | SRV06 | CU18 | `POST .../deposito/:id/egreso` | `operacionesService` | `/deposito` | `ingresos_deposito` | `operaciones.service.test.ts` | Implementada | Egreso |
| HU016 | N13 | SRV13 | CU14 | `GET /semovi/estadisticas` | — | — *(API key)* | `infracciones` | `semovi.service.test.ts` | Backend sí; UI no | curl |
| HU017 | N14 | SRV08 | CU19 | `POST /finanzas/lineas-captura` | `finanzasService`, `ciudadanoService` | `/admin/finanzas`, `/ciudadano` | `lineas_captura` | `finanzas.service.test.ts` | Implementada | Línea demo |
| HU018 | N14, N15 | SRV08, SRV09 | CU20 | `GET /ciudadano/.../infracciones`, `POST .../pago-demo` | `ciudadanoService` | `/ciudadano`, `/pagos` | `lineas_captura` | `ciudadano.service.test.ts` | Implementada | Pago demo |
| HU019 | N16 | SRV10 | CU21–CU22 | `POST /quejas`, `PATCH /quejas/:id/estatus` | `quejasService` | `/quejas`, `/admin/quejas` | `quejas` | `quejas.service.test.ts` | Implementada | Queja + resolución |
| HU020 | N17 | SRV11 | CU23 | `GET .../notificaciones` | `ciudadanoService` | `/ciudadano` | `notificaciones_ciudadanas` | `notificaciones-ciudadanas.service.test.ts` | **Parcial** | Badge web |
| HU021 | N18 | SRV12 | CU24 | `POST /medio-ambiente/solicitudes` | `medioAmbienteService` | `/medio-ambiente` | `solicitudes_apoyo` | `medio-ambiente.service.test.ts` | Implementada | Solicitud GPS |

*Fuente: [05_matriz_trazabilidad.md](./05_matriz_trazabilidad.md)*

---

# 8. Gestión de riesgos

| ID | Descripción | Categoría | Prob. | Impacto | Nivel | Mitigación | Estado |
|----|-------------|-----------|-------|---------|-------|------------|--------|
| R01 | Pérdida evidencias filesystem Cloud Run | Técnico | Media | Alto | Alto | GCS en producción | Mitigado |
| R02 | Duplicidad sync offline | Funcional | Media | Medio | Medio | `offline_sync_id` idempotente | Mitigado |
| R03 | Pérdida cola IndexedDB | Operacional | Media | Alto | Alto | Sync al reconectar; UX | Residual |
| R04 | **Safari iOS offline limitado** | Técnico | Alta | Medio | Alto | Documentar; Chrome mobile demo | Aceptado |
| R05 | Exposición secretos en scripts | Seguridad | Baja | Crítico | Alto | Secret Manager | Residual |
| R06 | CORS permisivo | Seguridad | Alta | Medio | Medio | Whitelist en prod futuro | Pendiente |
| R07 | Abuso endpoints públicos | Seguridad | Media | Medio | Medio | `publicLimiter` 30/15 min | Mitigado parcial |
| R08 | XSS en quejas | Seguridad | Media | Medio | Medio | Validación; sin HTML | Residual |
| R09 | SEMOVI simulado API key | Integración | Alta | Bajo | Medio | Documentar demo | Aceptado |
| R10 | **Pago demo sin pasarela** | Funcional | Alta | Medio | Medio | Etiquetado explícito | Aceptado |
| R11 | **HU020 sin correo** | Funcional | Alta | Bajo | Bajo | Notificación web | Aceptado |
| R12 | Saturación corralones | Operacional | Media | Alto | Alto | Validación capacidad | Mitigado |
| R13 | Fallo geocoding Nominatim | Técnico | Media | Bajo | Bajo | Fallback dirección | Mitigado |
| R14 | Dependencia Cloud Run/SQL/GCS | Infra | Baja | Alto | Medio | Health check; rollback | Residual |
| R15 | Sesión expirada pre-sync | Operacional | Media | Medio | Medio | Re-login; cola persiste | Residual |
| R16 | Sin pruebas E2E | Calidad | Alta | Medio | Medio | 252 tests unitarios + manual | Residual |
| R17 | Datos demo no representativos | Metodológico | Alta | Bajo | Bajo | Scripts demo; disclaimer | Aceptado |

*Detalle: [06_matriz_riesgos.md](./06_matriz_riesgos.md)*

---

# 9. Reporte de seguimiento

| Fase | Entregables | HUs | Estado |
|------|-------------|-----|--------|
| 1 | Análisis HU001–HU021 | Todas | Completado |
| 2 | Backend base + schema | — | Completado |
| 3 | Autenticación JWT/RBAC | HU002 | Completado |
| 4 | Captura + evidencias + offline | HU001 | Completado |
| 5 | Admin, auditoría, ZIP, stats | HU006–HU010 | Completado |
| 6 | Grúas y depósitos | HU003–HU004, HU012–HU015 | Completado |
| 7 | SEMOVI | HU011, HU016 | Completado |
| 8 | Finanzas demo + portal | HU017, HU018 | Completado |
| 9 | Quejas + notificaciones web | HU019, HU020 parcial | Completado |
| 10 | GCS, Cloud Run, Firebase, tests | Todas | Completado |

**Bloqueos resueltos:** filesystem efímero → GCS; HU020 email → web only; Safari iOS → documentado; SEMOVI/Finanzas → simulación.

**Estado final:** Backend operativo · Frontend Firebase · 252/252 tests · 20 HUs completas + HU020 parcial.

*Bitácora completa: [07_reporte_seguimiento.md](./07_reporte_seguimiento.md)*

---

# 10. Arquitectura técnica

## Modelo general

Cliente-servidor desacoplado: **SPA React** (Firebase Hosting) ↔ **API REST Express** (Cloud Run) ↔ **PostgreSQL** + **GCS** + **IndexedDB** (offline cliente).

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind, IndexedDB |
| Backend | Node.js 20, Express 5, Drizzle ORM, Zod, Vitest |
| Infra | Cloud Run, Cloud SQL, GCS, Secret Manager, Firebase Hosting |
| Seguridad | JWT, bcrypt, Helmet, CORS, rate-limit, API key SEMOVI |

## Capas lógicas (referencia)

1. **Adquisición:** captura campo, portal ciudadano, SEMOVI, geocoding
2. **Integración:** Express controllers → services → validación Zod
3. **Repositorio:** Cloud SQL, GCS, IndexedDB, Secret Manager
4. **Analítica:** KPIs admin, stats SEMOVI API, auditoría
5. **Presentación:** dashboards por rol RBAC (`ProtectedRoute`)

## Frontend (resumen auditoría)

- **15 rutas** en `App.tsx`; **12 servicios HTTP** `fetch`
- Storage: `localStorage` (JWT), IndexedDB `scc_offline_db` / store `infracciones_pendientes`
- Auto-sync offline en evento `online` desde `DashboardPage`
- **Limitación:** Safari iOS offline inconsistente; validado en Chrome mobile

## Backend

Clean Architecture: Routes → Controllers → Services → Drizzle. Respuestas `{ success, data }` / `{ success: false, code, error }`.

## Diagramas

| Diagrama | Archivo |
|----------|---------|
| Arquitectura de referencia (5 capas) | [diagramas/diagrama_arquitectura.md](./diagramas/diagrama_arquitectura.md) |
| Contexto | [diagramas/diagrama_contexto.md](./diagramas/diagrama_contexto.md) |
| Componentes | [diagramas/diagrama_componentes.md](./diagramas/diagrama_componentes.md) |
| Despliegue | [diagramas/diagrama_despliegue.md](./diagramas/diagrama_despliegue.md) |
| Casos de uso | [diagramas/diagrama_casos_de_uso.md](./diagramas/diagrama_casos_de_uso.md) |
| ER | [diagramas/diagrama_entidad_relacion.md](./diagramas/diagrama_entidad_relacion.md) |
| Flujos (captura, grúa, ciudadano, SEMOVI, MA, notificaciones) | [diagramas/README_DIAGRAMAS.md](./diagramas/README_DIAGRAMAS.md) |

*Detalle: [08_arquitectura_tecnica.md](./08_arquitectura_tecnica.md) · [18_auditoria_frontend.md](./18_auditoria_frontend.md)*

---

# 11. Modelo de datos

## Entidades principales (PostgreSQL)

| Entidad | Propósito | HUs |
|---------|-----------|-----|
| `usuarios` | Credenciales, roles, `device_id`, sesión | HU002 |
| `infracciones` | Registro central; estatus; `offline_sync_id` | HU001–HU018 |
| `evidencias` | URLs fotos (disk/GCS) | HU001, HU009 |
| `auditoria_infracciones` | Trazabilidad cambios admin | HU007, HU008 |
| `solicitudes_grua` | Cola grúa, prioridad, recordatorio | HU003, HU004 |
| `corralones` | Capacidad depósitos | HU013 |
| `ingresos_deposito` | Ingreso/egreso, folio único | HU014, HU015 |
| `quejas` | Quejas ciudadanas | HU019 |
| `solicitudes_apoyo` | Medio ambiente ↔ tránsito | HU005, HU021 |
| `lineas_captura` | Líneas y pagos **demo** | HU017, HU018 |
| `notificaciones_ciudadanas` | Avisos web por placa | HU020 |

## Enums clave

- `infraccion_status`: registrada → esperando_grua → en_traslado → en_deposito → pagada / anulada
- `role`: transito, admin_scc, operador_grua, encargado_deposito, medio_ambiente

## Limitaciones del modelo

Sin tabla vehículos/ciudadanos con email · coordenadas como `text` (no PostGIS) · pagos en `lineas_captura` sin historial bancario.

*Diagrama ER: [diagramas/diagrama_entidad_relacion.md](./diagramas/diagrama_entidad_relacion.md) · Detalle: [09_modelo_datos.md](./09_modelo_datos.md)*

---

# 12. API endpoints

**Base URL:** `https://scc-backend-878420104051.us-central1.run.app/api`

## Health / docs

| Método | Ruta | Auth | Propósito |
|--------|------|------|-----------|
| GET | `/health` | Público | Healthcheck |
| GET | `/api-docs` | Público | Swagger UI |

## Auth (`/api/auth`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/login` | Público + rate limit | HU002 |
| POST | `/logout` | JWT | HU002 |
| POST | `/cambiar-password` | JWT | HU002 |
| POST | `/update-password` | JWT | HU002 |

## Infracciones (`/api/infracciones`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| GET | `/` | JWT | HU001 |
| POST | `/sync` | JWT | HU001 |
| POST | `/:id/evidencias` | JWT multipart | HU001 |
| POST | `/:id/solicitar-grua` | JWT transito | HU003 |

## Grúas (`/api/gruas`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/solicitar` | JWT | HU003 |
| GET | `/:id/estado` | JWT | HU004 |
| POST | `/:id/recordatorio` | JWT | HU004 |

## Operaciones (`/api/operaciones`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| GET | `/grua/pendientes` | JWT grúa | HU012 |
| GET | `/grua/activos` | JWT grúa | HU012 |
| POST | `/grua/:infraccion_id/iniciar-traslado` | JWT grúa | HU012 |
| GET | `/corralones` | JWT | HU013 |
| POST | `/deposito/ingresos` | JWT depósito | HU014 |
| POST | `/deposito/:ingreso_id/egreso` | JWT depósito | HU015 |

## Admin (`/api/admin`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| GET | `/` | JWT admin | HU006 |
| GET | `/estadisticas` | JWT admin | HU010 |
| PATCH | `/:id` | JWT admin | HU007 |
| GET | `/:id/auditoria` | JWT admin | HU008 |
| GET | `/:id/evidencias/zip` | JWT admin | HU009 |

## Medio ambiente (`/api/medio-ambiente`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/solicitudes` | JWT MA | HU021 |
| GET | `/solicitudes` | JWT | HU005, HU021 |
| POST | `/solicitudes/:id/atender` | JWT transito | HU005 |
| PATCH | `/solicitudes/:id/estatus` | JWT | HU005, HU021 |

## Quejas (`/api/quejas`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/` | Público + limiter | HU019 |
| GET | `/:id` | Público + limiter | HU019 |
| GET | `/` | JWT admin | HU019 |
| PATCH | `/:id/estatus` | JWT admin | HU019 |

## Finanzas (`/api/finanzas`) — demo

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/lineas-captura` | JWT admin | HU017 |
| GET | `/lineas-captura/:linea` | Público | HU017 |
| POST | `/lineas-captura/:linea/simular-pago` | JWT admin | HU018 |

## Ciudadano (`/api/ciudadano`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| GET | `/vehiculos/:placa/infracciones` | Público | HU018, HU020 |
| GET | `/vehiculos/:placa/notificaciones` | Público | HU020 |
| POST | `/vehiculos/:placa/notificaciones/marcar-vistas` | Público | HU020 |
| POST | `/vehiculos/:placa/lineas-captura` | Público | HU017 |
| POST | `/lineas-captura/:linea/pago-demo` | Público | HU018 (**demo**) |

## SEMOVI (`/api/semovi`)

| Método | Ruta | Auth | HU |
|--------|------|------|-----|
| POST | `/infracciones` | API key | HU011 |
| GET | `/estadisticas` | API key | HU016 |

## Rate limits

| Limiter | Alcance | Límite |
|---------|---------|--------|
| global | API general | 100 / 15 min |
| auth | login | 10 / 15 min |
| public | ciudadano, quejas | 30 / 15 min |

*Referencia completa: [10_api_endpoints.md](./10_api_endpoints.md)*

---

# 13. Seguridad y privacidad

| Control | Implementación |
|---------|----------------|
| JWT | 8 h; claims `id`, `rol`, `device_id`, `requires_password_change` |
| Sesión única | `device_id` en BD debe coincidir con token |
| RBAC | `requireRoles` backend; `ProtectedRoute` frontend |
| bcrypt | 10 rondas; fortaleza ≥8 chars, mayúscula, especial |
| API key SEMOVI | Header `x-api-key`; Secret Manager en prod |
| Rate limiting | Por capas (global, auth, public) |
| Helmet | Headers HTTP seguros |
| CORS | Permisivo en demo ETS — restringir en prod |
| Portal ciudadano | Folio público (8 chars); sin UUID expuesto |
| Privacidad | Sin email ciudadano; consulta por placa sin verificación identidad |

*Detalle: [14_seguridad_privacidad.md](./14_seguridad_privacidad.md)*

---

# 14. Plan de pruebas

## Estrategia

1. **252 tests Vitest** (backend services)
2. **Pruebas manuales** por rol y ruta frontend
3. **API** vía Swagger/curl
4. **Offline** Chrome mobile (Safari iOS limitado)
5. **Post-deploy** health + CORS + deep links Firebase

**Limitación:** sin suite E2E automatizada; sin tests unitarios frontend.

## Métricas backend

| Métrica | Valor |
|---------|-------|
| Archivos test | 17 |
| Tests | **252 passing** |
| Comando | `npm test` en `scc-backend` |

## Pruebas por rol (manual)

| Rol | Placa demo | Rutas |
|-----|------------|-------|
| transito | TRANS-001 | `/dashboard`, `/apoyo` |
| admin_scc | ADMIN-001 | `/admin`, `/admin/estadisticas`, `/admin/finanzas`, `/admin/quejas`, `/admin/semovi` |
| operador_grua | GRUA-001 | `/grua` |
| encargado_deposito | DEPOSITO-001 | `/deposito` |
| medio_ambiente | AMB-001 | `/medio-ambiente` |
| ciudadano | — | `/ciudadano`, `/quejas`, `/pagos` |

## Build frontend

```bash
cd scc-frontend && npm run build
```

Resultado esperado: carpeta `dist/` sin errores.

*Detalle: [11_plan_pruebas.md](./11_plan_pruebas.md)*

---

# 15. Despliegue

## Arquitectura

```
Backend:  ./deploy.sh → Cloud Run (scc-backend-ets) + Cloud SQL + Secret Manager
Frontend: npm run build → firebase deploy (scc-frontend-ets) → dist/
Evidencias prod: GCS (EVIDENCE_STORAGE_DRIVER=gcs)
```

## Backend — Cloud Run

| Parámetro | Valor |
|-----------|-------|
| Servicio | `scc-backend` |
| Región | `us-central1` |
| Proyecto GCP | `scc-backend-ets` |
| Cloud SQL | `scc-backend-ets:us-central1:scc-postgres` |
| Puerto | 8080 |

## Frontend — Firebase

| Parámetro | Valor |
|-----------|-------|
| Proyecto | **`scc-frontend-ets`** |
| URL | https://scc-frontend-ets.web.app |
| Public | `dist/` |
| SPA rewrite | `** → /index.html` |
| API build | `VITE_API_URL` → Cloud Run |

```bash
cd scc-frontend
npm run build
firebase use scc-frontend-ets
firebase deploy --only hosting
```

## Scripts útiles (backend local/nuevo entorno)

```bash
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
```

*Detalle: [13_despliegue.md](./13_despliegue.md)*

---

# 16. Manual de demostración

## URLs

| Recurso | URL |
|---------|-----|
| Frontend | https://scc-frontend-ets.web.app |
| Swagger | https://scc-backend-878420104051.us-central1.run.app/api-docs |

## Usuarios demo (placas)

| Placa | Rol |
|-------|-----|
| TRANS-001 | transito |
| ADMIN-001 | admin_scc |
| GRUA-001 | operador_grua |
| DEPOSITO-001 | encargado_deposito |
| AMB-001 | medio_ambiente |

**Contraseñas:** consultar credenciales demo autorizadas (no documentar en entrega pública).

## Checklist demo 10 minutos

1. **Tránsito:** login → captura placa `DEMO01` → offline Chrome → sync → solicitar grúa
2. **Grúa:** pendientes → checklist → traslado activo
3. **Depósito:** ingreso corralón → egreso
4. **Admin:** filtros → auditoría → ZIP → estadísticas → finanzas → quejas → simulador SEMOVI
5. **Ciudadano:** `/ciudadano` placa → notificaciones → línea → **pago demo** → queja
6. **Medio ambiente:** solicitud GPS → tránsito acepta en `/apoyo`

*Detalle paso a paso: [12_manual_usuario_demo.md](./12_manual_usuario_demo.md)*

---

# 17. Limitaciones y trabajo futuro

## Limitaciones funcionales

| Limitación | Detalle |
|------------|---------|
| **HU020 correo** | Opcional en HU original; **no implementado** — sin email ciudadano en BD |
| **Pagos demo** | Sin pasarela bancaria ni Finanzas CDMX real |
| **SEMOVI simulado** | API key; simulador admin; sin cámaras reales |
| **HU016 sin UI** | Estadísticas solo API |
| **Sin login ciudadano** | Acceso por placa sin verificar identidad |
| **Sin padrón vehicular** | Placas texto libre |

## Limitaciones técnicas

| Limitación | Detalle |
|------------|---------|
| **Safari iOS offline** | IndexedDB/modo avión inconsistente; usar Chrome mobile en demo |
| Sin PWA/Service Worker | Solo cola IndexedDB |
| Sin WebSockets | Notificaciones pull |
| CORS permisivo | Demo ETS |
| Sin E2E automatizado | 252 tests unitarios backend |

## Trabajo futuro (resumen)

Corto plazo: email HU020, CORS restrictivo, E2E Playwright, secretos fuera de deploy.sh.

Mediano: pasarela real, SEMOVI prod, PWA, push FCM.

Largo: PostGIS, observabilidad Cloud Monitoring, cuentas por corralón.

*Detalle: [15_limitaciones_trabajo_futuro.md](./15_limitaciones_trabajo_futuro.md)*

---

# 18. Conclusiones

El SCC cumple el objetivo de plataforma integrada para gestión digital de infracciones, desplegada en **Cloud Run + Cloud SQL + GCS + Firebase Hosting**, con **252 pruebas unitarias** y documentación trazable.

**Cobertura HU:** 20 completas + HU020 parcial (web sí, correo no) = **95,2% funcional pleno** con crédito parcial en notificación web.

**Beneficios:** centralización auditable, KPIs admin, coordinación digital grúa/depósito/MA, portal ciudadano self-service.

**Aprendizajes clave:** almacenamiento externo obligatorio en serverless; idempotencia offline desde diseño; simular integraciones acelera demo; documentar limitaciones (Safari, email, pagos) es parte de la entrega académica.

El SCC ETS es un **MVP funcional demostrable** con hoja de ruta clara hacia producción.

*Detalle: [16_conclusiones.md](./16_conclusiones.md)*

---

# 19. Anexos y evidencias

## Checklist capturas (resumen)

| # | Evidencia | Ruta / contexto |
|---|-----------|-----------------|
| 1–4 | Login, dashboard, captura, **offline Chrome** | `/`, `/dashboard` |
| 5–8 | Portal placa, notificaciones, **pago demo**, queja | `/ciudadano`, `/quejas` |
| 9–16 | Admin quejas, grúa, depósito, auditoría, finanzas, SEMOVI, stats, ZIP | `/admin/*`, `/grua`, `/deposito` |
| 17–20 | Cloud Run, Firebase, tests 252, build frontend | Consola GCP / terminal |
| 21–26 | Diagramas exportados PNG | `docs-ets/diagramas/` |

**Reglas:** nomenclatura `ETS_SCC_<num>_<desc>.png`; **no capturar JWT, API keys ni contraseñas**.

## Documentos fuente (docs-ets)

| Archivo | Contenido |
|---------|-----------|
| 00_indice.md | Índice general |
| 01–18 | Secciones especializadas |
| diagramas/ | 12 diagramas Mermaid |
| EXPORTAR_A_WORD_PDF.md | Guía pandoc Word/PDF |

## Diagramas recomendados para anexos impresos

1. [diagrama_arquitectura.md](./diagramas/diagrama_arquitectura.md) — 5 capas
2. [diagrama_despliegue.md](./diagramas/diagrama_despliegue.md) — GCP + Firebase
3. [diagrama_casos_de_uso.md](./diagramas/diagrama_casos_de_uso.md) — CU01–CU25
4. [flujo_captura_infraccion.md](./diagramas/flujo_captura_infraccion.md) — offline
5. [diagrama_entidad_relacion.md](./diagramas/diagrama_entidad_relacion.md) — ER

*Checklist completo: [17_anexos_evidencias.md](./17_anexos_evidencias.md)*

---

*Documento consolidado ETS — Sistema Único de Infracciones CDMX — julio 2026.*

*Generado a partir de ingeniería inversa verificada. Sin secretos de infraestructura.*

*Para exportar: [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md)*
