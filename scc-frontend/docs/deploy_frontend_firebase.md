# Despliegue del frontend SCC en Firebase Hosting

Frontend Vite + React. El build genera la carpeta `dist/`, que Firebase Hosting publica como sitio estático con rewrite SPA para React Router.

**Backend (Cloud Run):** `https://scc-backend-878420104051.us-central1.run.app/api`  
**Proyecto Firebase/GCP:** `scc-backend-ets`

---

## A. Login Firebase (una vez por máquina)

```bash
npm install -g firebase-tools
firebase login
```

Verifica el proyecto activo:

```bash
firebase use scc-backend-ets
```

---

## B. Deploy

Desde la raíz de `scc-frontend`:

```bash
npm run build
firebase deploy --only hosting
```

El build usa `.env.production` (`VITE_API_URL`) apuntando al backend en Cloud Run.

---

## C. URL esperada

Tras el deploy, Firebase imprime la URL del sitio, por ejemplo:

- https://scc-backend-ets.web.app
- https://scc-backend-ets.firebaseapp.com

Ambas suelen apuntar al mismo hosting. Usa la que aparezca en la salida del comando.

---

## D. Pruebas desde celular

Abre la URL de hosting en el navegador del celular y verifica:

| Flujo | Ruta |
|-------|------|
| Portal ciudadano | `/ciudadano` — consultar placa, generar línea, pago demo, crear queja |
| Consulta línea | `/pagos` |
| Seguimiento quejas | `/quejas` |
| Login admin | `/` → credenciales `admin_scc` |
| Login tránsito | `/` → credenciales `transito` |
| Login grúa | `/` → credenciales `operador_grua` |
| Login depósito | `/` → credenciales `encargado_deposito` |

Rutas internas (`/admin`, `/dashboard`, `/grua`, etc.) requieren login y funcionan gracias al rewrite a `index.html`.

---

## E. CORS

Si el navegador muestra error de CORS al llamar al API, revisa la configuración CORS del backend en Cloud Run. En el entorno ETS actual suele estar permisivo; el frontend no envía credenciales cross-origin salvo el JWT en `Authorization` hacia el mismo backend público.

---

## Notas

- **No subir secretos:** este frontend no incluye `JWT_SECRET`, `DATABASE_URL`, `SEMOVI_API_KEY` ni claves privadas. Solo la URL pública del API.
- **`dist/`** está en `.gitignore`; genera siempre con `npm run build` antes de desplegar.
- **Variables de entorno:** solo `VITE_API_URL` en `.env.production` (pública, no es secreto).
