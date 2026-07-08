# SCC — Entrega ETS (repositorios)

**Sistema Único de Infracciones CDMX** — proyecto full-stack para entrega académica ETS.

## Estructura del proyecto

```
Desktop/   (o carpeta raíz de entrega)
├── scc-backend/          API REST (Node.js + Express + PostgreSQL)
│   ├── src/              Código fuente
│   ├── docs-ets/         Documentación académica HU001–HU021
│   ├── README.md
│   └── .env.example
└── scc-frontend/         SPA (React + Vite + Firebase Hosting)
    ├── src/
    ├── README.md
    └── .env.production.example
```

## URLs desplegadas (ETS)

| Servicio | URL |
|----------|-----|
| **Frontend** | https://scc-frontend-ets.web.app |
| **Backend API** | https://scc-backend-878420104051.us-central1.run.app/api |
| **Swagger** | https://scc-backend-878420104051.us-central1.run.app/api-docs |
| **Health** | https://scc-backend-878420104051.us-central1.run.app/health |

## Cómo revisar la documentación

1. Abrir [`scc-backend/docs-ets/SCC_ETS_DOCUMENTO_COMPLETO.md`](./SCC_ETS_DOCUMENTO_COMPLETO.md) — documento consolidado.
2. Índice detallado: [`scc-backend/docs-ets/README_ETS.md`](./README_ETS.md).
3. Diagramas Mermaid: [`scc-backend/docs-ets/diagramas/`](./diagramas/).
4. Exportar a Word/PDF: [`scc-backend/docs-ets/EXPORTAR_A_WORD_PDF.md`](./EXPORTAR_A_WORD_PDF.md).

## Cómo ejecutar el backend (local)

```bash
cd scc-backend
cp .env.example .env
# Configurar DATABASE_URL y JWT_SECRET (valores locales, no reales de prod)

npm install
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
npm run dev
```

Verificación:

```bash
npm test
npx tsc --noEmit
```

## Cómo ejecutar el frontend (local)

```bash
cd scc-frontend
cp .env.example .env
# VITE_API_URL=http://localhost:8080/api

npm install
npm run dev
```

Build de producción:

```bash
npm run build
```

## Cómo desplegar

| Componente | Guía |
|------------|------|
| Backend Cloud Run | `scc-backend/deploy.example.sh` (copiar a `deploy.sh` local) |
| Frontend Firebase | `npm run build` + `firebase deploy --only hosting --project scc-frontend-ets` |
| Detalle ETS | [`docs-ets/13_despliegue.md`](./13_despliegue.md) |

## Carpetas y archivos que NO se incluyen (seguridad)

| Excluir | Motivo |
|---------|--------|
| `node_modules/` | Dependencias (reinstalar con `npm install`) |
| `dist/` | Build regenerable |
| `.env`, `.env.*` | Secretos y credenciales |
| `uploads/` | Evidencias locales |
| `.git/` | Historial git (opcional en ZIP) |
| `deploy.sh` con credenciales | Usar `deploy.example.sh` en repos públicos |
| `coverage/`, `logs/`, `tmp/` | Artefactos temporales |
| Claves `*.pem`, `service-account*.json` | Credenciales GCP |

## Empaquetado ZIP y GitHub

- ZIP seguro: [`ZIP_SEGURO.md`](./ZIP_SEGURO.md)
- GitHub: [`GITHUB_ENTREGA.md`](./GITHUB_ENTREGA.md)

## Nota de entrega ETS

Este paquete documenta la implementación de **21 historias de usuario (HU001–HU021)** con trazabilidad a casos de uso, API, frontend y pruebas. Las credenciales de demo para la presentación están en el manual [`12_manual_usuario_demo.md`](./12_manual_usuario_demo.md); no deben confundirse con secretos de producción al publicar el repositorio.
