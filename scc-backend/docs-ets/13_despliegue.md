# Implementación y despliegue

Documentación operativa derivada de `deploy.sh`, `Dockerfile`, `firebase.json` y `.env.example`. **No incluye valores sensibles.**

---

## 1. Arquitectura de despliegue

```
Desarrollador
    │
    ├─► gcloud run deploy (backend) ──► Cloud Run + Cloud SQL + Secret Manager
    │
    └─► firebase deploy (frontend) ──► Firebase Hosting (dist/)
                                              │
                                              └──► consume API Cloud Run
Evidencias producción ──► Google Cloud Storage (bucket dedicado)
```

---

## 2. Backend — Google Cloud Run

| Parámetro | Valor documentado |
|-----------|-----------------|
| Servicio | `scc-backend` |
| Región | `us-central1` |
| Puerto | 8080 |
| Cloud SQL instance | `scc-backend-ets:us-central1:scc-postgres` |
| Proyecto GCP | `scc-backend-ets` |

**Características deploy:**
- Build desde fuente (`--source .`) con Dockerfile multi-stage.
- `--allow-unauthenticated` (JWT protege rutas internas).
- `--add-cloudsql-instances` para socket Unix PostgreSQL.
- Secretos vía `--set-secrets` (JWT, SEMOVI API key).
- Variables de entorno vía `--set-env-vars`.

---

## 3. Frontend — Firebase Hosting

| Parámetro | Valor verificado |
|-----------|------------------|
| Proyecto Firebase | **`scc-frontend-ets`** (`.firebaserc`) |
| URLs hosting | `https://scc-frontend-ets.web.app`, `https://scc-frontend-ets.firebaseapp.com` |
| Carpeta pública | `dist/` (`firebase.json`) |
| SPA rewrite | `** → /index.html` |
| API backend | `VITE_API_URL` en `.env.production` → Cloud Run |

**Comandos (desde `scc-frontend/`):**

```bash
npm run build          # tsc -b && vite build → dist/
firebase use scc-frontend-ets
firebase deploy --only hosting
```

**Diferenciación:** el backend vive en Cloud Run (proyecto GCP `scc-backend-ets`); el SPA se publica en Firebase proyecto **`scc-frontend-ets`**. No confundir con documentación obsoleta que citaba `scc-backend-ets.web.app`.

---

## 4. Base de datos — Cloud SQL

- Motor: PostgreSQL 15.
- Base: `scc_db`.
- Conexión Cloud Run: `DATABASE_URL` con host `/cloudsql/INSTANCE`.
- Schema aplicado con Drizzle (`db:push`).

---

## 5. Evidencias — Google Cloud Storage

| Variable | Descripción |
|----------|-------------|
| `EVIDENCE_STORAGE_DRIVER` | `gcs` en producción |
| `GCS_BUCKET_NAME` | Bucket dedicado evidencias *(nombre en deploy.sh, no secret)* |
| `GCS_EVIDENCE_PREFIX` | Prefijo carpeta, ej. `evidencias` |

En desarrollo local: `EVIDENCE_STORAGE_DRIVER=disk` → carpeta `uploads/`.

---

## 6. Variables de entorno requeridas

| Variable | Obligatoria | Descripción |
|----------|-------------|-------------|
| `DATABASE_URL` | Sí | Conexión PostgreSQL |
| `JWT_SECRET` | Sí | Firma JWT (Secret Manager en prod) |
| `NODE_ENV` | Prod | `production` |
| `EVIDENCE_STORAGE_DRIVER` | Sí | `disk` o `gcs` |
| `GCS_BUCKET_NAME` | Si gcs | Nombre bucket |
| `GCS_EVIDENCE_PREFIX` | Si gcs | Prefijo objetos |
| `SEMOVI_API_KEY` | Sí prod | API key SEMOVI (Secret Manager) |
| `HU004_MINUTOS_ESPERA_RECORDATORIO` | No | Default 15; demo prod puede ser 1 |
| `HU004_DURACION_RECORDATORIO_MINUTOS` | No | Default 120; demo prod puede ser 2 |
| `PORT` | No | Default 8080 |

---

## 7. Comandos generales (sin secretos)

### Backend — preparación local

```bash
cd scc-backend
cp .env.example .env
# Editar .env con valores locales (NO commitear)

npm install
npm run db:push
npm run db:demo-users
npm run db:demo-corralones
npm run dev
```

### Backend — tests y build

```bash
npm test
npm run build
npm start
```

### Backend — despliegue Cloud Run

```bash
cd scc-backend
# Configurar gcloud auth y proyecto
./deploy.sh
```

**Recomendación de seguridad:** externalizar `DATABASE_URL` del script `deploy.sh` a Secret Manager o CI; no versionar contraseñas.

### Frontend — build y deploy

```bash
cd scc-frontend
npm install
npm run build
firebase login
firebase use scc-frontend-ets
firebase deploy --only hosting
```

---

## 8. db:push

Aplica el schema Drizzle a PostgreSQL:

```bash
npm run db:push
```

Ejecutar tras cambios en `src/db/schema.ts`. **Requiere `DATABASE_URL` válida.** No ejecutar contra producción sin autorización.

---

## 9. demo-users

Idempotente UPSERT de usuarios demo:

```bash
npm run db:demo-users
```

Crea/actualiza: TRANS-001, ADMIN-001, GRUA-001, DEPOSITO-001, AMB-001, SISTEMA-SEMOVI.

---

## 10. demo-corralones

```bash
npm run db:demo-corralones
```

Semilla corralones de demostración para HU013–HU015.

---

## 11. Verificación post-deploy

| # | Verificación | Comando / acción |
|---|--------------|------------------|
| 1 | Health backend | `curl .../health` |
| 2 | Swagger | Abrir `/api-docs` |
| 3 | Login demo | Frontend `/` |
| 4 | API desde frontend | Captura infracción sin error CORS |
| 5 | Evidencia persiste | Capturar foto → redeploy → foto accesible (GCS) |
| 6 | Firebase rutas | `/ciudadano`, `/admin` deep links |
| 7 | Tests | `npm test` → 252 passing |

---

## 12. Riesgos de despliegue

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Filesystem efímero | Pérdida evidencias | GCS en prod |
| Secretos en deploy.sh | Exposición | Secret Manager |
| db:push en prod sin backup | Pérdida datos | Backup Cloud SQL |
| CORS | Frontend bloqueado | Configurar orígenes Firebase |
| Cold start Cloud Run | Latencia demo | Warm-up previo |

---

## 13. Rollback básico

**Cloud Run:**
```bash
# Listar revisiones
gcloud run revisions list --service=scc-backend --region=us-central1

# Enrutar tráfico a revisión anterior
gcloud run services update-traffic scc-backend \
  --region=us-central1 \
  --to-revisions=REVISION_NAME=100
```

**Firebase Hosting:**
```bash
firebase hosting:releases:list
# Rollback desde consola Firebase o redeploy commit anterior
```

**Base de datos:** restaurar snapshot Cloud SQL *(procedimiento operativo GCP, fuera del alcance del código)*.

---

## 14. Secret Manager

Secretos referenciados en deploy:
- `scc-jwt-secret` → env `JWT_SECRET`
- `scc-semovi-key` → env `SEMOVI_API_KEY`

Montaje: `--set-secrets=NOMBRE_ENV=SECRET_NAME:latest`
