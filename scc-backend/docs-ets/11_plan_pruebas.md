# Plan de pruebas

## 1. Estrategia de pruebas

La estrategia del proyecto SCC para ETS combina:

1. **Pruebas unitarias automatizadas** en la capa de servicios del backend (Vitest).
2. **Pruebas manuales funcionales** por rol en frontend desplegado.
3. **Pruebas de API** con curl/Postman/Swagger.
4. **Pruebas de despliegue** post Cloud Run y Firebase.
5. **Pruebas offline** en navegador móvil (Chrome preferido).
6. **Pruebas mobile** responsive en rutas críticas.

**Limitación explícita:** no existe suite E2E automatizada ni tests unitarios en `scc-frontend` (`package.json` sin Vitest/Jest).

> Checklist por ruta verificado en [18_auditoria_frontend.md](./18_auditoria_frontend.md).

---

## 2. Pruebas unitarias Vitest (backend)

| Métrica | Valor |
|---------|-------|
| Archivos de test | 17 |
| Tests totales | **252 passing** |
| Framework | Vitest 4.x |
| Comando | `npm test` en `scc-backend` |

**Archivos de prueba identificados:**

- `services/__tests__/`: admin, ciudadano, finanzas, gruas, infracciones, medio-ambiente, operaciones, quejas, semovi, evidencias-zip, notificaciones-ciudadanas, evidence-storage
- `utils/__tests__/`: estadisticas, distancia, evidencias-zip-reports
- `middlewares/__tests__/`: api-key.middleware
- `db/__tests__/`: demo-corralones

**Patrón:** inyección de doble `{ db }` en servicios para aislar lógica de negocio.

---

## 3. Pruebas manuales

Checklist general por despliegue/demo:

- [ ] Health `GET /health` → `{ status: ok }`
- [ ] Swagger `/api-docs` accesible
- [ ] Login cada rol → `ProtectedRoute` redirige al home correcto (vía `/dashboard` inicial)
- [ ] SEMOVI simulador `/admin/semovi` (HU011); HU016 stats vía curl/API key (sin UI)

---

## 4. Pruebas por rol

| Rol | Placa demo | Rutas / componentes | Servicios frontend |
|-----|------------|---------------------|-------------------|
| transito | TRANS-001 | `/dashboard` (`DashboardPage`), `/apoyo` | `infraccionesService`, `gruasService`, `offlineSyncService`, `medioAmbienteService` |
| admin_scc | ADMIN-001 | `/admin`, `/admin/estadisticas`, `/admin/finanzas`, `/admin/quejas`, `/admin/semovi` | `adminService`, `finanzasService`, `quejasService`, `semoviService` |
| operador_grua | GRUA-001 | `/grua` | `operacionesService` |
| encargado_deposito | DEPOSITO-001 | `/deposito` | `operacionesService` |
| medio_ambiente | AMB-001 | `/medio-ambiente` | `medioAmbienteService` |
| ciudadano | — | `/ciudadano`, `/quejas`, `/pagos` | `ciudadanoService`, `quejasService`, `finanzasService` |

---

## 4.1 Pruebas manuales frontend por ruta

| Ruta | Qué validar | Evidencia |
|------|-------------|-----------|
| `/` | Login, error credenciales, link portal | Captura login móvil |
| `/cambiar-password` | Reglas password, flash post-logout | Captura HU002 |
| `/dashboard` | Captura, alertas, grúa, offline banner, sync | Captura + offline Chrome |
| `/admin` | Filtros, panel, edición, auditoría, ZIP | Captura admin detalle |
| `/admin/estadisticas` | KPIs con filtro fecha | Captura gráficas |
| `/admin/finanzas` | Líneas, pagos, simular pago admin | Captura finanzas |
| `/admin/quejas` | Listado, cambio estatus, respuesta | Captura admin quejas |
| `/admin/semovi` | Registro infracción simulada | Captura SEMOVI |
| `/grua` | Pendientes, checklist, traslados activos | Captura grúa |
| `/deposito` | Corralones, ingreso, egreso | Captura depósito |
| `/medio-ambiente` | Solicitud GPS | Captura MA |
| `/apoyo` | Aceptar apoyo tránsito | Captura apoyo |
| `/ciudadano` | Placa, notificaciones, línea, pago demo | Captura portal |
| `/pagos` | Consulta línea pública | Captura pagos |
| `/quejas` | Crear y consultar queja | Captura queja |

---

## 5. Pruebas API con curl (ejemplos sin secretos)

