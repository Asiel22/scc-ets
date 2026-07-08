#!/bin/bash
# =============================================================================
# deploy.example.sh — Plantilla de despliegue scc-backend en Google Cloud Run
# =============================================================================
# Copia este archivo como deploy.sh y reemplaza los placeholders con tus valores.
# NO subas deploy.sh con credenciales reales a GitHub ni al ZIP de entrega.
# =============================================================================

set -euo pipefail

SERVICE_NAME="scc-backend"
REGION="us-central1"
CLOUDSQL_INSTANCE="<PROYECTO_GCP>:<REGION>:<INSTANCIA_CLOUD_SQL>"

# Reemplazar usuario, contraseña e instancia. En producción usar Secret Manager.
DATABASE_URL="postgres://<USUARIO>:<PASSWORD>@/<NOMBRE_BD>?host=/cloudsql/${CLOUDSQL_INSTANCE}"

JWT_SECRET_NAME="scc-jwt-secret"
SEMOVI_API_KEY_NAME="scc-semovi-key"
GCS_BUCKET_NAME="<NOMBRE_BUCKET_EVIDENCIAS>"

echo "🚀 Desplegando '${SERVICE_NAME}' en Cloud Run (región ${REGION})..."

gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --platform managed \
  --port 8080 \
  --allow-unauthenticated \
  --add-cloudsql-instances="${CLOUDSQL_INSTANCE}" \
  --set-env-vars="DATABASE_URL=${DATABASE_URL},NODE_ENV=production,EVIDENCE_STORAGE_DRIVER=gcs,GCS_BUCKET_NAME=${GCS_BUCKET_NAME},GCS_EVIDENCE_PREFIX=evidencias,HU004_MINUTOS_ESPERA_RECORDATORIO=15,HU004_DURACION_RECORDATORIO_MINUTOS=120,AUTH_RATE_LIMIT_WINDOW_MINUTES=15,AUTH_RATE_LIMIT_MAX=100,AUTH_RATE_LIMIT_SKIP_SUCCESSFUL=true" \
  --set-secrets="JWT_SECRET=${JWT_SECRET_NAME}:latest,SEMOVI_API_KEY=${SEMOVI_API_KEY_NAME}:latest"

echo "✅ Despliegue finalizado. Revisa la URL del servicio arriba."
