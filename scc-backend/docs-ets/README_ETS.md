# SCC — Documentación ETS

**Sistema Único de Infracciones CDMX** — entrega académica documentada por ingeniería inversa del código en `scc-backend` y `scc-frontend`.

## Qué es el proyecto

Plataforma web para captura de infracciones de tránsito (con soporte offline), administración SCC, grúas, corralones, integración SEMOVI simulada, finanzas demo, portal ciudadano por placa y quejas. Desplegado en Google Cloud y Firebase.

## Cómo está organizada esta carpeta

| Documento | Contenido |
|-----------|-----------|
| [00_indice.md](./00_indice.md) | Índice general |
| [01_resumen_ejecutivo.md](./01_resumen_ejecutivo.md) | Visión ejecutiva |
| [02_problema_necesidades_propuesta.md](./02_problema_necesidades_propuesta.md) | Marco del problema |
| [03_historias_usuario_finales.md](./03_historias_usuario_finales.md) | HU001–HU021 |
| [04_casos_de_uso.md](./04_casos_de_uso.md) | CU01–CU25 |
| [05_matriz_trazabilidad.md](./05_matriz_trazabilidad.md) | Trazabilidad |
| [06_matriz_riesgos.md](./06_matriz_riesgos.md) | Riesgos |
| [07_reporte_seguimiento.md](./07_reporte_seguimiento.md) | Bitácora |
| [08_arquitectura_tecnica.md](./08_arquitectura_tecnica.md) | Arquitectura |
| [09_modelo_datos.md](./09_modelo_datos.md) | Entidades BD |
| [10_api_endpoints.md](./10_api_endpoints.md) | API REST |
| [11_plan_pruebas.md](./11_plan_pruebas.md) | Pruebas |
| [12_manual_usuario_demo.md](./12_manual_usuario_demo.md) | Guía demo |
| [13_despliegue.md](./13_despliegue.md) | Deploy |
| [14_seguridad_privacidad.md](./14_seguridad_privacidad.md) | Seguridad |
| [15_limitaciones_trabajo_futuro.md](./15_limitaciones_trabajo_futuro.md) | Limitaciones |
| [16_conclusiones.md](./16_conclusiones.md) | Cierre |
| [17_anexos_evidencias.md](./17_anexos_evidencias.md) | Checklist capturas |
| [18_auditoria_frontend.md](./18_auditoria_frontend.md) | Auditoría frontend (rutas, servicios, offline) |
| [diagramas/](./diagramas/) | Diagramas Mermaid (contexto, componentes, despliegue, ER, flujos) |
| [SCC_ETS_DOCUMENTO_COMPLETO.md](./SCC_ETS_DOCUMENTO_COMPLETO.md) | **Documento consolidado** listo para Word/PDF |
| [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md) | Guía exportación pandoc |

## Documento consolidado

Ver [SCC_ETS_DOCUMENTO_COMPLETO.md](./SCC_ETS_DOCUMENTO_COMPLETO.md) — un solo archivo con las 21 secciones ETS. Exportar con [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md).

## Diagramas para la entrega

Ver [diagramas/README_DIAGRAMAS.md](./diagramas/README_DIAGRAMAS.md) — **12 diagramas** en `.md` + `.mmd`, incluyendo arquitectura en capas y casos de uso CU01–CU25.

## Estado final

- **Backend:** 252 tests Vitest passing; API Cloud Run.
- **Frontend:** Build Vite verificado (`npm run build`); hosting Firebase proyecto **`scc-frontend-ets`**.
- **HUs:** 20 completas + HU020 parcial (web sí, email no); HU016 sin UI frontend.
- **URLs:** Frontend `https://scc-frontend-ets.web.app` · Backend `https://scc-backend-878420104051.us-central1.run.app/api`

## Cómo correr el backend (local)

```bash
cd scc-backend
cp .env.example .env
# Configurar DATABASE_URL y JWT_SECRET localmente

npm install
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
npm run dev
```

API: http://localhost:8080 · Swagger: http://localhost:8080/api-docs

## Cómo correr el frontend (local)

```bash
cd scc-frontend
npm install
# Opcional: .env.local con VITE_API_URL=http://localhost:8080/api
npm run dev
```

## Cómo desplegar

Ver [13_despliegue.md](./13_despliegue.md):

- Backend: `./deploy.sh` (Cloud Run + Cloud SQL + Secret Manager)
- Frontend: `npm run build && firebase use scc-frontend-ets && firebase deploy --only hosting`

## Cómo probar la demo

Ver [12_manual_usuario_demo.md](./12_manual_usuario_demo.md) — checklist de 10 minutos con usuarios demo por rol (contraseñas: credenciales autorizadas).

---

*Generado para entrega ETS — julio 2026. Sin secretos de infraestructura.*
