# Matriz de riesgos

| ID | Descripción | Categoría | Probabilidad | Impacto | Nivel | Mitigación | Estado | HU relacionada |
|----|-------------|-----------|--------------|---------|-------|------------|--------|------------------|
| R01 | Pérdida de evidencias por filesystem efímero en Cloud Run | Técnico / Infra | Media | Alto | **Alto** | `EVIDENCE_STORAGE_DRIVER=gcs` en producción; bucket dedicado | Mitigado en prod | HU001, HU009 |
| R02 | Duplicidad por sincronización offline | Funcional | Media | Medio | Medio | Idempotencia `offline_sync_id` con `onConflictDoNothing` | Mitigado | HU001 |
| R03 | Pérdida de cola offline si usuario borra datos del navegador | Operacional | Media | Alto | **Alto** | Mensaje UX; sync periódico al recuperar red; educación al agente | Residual | HU001 |
| R04 | Limitaciones Safari iOS con modo avión/offline (IndexedDB) | Técnico | Alta | Medio | **Alto** | Documentar limitación; recomendar Chrome Android para demo | Aceptado | HU001 |
| R05 | Exposición de secretos en repos o scripts | Seguridad | Baja | Crítico | **Alto** | Secret Manager en Cloud Run; `.env.example` sin valores reales; no commitear secretos | Residual — revisar `deploy.sh` local | — |
| R06 | CORS permisivo (`cors()` sin restricción) | Seguridad | Alta | Medio | Medio | Aceptable en demo ETS; restringir orígenes en producción real | Pendiente prod | — |
| R07 | Abuso de endpoints públicos | Seguridad | Media | Medio | Medio | `publicLimiter` 30/15 min; validación Zod | Mitigado parcial | HU018, HU019, HU020 |
| R08 | Inyección de contenido malicioso en quejas | Seguridad | Media | Medio | Medio | Validación longitud; escape en frontend; sin render HTML | Residual | HU019 |
| R09 | SEMOVI simulado por API key estática | Integración | Alta | Bajo | Medio | Documentar como demo; rotación de key en Secret Manager | Aceptado ETS | HU011, HU016 |
| R10 | Pago demo sin pasarela real | Funcional | Alta | Medio | Medio | Etiquetado explícito "pago demo"; no confundir con producción | Aceptado ETS | HU017, HU018 |
| R11 | Falta de correo ciudadano en HU020 | Funcional | Alta | Bajo | Bajo | Notificación web implementada; email documentado fuera de alcance | Aceptado | HU020 |
| R12 | Saturación de corralones | Operacional | Media | Alto | **Alto** | Validación capacidad en ingreso; consulta previa HU013 | Mitigado | HU013, HU014 |
| R13 | Errores de geolocalización / geocoding | Técnico | Media | Bajo | Bajo | Fallback `direccion_formateada`; Nominatim con try/catch | Mitigado | HU001 |
| R14 | Dependencia Cloud Run / Cloud SQL / GCS | Infra | Baja | Alto | Medio | Health check; despliegue documentado; rollback Cloud Run | Residual | — |
| R15 | Sesión expirada antes de sincronizar offline | Operacional | Media | Medio | Medio | Re-login; cola persiste en IndexedDB; mensaje de error claro | Residual | HU001, HU002 |
| R16 | Falta de pruebas E2E automatizadas | Calidad | Alta | Medio | Medio | 252 tests unitarios backend; pruebas manuales por rol documentadas | Residual | Todas |
| R17 | Uso de datos demo no representativos | Metodológico | Alta | Bajo | Bajo | Scripts `db:demo-users`, `db:demo-corralones`; disclaimer en manual | Aceptado ETS | — |

## Escala de valoración

- **Probabilidad / Impacto:** Baja, Media, Alta (y Crítico para impacto de seguridad).
- **Nivel:** derivado de probabilidad × impacto (Alto si cualquiera es Alto/Crítico en seguridad).

## Acciones recomendadas post-ETS

1. Restringir CORS a dominios Firebase conocidos.
2. Eliminar credenciales de BD del script `deploy.sh` del repositorio; usar solo Secret Manager / variables CI.
3. Implementar sanitización HTML en quejas si se habilita rich text.
4. Agregar suite E2E (Playwright/Cypress) para flujos críticos.
