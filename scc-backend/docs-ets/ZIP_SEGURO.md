# ZIP seguro — Entrega ETS SCC

Guía para generar un archivo ZIP **sin secretos ni carpetas pesadas**, listo para entregar al profesor o subir a plataforma académica.

## Qué excluir siempre

| Patrón | Motivo |
|--------|--------|
| `node_modules/` | Dependencias (~cientos de MB) |
| `dist/` | Build regenerable |
| `.env`, `.env.*` | Credenciales |
| `uploads/` | Evidencias locales |
| `coverage/` | Reportes de prueba |
| `.git/` | Historial (opcional) |
| `.DS_Store` | Metadatos macOS |
| `logs/`, `tmp/`, `temp/` | Temporales |
| `deploy.sh` | Puede contener `DATABASE_URL` real |

## Comando macOS (desde Desktop)

Posicionarse en la carpeta que **contiene** `scc-backend` y `scc-frontend`:

```bash
cd ~/Desktop

zip -r SCC_ETS_ENTREGA_COMPLETA.zip scc-backend scc-frontend \
  -x "*/node_modules/*" \
  -x "*/dist/*" \
  -x "*/.env" \
  -x "*/.env.*" \
  -x "*/uploads/*" \
  -x "*/coverage/*" \
  -x "*/.git/*" \
  -x "*/.DS_Store" \
  -x "*/logs/*" \
  -x "*/tmp/*" \
  -x "*/temp/*" \
  -x "scc-backend/deploy.sh"
```

## Verificar contenido antes de enviar

```bash
# Listar entradas sospechosas dentro del ZIP
unzip -l SCC_ETS_ENTREGA_COMPLETA.zip | grep -E '\.env|node_modules|deploy\.sh|uploads/'
```

Resultado esperado: **sin coincidencias** (o solo `.env.example` / `.env.production.example`).

## Alternativa: incluir `dist/` del frontend

**No es necesario** si Firebase Hosting ya tiene el deploy publicado en:

https://scc-frontend-ets.web.app

Si el evaluador debe compilar localmente:

```bash
cd scc-frontend
npm install
npm run build
```

El ZIP puede omitir `dist/` para reducir tamaño.

## Alternativa: ZIP por proyecto

```bash
cd ~/Desktop/scc-backend
zip -r ../SCC_ETS_BACKEND.zip . \
  -x "node_modules/*" -x "dist/*" -x ".env" -x ".env.*" \
  -x "uploads/*" -x "coverage/*" -x ".git/*" -x "deploy.sh"

cd ~/Desktop/scc-frontend
zip -r ../SCC_ETS_FRONTEND.zip . \
  -x "node_modules/*" -x "dist/*" -x ".env" -x ".env.*" \
  -x "coverage/*" -x ".git/*"
```

## Checklist pre-entrega

- [ ] No hay `.env` con `DATABASE_URL` / `JWT_SECRET` reales
- [ ] No hay `deploy.sh` con contraseña de PostgreSQL
- [ ] No hay `node_modules/` ni `dist/`
- [ ] Sí hay `docs-ets/` completo en backend
- [ ] Sí hay `README.md` en backend y frontend
- [ ] Sí hay `.env.example` y `.env.production.example`

## Tamaño orientativo

| Contenido | Tamaño aprox. |
|-----------|----------------|
| Solo código + docs | 5–15 MB |
| Con `node_modules/` | 200–400 MB+ |
| Con `dist/` | +2–5 MB |

## Documento raíz sugerido en el ZIP

Incluir en la raíz del ZIP (copiar desde backend):

`scc-backend/docs-ets/README_REPOSITORIOS.md` → renombrar a `README_ENTREGA.md` en la raíz del ZIP si se desea un índice único.
