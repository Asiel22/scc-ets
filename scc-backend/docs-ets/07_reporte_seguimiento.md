# Reporte de seguimiento del proyecto

Bitácora de avance reconstruida a partir del historial de desarrollo documentado en `docs/CONTEXTO_PROYECTO.md`, commits funcionales y estado final del código.

---

## Fase 1: Análisis y definición de HUs

**Periodo estimado:** Inicio del proyecto ETS  
**Entregables:** Documento de 21 historias de usuario (`docs/historias_de_usuario.md`), identificación de actores y servicios SRV01–SRV13.

**Avance:** Completado. HU001–HU021 definidas con criterios de aceptación y trazabilidad a servicios.

**Bloqueos:** Ninguno registrado.

---

## Fase 2: Backend base y modelo de datos

**Entregables:** Proyecto Node.js + TypeScript + Express; Drizzle ORM; schema PostgreSQL; seed inicial; Docker multi-stage.

**Avance:** Completado. Tablas base: `usuarios`, `infracciones`, `evidencias`, `auditoria_infracciones`. Enums de estatus. Scripts `db:push`, `db:seed`.

**Decisiones técnicas:** UUIDs con `gen_random_uuid()`; snake_case en BD/JSON; CommonJS con imports `.js`.

---

## Fase 3: Autenticación y roles

**Entregables:** JWT 8 h, bcrypt, sesión única por `device_id`, RBAC, rate limit auth.

**Avance:** Completado (HU002). Middleware `authMiddleware`, `requireRoles`, cambio de contraseña obligatorio.

**Correcciones:** Enriquecimiento del payload JWT con `rol` y `requires_password_change` para el frontend.

---

## Fase 4: Captura de infracciones y evidencias

**Entregables:** Sync offline idempotente, upload evidencias, geocoding, alertas vehiculares, frontend IndexedDB.

**Avance:** Completado (HU001). Columna `direccion_formateada`; motor de alertas por conteo real de infracciones previas.

**Bloqueos resueltos:** Bug de alertas que dejaban de disparar tras la tercera infracción — corregido a regla `>= 3`.

---

## Fase 5: Administración, edición y auditoría

**Entregables:** Búsqueda admin paginada, edición Levenshtein, auditoría transaccional, ZIP evidencias, estadísticas KPI.

**Avance:** Completado (HU006–HU010). Servicio `evidencias-zip` con JSZip. Dashboard estadísticas frontend.

---

## Fase 6: Grúas y depósitos

**Entregables:** Solicitud/priorización grúa, recordatorio HU004, operaciones grúa con checklist, corralones, ingreso/egreso.

**Avance:** Completado (HU003, HU004, HU012–HU015). Tablas `solicitudes_grua`, `corralones`, `ingresos_deposito`. Script `db:demo-corralones`.

**Decisiones:** Egreso marca infracción como `pagada` (no existe estado intermedio "fuera de depósito").

---

## Fase 7: SEMOVI

**Entregables:** API key middleware, recepción infracciones automáticas, estadísticas agregadas, simulador admin.

**Avance:** Completado (HU011, HU016). Usuario sistema `SISTEMA-SEMOVI` con ID fijo.

---

## Fase 8: Finanzas, pagos y portal ciudadano

**Entregables:** Tabla `lineas_captura`, generación idempotente, pago demo, portal por placa con `folio_ciudadano`.

**Avance:** Completado (HU017, HU018). Endpoints públicos rate-limited en `/api/ciudadano` y `/api/finanzas`.

**Decisiones:** No integración bancaria real; endpoints explícitamente "demo".

---

## Fase 9: Quejas y notificaciones

**Entregables:** Módulo quejas (general e infracción), admin resolución, notificaciones web `notificaciones_ciudadanas`.

**Avance:** Completado parcial HU020 — web sí, email no (HU019 completa).

**Bloqueos:** HU020 correo no implementado por ausencia de email en modelo de datos — documentado como fuera de alcance.

---

## Fase 10: Offline, despliegue y estabilización

**Entregables:** GCS para evidencias, Cloud Run deploy, Firebase Hosting, usuarios demo, 252 tests Vitest.

**Avance:** Completado. Frontend offline con IndexedDB; backend en Cloud Run; evidencias GCS en producción.

**Correcciones relevantes:**
- Migración almacenamiento disk → GCS con `EVIDENCE_STORAGE_DRIVER`.
- Variables HU004 acortadas en demo Cloud Run (1 y 2 min) para facilitar exposición.
- Suite de tests ampliada de 13 a 252 tests.

---

## Bloqueos consolidados

| Bloqueo | Resolución |
|---------|------------|
| Filesystem efímero Cloud Run | GCS para evidencias |
| HU020 sin email ciudadano | Notificación web únicamente |
| Safari iOS offline limitado | Documentado como limitación, no bloqueante |
| SEMOVI/Finanzas sin sistemas reales | Simulación con API key y pagos demo |

---

## Decisiones técnicas clave

1. **Clean Architecture** estricta: controllers sin lógica de negocio.
2. **Idempotencia** en sync offline y SEMOVI.
3. **Folio ciudadano** en lugar de UUID en portal público.
4. **Secret Manager** para JWT y SEMOVI_API_KEY en Cloud Run.
5. **Swagger** en `/api-docs` para documentación viva.

---

## Estado final

| Componente | Estado |
|------------|--------|
| Backend API | Operativo (Cloud Run) |
| Frontend SPA | Desplegado (Firebase Hosting) |
| Base de datos | Cloud SQL PostgreSQL |
| Evidencias | Cloud Storage (prod) |
| Tests backend | 252/252 passing |
| HUs | 20 completas + 1 parcial (HU020 email) |

---

## Lecciones aprendidas

1. La idempotencia en sync offline es indispensable para redes inestables.
2. Separar almacenamiento de evidencias del contenedor evita pérdida de datos en serverless.
3. Simular integraciones (SEMOVI, Finanzas) permite demo end-to-end sin dependencias externas.
4. Las pruebas unitarias en servicios con inyección de `db` aceleran regresiones sin E2E.
5. Documentar limitaciones de navegador (Safari iOS) evita falsas expectativas en evaluación.
