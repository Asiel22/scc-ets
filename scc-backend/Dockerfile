# syntax=docker/dockerfile:1

# ---- Stage 1: Builder ----
FROM node:20-alpine AS builder
WORKDIR /app

# Instala dependencias con el lockfile para builds reproducibles.
COPY package.json package-lock.json ./
RUN npm install

# Compila TypeScript -> dist/.
COPY . .
RUN npm run build

# ---- Stage 2: Production ----
FROM node:20-alpine AS production
WORKDIR /app

ENV NODE_ENV=production

# Solo dependencias de runtime (sin devDependencies).
COPY package.json package-lock.json ./
RUN npm install --omit=dev

# Artefactos compilados desde el builder.
COPY --from=builder /app/dist ./dist

# Directorio temporal de evidencias (fallback local del servicio) y permisos
# para el usuario no-root.
RUN mkdir -p uploads && chown -R node:node /app

# Cloud Run enruta el tráfico al puerto 8080.
EXPOSE 8080

# Seguridad: ejecutar como usuario sin privilegios.
USER node

CMD ["node", "dist/index.js"]
