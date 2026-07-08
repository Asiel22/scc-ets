# Anexos — Checklist de evidencias

Lista de capturas de pantalla, logs y artefactos recomendados para anexar al reporte ETS impreso o portafolio digital.

## Instrucciones

- Formato sugerido: PNG o PDF por captura, nomenclatura `ETS_SCC_<numero>_<descripcion>.png`.
- Incluir fecha visible cuando sea posible.
- **No capturar secretos:** ocultar tokens JWT completos, API keys, passwords y DATABASE_URL.

---

## Checklist de evidencias

| # | Evidencia | Descripción | Archivo sugerido |
|---|-----------|-------------|------------------|
| 1 | Login móvil | `/` — formulario + redirect por rol | `01_login_mobile.png` |
| 2 | Dashboard tránsito | `/dashboard` — captura y alertas | `02_dashboard_transito.png` |
| 3 | Infracción registrada | `/dashboard` — success + folio | `03_captura_ok.png` |
| 4 | Offline Chrome móvil | `/dashboard` — banner + cola + sync | `04_offline_chrome.png` |
| 5 | Portal ciudadano placa | `/ciudadano` — consulta `DEMO01` | `05_portal_placa.png` |
| 6 | Notificaciones HU020 | `/ciudadano` — panel notificaciones | `06_notificaciones_web.png` |
| 7 | Pago demo | `/ciudadano` — modal pago demo | `07_pago_demo_modal.png` |
| 8 | Queja ciudadana | `/quejas` o `/ciudadano` | `08_queja_ciudadana.png` |
| 9 | Admin quejas | `/admin/quejas` — resolución | `09_admin_quejas.png` |
| 10 | Grúa traslados activos | `/grua` — pendientes + activos | `10_grua_activos.png` |
| 11 | Depósito egreso | `/deposito` — ingreso y egreso | `11_deposito_egreso.png` |
| 12 | Admin auditoría | `/admin` — pestaña auditoría | `12_admin_auditoria.png` |
| 13 | Admin finanzas | `/admin/finanzas` | `13_admin_finanzas.png` |
| 14 | SEMOVI simulador | `/admin/semovi` (HU011) | `14_semovi_simulator.png` |
| 15 | Estadísticas admin | `/admin/estadisticas` | `15_stats_admin.png` |
| 16 | ZIP evidencias | `/admin` — descarga ZIP | `16_zip_evidencias.png` |
| 17 | Cloud Run | Consola GCP backend | `17_cloud_run.png` |
| 18 | Firebase Hosting | Consola proyecto `scc-frontend-ets` | `18_firebase_hosting.png` |
| 19 | Tests backend | Terminal 252 passed | `19_tests_backend.png` |
| 20 | Build frontend | Terminal `npm run build` OK | `20_build_frontend.png` |
| 21 | Diagrama contexto | Export PNG desde [diagramas/](./diagramas/) | `21_diag_contexto.png` |
| 22 | Diagrama despliegue | Cloud Run + Firebase + Cloud SQL | `22_diag_despliegue.png` |
| 23 | Flujo captura offline | Secuencia IndexedDB → sync | `23_diag_offline.png` |
| 24 | Diagrama ER | 11 entidades PostgreSQL | `24_diag_er.png` |
| 25 | Diagrama arquitectura | Capas presentación · app · datos | `25_diag_arquitectura.png` |
| 26 | Diagrama casos de uso | CU01–CU25 con actores | `26_diag_casos_uso.png` |

---

## Evidencias opcionales complementarias

| # | Evidencia | Utilidad |
|---|-----------|----------|
| 18 | Swagger `/api-docs` | Documentación API |
| 19 | HU016 curl | Stats SEMOVI sin UI frontend |
| 20 | Cambio password | `/cambiar-password` |
| 21 | ProtectedRoute | Intento acceso rol incorrecto |
| 22 | Cloud Storage | Evidencias GCS |
| 23 | Secret Manager | Pantalla sin valores |
| 24 | [18_auditoria_frontend.md](./18_auditoria_frontend.md) | Trazabilidad frontend |

---

## Evidencias de metodología (documentos)

Adjuntar o referenciar desde `docs-ets/`:

- [diagramas/README_DIAGRAMAS.md](./diagramas/README_DIAGRAMAS.md) — catálogo y exportación Mermaid
- [03_historias_usuario_finales.md](./03_historias_usuario_finales.md)
- [05_matriz_trazabilidad.md](./05_matriz_trazabilidad.md)
- [06_matriz_riesgos.md](./06_matriz_riesgos.md)
- [07_reporte_seguimiento.md](./07_reporte_seguimiento.md)
- [11_plan_pruebas.md](./11_plan_pruebas.md)

---

## Organización sugerida del anexo digital

```
anexos-ets/
├── capturas/
│   01_login.png
│   ...
├── logs/
│   tests_backend.txt
│   build_frontend.txt
└── documentos/
    (export PDF desde docs-ets)
```
