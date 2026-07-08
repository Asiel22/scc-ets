# Manual de usuario — Demostración ETS

Guía paso a paso para demostrar el Sistema Único de Infracciones CDMX (SCC) en exposición académica.

---

## URLs de acceso

| Recurso | URL |
|---------|-----|
| **Frontend (Firebase)** | https://scc-frontend-ets.web.app |
| **Frontend alterno** | https://scc-frontend-ets.firebaseapp.com |
| **Backend API** | https://scc-backend-878420104051.us-central1.run.app/api |
| **Swagger** | https://scc-backend-878420104051.us-central1.run.app/api-docs |
| **Health** | https://scc-backend-878420104051.us-central1.run.app/health |

*(Verificar URL exacta de Firebase en la salida de `firebase deploy`.)*

---

## Usuarios demo por rol

Ejecutar en backend (si es entorno nuevo): `npm run db:demo-users`

| Placa empleado | Rol | Uso en demo |
|----------------|-----|-------------|
| TRANS-001 | transito | Captura, offline, grúa |
| ADMIN-001 | admin_scc | Supervisión, stats, finanzas, quejas |
| GRUA-001 | operador_grua | Traslados |
| DEPOSITO-001 | encargado_deposito | Corralones, ingreso/egreso |
| AMB-001 | medio_ambiente | Solicitud apoyo |
| SISTEMA-SEMOVI | admin_scc (sistema) | Solo integración API — sin login humano |

**Contraseñas:** consultar credenciales demo autorizadas proporcionadas por el equipo/docente. No publicar contraseñas en documentación de entrega.

---

## Flujo tránsito (≈3 min)

| Paso | Ruta | Rol | Usuario | Acción | Evidencia en pantalla |
|------|------|-----|---------|--------|----------------------|
| 1 | `/` | transito | TRANS-001 | Login | Formulario placa/contraseña |
| 2 | `/dashboard` | transito | TRANS-001 | Captura placa `DEMO01`, motivo, foto, GPS | Alertas vehículo (si aplican) |
| 3 | `/dashboard` | transito | TRANS-001 | Modo avión → capturar → desactivar avión | Banner offline + sync exitoso |
| 4 | `/dashboard` | transito | TRANS-001 | Solicitar grúa | Prioridad/cola |
| 5 | `/dashboard` | transito | TRANS-001 | Activar recordatorio (si retraso) | Temporizador activo |

> Tras login, roles no-tránsito son redirigidos por `ProtectedRoute` desde `/dashboard` a su home.

---

## Flujo admin (≈3 min)

| Paso | Ruta | Rol | Acción | Evidencia |
|------|------|-----|--------|-----------|
| 1 | `/` → `/admin` | admin_scc | Login ADMIN-001 | Listado infracciones |
| 2 | `/admin` | admin_scc | Filtro placa `DEMO01`, abrir detalle | Evidencia foto, mapa |
| 3 | `/admin` | admin_scc | Editar placa menor / ver auditoría | Historial cambios |
| 4 | `/admin` | admin_scc | Descargar ZIP evidencias | Archivo `.zip` |
| 5 | `/admin/estadisticas` | admin_scc | KPIs con rango fechas | Gráficas |
| 6 | `/admin/finanzas` | admin_scc | Generar línea / listar pagos | Línea SCC-… |
| 7 | `/admin/quejas` | admin_scc | Resolver queja pendiente | Respuesta admin |
| 8 | `/admin/semovi` | admin_scc | Simular infracción cámara | Folio + idempotencia |

---

## Flujo grúa (≈2 min)

| Paso | Ruta | Rol | Acción | Evidencia |
|------|------|-----|--------|-----------|
| 1 | `/grua` | GRUA-001 | Ver pendientes | Lista con placa/motivo |
| 2 | `/grua` | GRUA-001 | Checklist + iniciar traslado | Traslado en «activos» |

---

## Flujo depósito (≈2 min)

| Paso | Ruta | Rol | Acción | Evidencia |
|------|------|-----|--------|-----------|
| 1 | `/deposito` | DEPOSITO-001 | Consultar corralones | Capacidad disponible |
| 2 | `/deposito` | DEPOSITO-001 | Registrar ingreso | Folio único |
| 3 | `/deposito` | DEPOSITO-001 | Registrar egreso | Ingreso cerrado |

---

## Flujo medio ambiente + tránsito apoyo (≈2 min)

| Paso | Ruta | Rol | Acción |
|------|------|-----|--------|
| 1 | `/medio-ambiente` | AMB-001 | Enviar solicitud apoyo (GPS) |
| 2 | `/apoyo` | TRANS-001 | Aceptar y completar apoyo |

---

## Flujo ciudadano (≈2 min)

| Paso | Ruta | Acción | Evidencia |
|------|------|--------|-----------|
| 1 | `/ciudadano` | Consultar placa `DEMO01` | Listado + badge notificaciones |
| 2 | `/ciudadano` | Generar línea de captura | Código SCC-… |
| 3 | `/ciudadano` | Pago demo (modal) | Línea pagada |
| 4 | `/ciudadano` o `/quejas` | Crear/consultar queja | ID seguimiento |
| 5 | `/pagos` | Consultar línea por código | Detalle público |

---

## Flujo SEMOVI

- **HU011 (UI):** `/admin/semovi` — formulario simulador (`semoviService`).
- **HU016 (API):** sin pantalla; usar `GET /api/semovi/estadisticas` con `x-api-key` (curl/Postman).

---

## Flujo evidencias

1. Captura tránsito con foto → evidencia visible en admin detalle.
2. Admin descarga ZIP → verificar carpeta `evidencias/` con fotos.
3. *(Técnico)* Verificar en GCS bucket si prod usa `EVIDENCE_STORAGE_DRIVER=gcs`.

---

## Notas para exposición

- Aclarar que **pagos son demo** y **SEMOVI es simulado** con API key.
- **HU020:** solo notificación web; **no hay correo electrónico**.
- **Safari iOS offline:** mencionar como limitación conocida; preferir Chrome para demo offline.
- Tener placa de prueba consistente entre tránsito y portal ciudadano.
- En Cloud Run demo, recordatorio grúa puede estar en 1–2 minutos (variables HU004).

---

## Checklist demo 10 minutos

| Min | Actividad |
|-----|-----------|
| 0–1 | Login tránsito + captura infracción con foto |
| 1–2 | Solicitar grúa |
| 2–3 | Login grúa + iniciar traslado |
| 3–4 | Login depósito + ingreso |
| 4–5 | Portal ciudadano: consulta placa + notificación |
| 5–6 | Línea captura + pago demo |
| 6–7 | Queja ciudadana |
| 7–8 | Login admin: detalle, ZIP, estadísticas |
| 8–9 | Admin resuelve queja + finanzas |
| 9–10 | Simulador SEMOVI + cierre / preguntas |

---

## Preparación previa recomendada

```bash
# Backend local o remoto — solo si el evaluador lo autoriza
cd scc-backend
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
```

**No ejecutar en entorno de producción compartido sin autorización.**