```bash
# Health
curl -s https://scc-backend-878420104051.us-central1.run.app/health

# Login (sustituir credenciales demo autorizadas)
curl -s -X POST https://scc-backend-878420104051.us-central1.run.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"placa_empleado":"TRANS-001","password":"<CREDENCIAL_DEMO>"}'

# Consulta ciudadano pública
curl -s "https://scc-backend-878420104051.us-central1.run.app/api/ciudadano/vehiculos/ABC123/infracciones"

# SEMOVI (sustituir API key autorizada)
curl -s -X POST https://scc-backend-878420104051.us-central1.run.app/api/semovi/infracciones \
  -H "Content-Type: application/json" \
  -H "x-api-key: <SEMOVI_API_KEY_AUTORIZADA>" \
  -d '{"placa_vehiculo":"XYZ999","motivo":"Exceso velocidad","latitud":"19.43","longitud":"-99.13","camara_id":"CAM-001","capturada_en":"2026-07-08T12:00:00.000Z"}'
```

---

## 6. Pruebas de despliegue

| Verificación | Criterio |
|--------------|----------|
| Cloud Run responde | `/health` 200 |
| Cloud SQL conectado | Login exitoso |
| GCS evidencias | Upload post-captura persiste tras redeploy |
| Firebase Hosting | SPA carga, rutas deep-link funcionan |
| VITE_API_URL | Frontend apunta a Cloud Run |

---

## 7. Pruebas offline

1. Login tránsito en Chrome móvil.
2. Activar modo avión.
3. Capturar infracción con foto.
4. Verificar entrada en cola local (UI/indicador).
5. Desactivar avión; confirmar sync y evidencia en admin.

**Nota Safari iOS:** puede presentar limitaciones con IndexedDB offline; documentar como limitación, no como falla bloqueante del sistema.

---

## 8. Pruebas mobile

- Viewport responsive en dashboard tránsito.
- Captura de foto desde cámara del dispositivo.
- Portal ciudadano `/ciudadano` usable en pantalla pequeña.
- Login y navegación por rol.

---

## 9. Checklist de aceptación por HU

| HU | Criterio verificado | Método |
|----|---------------------|--------|
| HU001 | Sync idempotente + alertas | Unit + manual offline |
| HU002 | Sesión única + cambio password | Manual |
| HU003 | Solicitud grúa priorizada | Unit + manual |
| HU004 | Recordatorio temporal | Manual (env demo 1-2 min) |
| HU005 | Aceptar apoyo tránsito | Manual |
| HU006 | Filtros AND admin | Unit + manual |
| HU007 | Edición placa ≤3 chars | Unit |
| HU008 | Auditoría visible | Manual |
| HU009 | ZIP descargable | Unit + manual |
| HU010 | Gráficas estadísticas | Unit + manual |
| HU011 | POST SEMOVI idempotente | Unit + simulador |
| HU012 | Checklist traslado | Unit + manual |
| HU013 | Capacidad corralones | Unit + manual |
| HU014 | Folio ingreso único | Unit + manual |
| HU015 | Egreso decrementa ocupación | Unit + manual |
| HU016 | Stats SEMOVI API key | Unit |
| HU017 | Línea captura idempotente | Unit + manual |
| HU018 | Portal + pago demo | Unit + manual |
| HU019 | Queja + resolución | Unit + manual |
| HU020 | Notificación web (sin email) | Unit + manual |
| HU021 | Solicitud medio ambiente | Unit + manual |

---

## 10. Resultado global detectado

| Componente | Resultado |
|------------|-----------|
| Backend tests | **252 tests passing** (Vitest, auditoría 2026-07-08) |
| Frontend build | **Exitoso** — `npm run build` en `scc-frontend` (Vite → `dist/`, verificado) |
| Frontend tests | **No implementados** (sin script `test` en frontend) |
| E2E automatizado | **No implementado** |

---

## 11. Prueba offline (Chrome móvil)

1. Login `TRANS-001` en `https://scc-frontend-ets.web.app/dashboard`.
2. Activar modo avión; capturar infracción con foto en `/dashboard`.
3. Verificar banner offline y contador cola IndexedDB.
4. Desactivar avión; confirmar auto-sync o botón «Sincronizar».
5. Validar infracción en `/admin` (login admin).

**Safari iOS:** documentar como limitación conocida; no usar como criterio bloqueante de aceptación.

---

## 12. Limitaciones de pruebas

- Sin pruebas de carga/stress.
- Sin pruebas de penetración formales.
- Sin CI/CD documentado con pipeline automático *(Supuesto)*.
- Pagos y SEMOVI son simulaciones — pruebas validan flujo demo, no integración real.
