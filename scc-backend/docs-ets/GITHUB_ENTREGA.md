# GitHub — Entrega ETS SCC

Guía para publicar el proyecto en GitHub **sin exponer secretos**.

## Opciones de repositorio

### Opción A — Dos repositorios separados

| Repo | Contenido |
|------|-----------|
| `scc-backend` | API + `docs-ets/` |
| `scc-frontend` | SPA React |

**Ventaja:** separación clara backend/frontend.  
**Desventaja:** el profesor debe clonar dos repos.

### Opción B — Repositorio único (recomendado para ETS)

```
scc-ets/
├── scc-backend/
└── scc-frontend/
```

**Ventaja:** una sola URL, entrega completa, fácil de evaluar.  
**Recomendación:** usar **repo único** si el profesor pide “proyecto completo”.

## Preparación antes de `git init`

```bash
# Backend — verificar que .env NO aparezca
cd ~/Desktop/scc-backend
git status --ignored | grep -E '\.env|deploy\.sh|node_modules|uploads'

# Frontend
cd ~/Desktop/scc-frontend
git status --ignored | grep -E '\.env|node_modules|dist'
```

Si `.env` aparece como tracked, **no hacer commit**. Eliminar del índice:

```bash
git rm --cached .env   # solo si ya se agregó por error
```

## Repo único — comandos iniciales

```bash
cd ~/Desktop
mkdir scc-ets && cd scc-ets

# Copiar o mover proyectos (sin node_modules)
cp -R ../scc-backend .
cp -R ../scc-frontend .

# README raíz (opcional)
cp scc-backend/docs-ets/README_REPOSITORIOS.md ./README.md

cd scc-backend && rm -rf node_modules dist uploads/* .env 2>/dev/null; cd ..
cd scc-frontend && rm -rf node_modules dist .env .env.production 2>/dev/null; cd ..

git init
git add .
git status   # REVISAR: no debe listar .env ni deploy.sh con secretos

git commit -m "Entrega ETS: SCC backend + frontend (HU001-HU021)"

git branch -M main
git remote add origin https://github.com/<USUARIO>/scc-ets.git
git push -u origin main
```

## Repo separado — backend

```bash
cd ~/Desktop/scc-backend
git init
git add .
git status
git commit -m "SCC Backend ETS — API HU001-HU021"
git remote add origin https://github.com/<USUARIO>/scc-backend.git
git push -u origin main
```

## Repo separado — frontend

```bash
cd ~/Desktop/scc-frontend
git init
git add .
git commit -m "SCC Frontend ETS — React SPA"
git remote add origin https://github.com/<USUARIO>/scc-frontend.git
git push -u origin main
```

## Archivos sensibles — revisar antes del push

| Archivo | Acción |
|---------|--------|
| `.env` | **Nunca subir** (está en `.gitignore`) |
| `deploy.sh` | **No subir** si tiene credenciales; usar `deploy.example.sh` |
| `uploads/*` | **No subir** evidencias reales |
| `demo-users.ts` | OK — passwords demo documentados para ETS |
| `.env.example` | OK — placeholders |
| `semoviService.ts` (key demo) | OK para ETS — no es secreto de prod |

## Comando útil: revisar ignorados

```bash
git status --ignored
```

Buscar que aparezcan:

```
.env
node_modules/
dist/
```

## `.gitignore` ya configurado

- Backend: `scc-backend/.gitignore` (incluye `deploy.sh`, `.env`, `uploads/`)
- Frontend: `scc-frontend/.gitignore` (incluye `.env.production`, `dist/`)

## GitHub Actions / CI (opcional)

No incluido en ETS. Verificación manual:

```bash
# Backend
cd scc-backend && npm test && npx tsc --noEmit

# Frontend
cd scc-frontend && npm run build
```

## Advertencia final

> **Nunca** hagas `git add .` sin revisar `git status` primero.  
> Si accidentalmente commiteaste un secreto, rota credenciales (JWT, DB password, API keys) y usa `git filter-repo` o un commit nuevo eliminando el archivo — **no** compartas el historial con secretos.

## Enlaces útiles post-publicación

Incluir en la descripción del repo:

- Frontend: https://scc-frontend-ets.web.app
- Backend: https://scc-backend-878420104051.us-central1.run.app/api
- Swagger: https://scc-backend-878420104051.us-central1.run.app/api-docs
- Docs ETS: `/scc-backend/docs-ets/SCC_ETS_DOCUMENTO_COMPLETO.md`
