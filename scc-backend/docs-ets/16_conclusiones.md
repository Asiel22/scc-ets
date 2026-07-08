# Conclusiones

## Cumplimiento del objetivo

El proyecto **Sistema Único de Infracciones CDMX (SCC)** cumple el objetivo general de entregar una plataforma integrada para la gestión digital de infracciones de tránsito, abarcando captura en campo, administración centralizada, logística de grúas y depósitos, servicios ciudadanos e integración simulada con SEMOVI y Finanzas.

La solución fue implementada como proyecto académico ETS con despliegue real en **Google Cloud Run**, **Cloud SQL**, **Cloud Storage** y **Firebase Hosting**, demostrando viabilidad técnica de una arquitectura cloud-native para contexto gubernamental.

## Beneficios

### Institucionales
- Centralización de infracciones en un sistema único con trazabilidad auditable.
- Supervisión administrativa con KPIs para decisiones basadas en datos.
- Coordinación digital entre tránsito, grúas, depósitos y medio ambiente.

### Técnicos
- Arquitectura limpia mantenible con 252 pruebas unitarias automatizadas.
- Idempotencia offline y API SEMOVI que reduce duplicados operativos.
- Separación evidencias/contenedor via GCS, adecuada para serverless.

### Ciudadanos
- Portal público por placa sin fricción de registro.
- Consulta de adeudos, líneas de captura, quejas y notificaciones web.
- Folio ciudadano que protege UUIDs internos.

## Cobertura de historias de usuario

| Rango | Estado |
|-------|--------|
| HU001–HU019 | Implementadas |
| HU021 | Implementada |
| HU020 | **Parcial** — web sí, correo no |

**Total: 20 HUs completas + 1 parcial de 21 definidas (95,2% cobertura funcional plena; 100% con partial credit en web).**

## Valor técnico

- Stack moderno TypeScript full-stack con tipado estricto.
- Documentación OpenAPI viva en `/api-docs`.
- Patrones de seguridad: JWT, RBAC, rate limit, bcrypt, API key.
- Ingeniería inversa documentada en 18 artefactos ETS trazables.

## Valor para usuarios

- Agentes de tránsito operan con soporte offline en dispositivos móviles.
- Administradores disponen de herramientas de búsqueda, corrección, auditoría y exportación ZIP.
- Operadores y encargados de depósito siguen flujos guiados con checklists.
- Ciudadanos acceden a servicios self-service por placa.

## Aprendizajes

1. Serverless (Cloud Run) exige almacenamiento externo para binarios.
2. Sync offline requiere idempotencia server-side desde el diseño.
3. Simular integraciones externas acelera demos sin bloquear desarrollo.
4. Documentar limitaciones (Safari, email, pagos) es tan importante como documentar features.
5. Pruebas unitarias en servicios dan confianza, pero E2E sería el siguiente paso de madurez.

## Cierre del proyecto

El SCC ETS representa un **MVP funcional demostrable** del Sistema Único de Infracciones CDMX, con código desplegado, pruebas automatizadas, documentación trazable y manual de demo de 10 minutos. Las limitaciones identificadas (pagos, email, SEMOVI real, E2E) constituyen una hoja de ruta clara hacia un sistema productivo, sin invalidar el valor académico y técnico de la entrega actual.

---

*Documentación generada por ingeniería inversa — julio 2026.*
