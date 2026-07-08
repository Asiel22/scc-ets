# Índice — Documentación ETS

## Nombre del proyecto

**Sistema Único de Infracciones CDMX (SCC)** — plataforma web y móvil para captura, administración, logística de grúas/depósitos, integración SEMOVI, finanzas demo y portal ciudadano.

## Propósito de la documentación

Esta carpeta consolida la **documentación final de Entrega de Trabajo de Semestre (ETS)** del proyecto SCC, elaborada mediante **ingeniería inversa** del código existente en `scc-backend` y `scc-frontend`. Su objetivo es describir de forma académica y verificable el problema atendido, la solución implementada, la trazabilidad requisitos–código–pruebas, la arquitectura, el despliegue y las limitaciones conocidas.

## Documentos generados

| # | Archivo | Contenido |
|---|---------|-----------|
| 00 | [00_indice.md](./00_indice.md) | Este índice |
| 01 | [01_resumen_ejecutivo.md](./01_resumen_ejecutivo.md) | Visión general del proyecto |
| 02 | [02_problema_necesidades_propuesta.md](./02_problema_necesidades_propuesta.md) | Planteamiento, necesidades y servicios |
| 03 | [03_historias_usuario_finales.md](./03_historias_usuario_finales.md) | HU001–HU021 consolidadas |
| 04 | [04_casos_de_uso.md](./04_casos_de_uso.md) | Casos de uso principales (CU01–CU25) |
| 05 | [05_matriz_trazabilidad.md](./05_matriz_trazabilidad.md) | Trazabilidad HU–servicio–endpoint–pantalla |
| 06 | [06_matriz_riesgos.md](./06_matriz_riesgos.md) | Gestión de riesgos |
| 07 | [07_reporte_seguimiento.md](./07_reporte_seguimiento.md) | Bitácora de avance por fases |
| 08 | [08_arquitectura_tecnica.md](./08_arquitectura_tecnica.md) | Arquitectura y diagramas |
| 09 | [09_modelo_datos.md](./09_modelo_datos.md) | Entidades y relaciones |
| 10 | [10_api_endpoints.md](./10_api_endpoints.md) | Referencia de API REST |
| 11 | [11_plan_pruebas.md](./11_plan_pruebas.md) | Estrategia y resultados de pruebas |
| 12 | [12_manual_usuario_demo.md](./12_manual_usuario_demo.md) | Guía de demostración |
| 13 | [13_despliegue.md](./13_despliegue.md) | Despliegue Cloud Run / Firebase / Cloud SQL |
| 14 | [14_seguridad_privacidad.md](./14_seguridad_privacidad.md) | Controles de seguridad |
| 15 | [15_limitaciones_trabajo_futuro.md](./15_limitaciones_trabajo_futuro.md) | Alcance no cubierto y mejoras |
| 16 | [16_conclusiones.md](./16_conclusiones.md) | Cierre del proyecto |
| [17_anexos_evidencias.md](./17_anexos_evidencias.md) | Checklist capturas |
| 18 | [18_auditoria_frontend.md](./18_auditoria_frontend.md) | Auditoría frontend verificada |
| — | [diagramas/](./diagramas/) | Diagramas Mermaid (contexto, ER, flujos, despliegue) |
| — | [README_ETS.md](./README_ETS.md) | Resumen operativo |
| — | [SCC_ETS_DOCUMENTO_COMPLETO.md](./SCC_ETS_DOCUMENTO_COMPLETO.md) | Documento consolidado Word/PDF |
| — | [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md) | Guía exportación |

## Cómo usar esta documentación para la entrega ETS

1. **Revisión inicial:** Leer [01_resumen_ejecutivo.md](./01_resumen_ejecutivo.md) y [README_ETS.md](./README_ETS.md).
2. **Entrega impresa/PDF:** [SCC_ETS_DOCUMENTO_COMPLETO.md](./SCC_ETS_DOCUMENTO_COMPLETO.md) + [EXPORTAR_A_WORD_PDF.md](./EXPORTAR_A_WORD_PDF.md).
3. **Marco metodológico:** Entregar [02_problema_necesidades_propuesta.md](./02_problema_necesidades_propuesta.md), [03_historias_usuario_finales.md](./03_historias_usuario_finales.md) y [04_casos_de_uso.md](./04_casos_de_uso.md).
3. **Trazabilidad y calidad:** Anexar [05_matriz_trazabilidad.md](./05_matriz_trazabilidad.md), [06_matriz_riesgos.md](./06_matriz_riesgos.md) y [11_plan_pruebas.md](./11_plan_pruebas.md).
4. **Implementación técnica:** Incluir [08_arquitectura_tecnica.md](./08_arquitectura_tecnica.md), [09_modelo_datos.md](./09_modelo_datos.md) y [10_api_endpoints.md](./10_api_endpoints.md).
5. **Operación y demo:** Usar [12_manual_usuario_demo.md](./12_manual_usuario_demo.md) y [13_despliegue.md](./13_despliegue.md) para la exposición final.
6. **Evidencias visuales:** Completar el checklist de [17_anexos_evidencias.md](./17_anexos_evidencias.md) y exportar diagramas de [diagramas/](./diagramas/).
7. **Cierre:** Presentar [07_reporte_seguimiento.md](./07_reporte_seguimiento.md), [16_conclusiones.md](./16_conclusiones.md) y [15_limitaciones_trabajo_futuro.md](./15_limitaciones_trabajo_futuro.md).

**Nota:** Los documentos marcan explícitamente los **Supuestos** cuando la información no está en el código. No se incluyen secretos de infraestructura (contraseñas de BD, JWT, API keys).
