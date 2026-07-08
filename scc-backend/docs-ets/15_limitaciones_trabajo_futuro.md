# Limitaciones y trabajo futuro

## Limitaciones conocidas del sistema actual

### Funcionales

| Limitación | Detalle |
|------------|---------|
| **HU020 — Correo no implementado** | No existe campo email ciudadano en BD ni padrón vehicular. Solo notificación web en portal por placa. |
| **Pago real no integrado** | Líneas de captura y pagos son simulación (`pago-demo`, `simular-pago`). Sin pasarela bancaria ni conexión con Secretaría de Finanzas CDMX. |
| **SEMOVI simulado** | Integración vía API key estática y simulador admin; no conexión a infraestructura real de cámaras SEMOVI. |
| **HU016 sin pantalla frontend** | Estadísticas SEMOVI solo vía API (`GET /semovi/estadisticas`); simulador `/admin/semovi` es HU011 |
| **API key en SPA** | Simulador SEMOVI embebe key demo en `semoviService.ts` (riesgo si se reutiliza en prod) |
| **Sin login ciudadano** | Acceso público por placa sin verificación de identidad (cualquiera con la placa puede consultar). |
| **Sin padrón vehicular** | No hay validación contra REPUVE o padrones oficiales; placas son texto libre. |
| **Geocoding externo** | Dependencia de Nominatim (OpenStreetMap) con límites de uso; fallback genérico si falla. |

### Técnicas

| Limitación | Detalle |
|------------|---------|
| **Offline sin Service Worker/PWA** | Cola IndexedDB en frontend; no hay instalación PWA ni cache de assets para offline completo. |
| **Safari iOS offline** | IndexedDB y modo avión pueden comportarse de forma inconsistente; limitación documentada, no falla bloqueante del diseño. |
| **Sin WebSockets/push real** | Notificaciones son consulta pull; no hay push nativo ni SSE. |
| **CORS permisivo** | `cors()` abierto en backend demo. |
| **Sin pruebas E2E** | 252 tests unitarios backend; flujos completos validados manualmente. |
| **Datos demo** | Usuarios y corralones de demostración; no datos operativos reales. |

### Operativas

| Limitación | Detalle |
|------------|---------|
| **Egreso → estatus `pagada`** | No existe enum intermedio "fuera de depósito"; egreso marca infracción pagada. |
| **Dos flujos solicitud grúa** | Coexisten endpoints de simulación inmediata y persistencia en cola. |
| **Credenciales en deploy.sh** | Riesgo de exposición si el script contiene DATABASE_URL con password *(revisar repo)*. |

---

## Trabajo futuro recomendado

### Corto plazo

1. **Email HU020:** agregar email opcional en consulta ciudadana o integración padron; servicio SMTP/ SendGrid.
2. **CORS restrictivo:** whitelist dominios Firebase y admin interno.
3. **E2E tests:** Playwright para flujos tránsito → admin → ciudadano.
4. **Externalizar secretos deploy:** eliminar passwords del script shell.

### Mediano plazo

5. **Pasarela de pago real:** integración con Finanzas CDMX o proveedor autorizado.
6. **SEMOVI producción:** mTLS, rotación de keys, cola de eventos.
7. **PWA + Service Worker:** sync en background y cache de UI para agentes.
8. **Push notifications:** Firebase Cloud Messaging para ciudadanos registrados.

### Largo plazo

9. **Grúas por zona:** asignación geográfica avanzada con zonas operativas.
10. **Cuentas por corralón:** encargados scoped a su corralón específico.
11. **Historial avanzado por placa:** timeline unificado infracciones, pagos, quejas, depósito.
12. **PostGIS:** consultas geoespaciales nativas para zonas y corralones.
13. **Observabilidad:** dashboards Cloud Monitoring, alertas SLA grúa.

---

## HU020 — Aclaración formal

La historia de usuario HU020 especifica:

> *"Envía un correo de notificación a la dirección registrada. (opcional a realizar)"*

**Decisión de proyecto:** implementar únicamente la **notificación web** por no contar con email ciudadano registrado. Esta decisión está alineada con la opcionalidad del criterio de aceptación y se documenta explícitamente en toda la entrega ETS.
