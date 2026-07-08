# CONTEXTO COMPLETO — `scc-frontend`

> Documento de traspaso de contexto para retomar el desarrollo (p. ej. con otro
> asistente de IA). Contiene la arquitectura, reglas de negocio, contrato de la
> API y **el código fuente literal** de todos los archivos del proyecto.
> Última actualización: Jul 7, 2026.

---

## 1. Qué es el proyecto

Frontend de un **Sistema de Control de Confianza / gestión de infracciones de
tránsito (SCC)** para la SSC. App **B2B / SaaS** usada por dos perfiles:

- **Oficiales de tránsito** (rol `transito`): capturan infracciones en la calle
  desde el móvil.
- **Administradores** (rol `admin_scc`): supervisan todas las infracciones desde
  un dashboard central.

Diseño objetivo: **premium, minimalista, corporativo, dark-first, Mobile-First**
(debe verse impecable en iPhone 17 Pro Max y también en pantallas grandes).

## 2. Stack técnico

| Área | Tecnología |
|---|---|
| Build | Vite 8 |
| Framework | React 19 + TypeScript ~6 |
| Routing | react-router-dom v6 |
| Estilos | Tailwind CSS v4 (`@tailwindcss/vite`, tokens en CSS con `@theme`) |
| Iconos | lucide-react |
| Estado | Solo `useState`/`useEffect` locales (Zustand pospuesto a propósito) |
| Alias | `@/` → `./src` (en `vite.config.ts` y `tsconfig`) |

Backend (ya existente, no se toca):

```
API_URL = https://scc-backend-878420104051.us-central1.run.app/api
```

## 3. Estructura de carpetas

```
src/
├── main.tsx                      # Entry: StrictMode + <App/>
├── index.css                     # Design system (tokens dark-first con @theme)
├── App.tsx                       # Router: define todas las rutas
├── components/
│   ├── Logo.tsx                  # Marca SCC (escudo ShieldCheck + wordmark)
│   └── ProtectedRoute.tsx        # Guard de rutas: auth + RBAC + regla HU002
├── pages/
│   ├── LoginPage.tsx             # HU002 - login por placa + contraseña
│   ├── DashboardPage.tsx         # HU001 - captura de infracciones (oficial)
│   ├── AdminDashboardPage.tsx    # HU006 - tabla + vista detallada (admin)
│   └── ChangePasswordPage.tsx    # HU002 - cambio de contraseña obligatorio
└── services/
    ├── authService.ts            # login, logout, getToken, decodeToken, actualizarPassword
    └── infraccionesService.ts    # sync, getInfracciones, upload/get evidencia
docs/HUs.md                       # 21 Historias de Usuario (reglas de negocio)
```

## 4. Sistema de diseño (tokens en `src/index.css`)

Tokens Tailwind personalizados (se usan como `bg-surface`, `text-fg-muted`, etc.):

- Superficies: `canvas #0a0b0f`, `surface #101218`, `surface-2 #161922`, `elevated #1c2029`
- Bordes: `line #23262f`, `line-strong #2e323d`
- Texto: `fg #f4f5f7`, `fg-muted #a1a5b0`, `fg-subtle #6b6f7b`
- Acento (indigo): `accent #6366f1`, `accent-hover #7c7ff5`, `accent-soft`, `accent-ring`
- Feedback: `danger #f87171` (los estados de éxito usan `emerald-*` de Tailwind; las advertencias, `amber-*`)
- Se respetan `env(safe-area-inset-*)` para notch / dynamic island.

## 5. Historial cronológico (qué se construyó)

**Etapa 1 — Setup + Login + Dashboard + HU001 (captura):**

1. Setup Vite+React+TS, Tailwind, React Router v6, lucide-react, estructura de carpetas.
2. `LoginPage.tsx`: formulario centrado, dark, glassmorphism; pide **Placa de Empleado** + **Contraseña**; guarda `scc_token` y `scc_user` en localStorage; redirige a `/dashboard`.
3. `ProtectedRoute.tsx` (v1): solo verificaba existencia de `scc_token`.
4. `DashboardPage.tsx` (HU001): Header con logo + logout; formulario tipo Card con Placa del vehículo, select de Motivo, botón Capturar Evidencia (foto).
5. `infraccionesService.syncInfracciones(data)`: POST a `/infracciones/sync`, JWT en header, payload envuelto en arreglo `[data]`; usa `navigator.geolocation` para lat/long reales y `crypto.randomUUID()` para `offline_sync_id`.
6. `uploadEvidencia(infraccionId, imageBlob)`: POST multipart a `/infracciones/:id/evidencias`, campo `'foto'` (Multer), **sin** `Content-Type` manual. Flujo con estados: "Registrando datos…" → "Subiendo evidencia…".
7. Se extrae el ID real mapeando `offline_sync_id` contra `response.data.sincronizadas[]`. Si la foto falla pero el texto se subió → banner **amarillo** de advertencia con el folio + botón "Reintentar envío de evidencia".
8. **Validación de placa**: 6–7 alfanuméricos, prohibidas `I, O, Q, Ñ`. Regex `/^[A-HJ-NPR-Z0-9]{6,7}$/i`. Botón deshabilitado si no pasa; mensaje `text-danger` bajo el input.

**Etapa 2 — HU006 (admin) + alertas HU001:**

9. `getInfracciones()`: GET a `/infracciones` con JWT; tolera respuesta como array o `{data:[...]}`.
10. `AdminDashboardPage.tsx`: `useEffect` que carga datos, `Loader2` mientras carga; tabla (Folio = primeros 8 del UUID, Placa, Motivo, Fecha, Estado); **badges** por estado (ámbar `pendiente`, verde `procesada`). Ruta `/admin`. Diseño responsive (tabla en desktop, tarjetas en móvil).
11. **Alertas de seguridad (HU001)**: si `syncResult.data.alertas` trae elementos, se renderiza tarjeta crítica (`bg-danger/10 text-danger` o ámbar) listando alertas (robo, adeudos, amerita inmovilizador). Severidad inferida por keywords o campo explícito del backend.
12. **Vista Detallada (HU006)**: se añadió `direccion_formateada?: string`; columna "Acciones" con ghost button + icono `Eye`; abre un **slide-over** lateral fluido con Folio/Placa/Motivo/Fecha/Estado, enlace a **Google Maps**, y **evidencia fotográfica** cargada de forma segura (fetch autenticado → object URL) con placeholder "Sin evidencia fotográfica" en `onError`.

**Etapa 3 — RBAC + HU002 (cambio de contraseña):**

13. `authService.decodeToken()`: decodifica el payload del JWT (base64url) sin verificar firma; expone `rol` y `requires_password_change`. Devuelve `null` si falta o está corrupto.
14. `ProtectedRoute` (v2): recibe `allowedRoles?: string[]`; aplica RBAC + regla HU002 (ver §7).
15. Rutas protegidas por rol en `App.tsx` + nueva ruta `/cambiar-password`.
16. `ChangePasswordPage.tsx`: formulario con validación, **checklist en vivo** de requisitos, estado de carga y flujo de salida.
17. `authService.actualizarPassword(nuevaContrasena)`: **POST** a `/auth/cambiar-password`, body `{ nuevaContrasena }` (camelCase), JWT en header.
18. Fix de contrato: era `PUT` + `nueva_contrasena` (snake) → corregido a `POST` + `nuevaContrasena` (camel).
19. Fix de rol: el backend devuelve `transito` (no `oficial_transito`). Actualizado en `App.tsx` y en `ROLE_HOME` de `ProtectedRoute`.

## 6. Contrato de la API (endpoints usados)

| Método | Endpoint | Auth | Body / Notas | Respuesta |
|---|---|---|---|---|
| POST | `/auth/login` | — | `{ placa_empleado, password }` | `{ token, usuario }` |
| POST | `/auth/cambiar-password` | Bearer | `{ nuevaContrasena }` | éxito/error |
| POST | `/infracciones/sync` | Bearer | `[ { placa_vehiculo, motivo, latitud, longitud, offline_sync_id } ]` | `{ data: { sincronizadas: [{id, offline_sync_id}], alertas?: [] } }` |
| POST | `/infracciones/:id/evidencias` | Bearer | `FormData` campo `foto` (sin Content-Type manual) | éxito/error |
| GET | `/infracciones` | Bearer | — | `Infraccion[]` o `{data: Infraccion[]}` |
| GET | `/infracciones/:id/evidencias` | Bearer | — | imagen (blob) |

**Storage del navegador:**

- `localStorage`: `scc_token` (JWT), `scc_user` (JSON del usuario).
- `sessionStorage`: `scc_flash` (mensaje de éxito de una sola vez tras cambiar contraseña; lo lee y borra `LoginPage`).

**JWT payload (claims usados):** `rol` (`'transito'` | `'admin_scc'`), `requires_password_change` (boolean).

## 7. Reglas de negocio clave

**RBAC + HU002 (`ProtectedRoute.tsx`)** — orden diseñado para NO caer en loops:

1. Sin `scc_token` → redirige a `/` (login).
2. **HU002**: si `requires_password_change === true` y la ruta actual ≠ `/cambiar-password` → fuerza `/cambiar-password` (prioridad sobre el rol).
3. **RBAC**: si la ruta declara `allowedRoles` y el `rol` no está incluido → redirige al "home" del rol vía `ROLE_HOME = { transito: '/dashboard', admin_scc: '/admin' }`; rol desconocido → `/`. La comparación `safeRoute !== location.pathname` corta cualquier ciclo.

**Rutas (`App.tsx`):**

- `/` → `LoginPage` (pública)
- `/dashboard` → `ProtectedRoute allowedRoles={['transito']}` → `DashboardPage`
- `/admin` → `ProtectedRoute allowedRoles={['admin_scc']}` → `AdminDashboardPage`
- `/cambiar-password` → `ProtectedRoute` (cualquier logueado) → `ChangePasswordPage`

**Validación de contraseña (HU002)** — checklist en vivo; al enviar dice qué falta:

- Mínimo 8 caracteres · una mayúscula (A-Z) · una minúscula (a-z) · un número (0-9) · un carácter especial (`/[^A-Za-z0-9]/`)
- "Nueva contraseña" === "Confirmar contraseña"
- Éxito → `sessionStorage['scc_flash']` = "Contraseña actualizada, vuelve a iniciar sesión." → `authService.logout()` (borra token + `window.location.href='/'`) → login muestra banner verde. Objetivo: forzar re-login para obtener un JWT nuevo con `requires_password_change=false`.

**Validación de placa (HU001):** regex `/^[A-HJ-NPR-Z0-9]{6,7}$/i` (6–7 alfanuméricos, sin I/O/Q/Ñ). Se normaliza (quita guiones/espacios, mayúsculas) antes de validar. Botón deshabilitado si no cumple (`canSubmit = isPlateValid && reason && photo && !loading`).

## 8. Estado del ETS: HUs cubiertas vs. pendientes

- ✅ **HU001** Registro y sincronización de infracciones (incluye alertas + validación de placa). ⚠️ Falta el **modo offline real** (cola local sin conexión) que pide la HU.
- ✅ **HU002** Autenticación + cambio de contraseña obligatorio (RBAC + validaciones).
- ✅ **HU006** Búsqueda/visualización (vista resumida en tabla + detallada slide-over). ⚠️ Falta el **filtro combinado múltiple (AND)** del criterio de aceptación.
- ⏳ Pendientes en `docs/HUs.md`: HU003 (grúa), HU004 (recordatorio), HU005/HU021 (apoyo medio ambiente), HU007/HU008 (modificación + auditoría), HU009 (zip evidencias), HU010 (estadísticas/KPIs), HU011–HU020 (integraciones SEMOVI/Finanzas, depósitos, conductor).

## 9. Supuestos / deuda técnica

- El endpoint `/auth/cambiar-password` (ruta, verbo POST, campo `nuevaContrasena`) fue asumido y luego confirmado. Si cambia, se ajusta solo en `authService.actualizarPassword`.
- No hay modo offline persistente todavía.
- Sin tests automatizados ni estado global (Zustand pospuesto).
- `tsc -b` pasa sin errores y sin lints en todo lo hecho.

---

## 10. Código fuente literal

> A continuación, el contenido íntegro y actual de cada archivo del proyecto.

### `package.json`

```json
{
  "name": "scc-frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "eslint .",
    "preview": "vite preview"
  },
  "dependencies": {
    "lucide-react": "^1.23.0",
    "react": "^19.2.7",
    "react-dom": "^19.2.7",
    "react-router-dom": "^6.30.4"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "@tailwindcss/vite": "^4.3.2",
    "@types/node": "^24.13.2",
    "@types/react": "^19.2.17",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^6.0.3",
    "eslint": "^10.6.0",
    "eslint-plugin-react-hooks": "^7.1.1",
    "eslint-plugin-react-refresh": "^0.5.3",
    "globals": "^17.7.0",
    "tailwindcss": "^4.3.2",
    "typescript": "~6.0.2",
    "typescript-eslint": "^8.62.0",
    "vite": "^8.1.1"
  }
}

```

### `vite.config.ts`

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})

```

### `tsconfig.json`

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}

```

### `tsconfig.app.json`

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023", "DOM"],
    "module": "esnext",
    "types": ["vite/client"],
    "allowArbitraryExtensions": true,
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "paths": {
      "@/*": ["./src/*"]
    },
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}

```

### `tsconfig.node.json`

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "types": ["node"],
    "skipLibCheck": true,

    /* Bundler mode */
    "module": "nodenext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts"]
}

```

### `index.html`

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <meta name="theme-color" content="#0a0b0f" />
    <meta name="color-scheme" content="dark" />
    <title>SCC · Iniciar sesión</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>

```

### `eslint.config.js`

```js
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
])

```

### `src/main.tsx`

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

```

### `src/index.css`

```css
@import 'tailwindcss';

/*
  Design system for SCC — a premium, minimalist, corporate B2B SaaS.
  Dark-first color tokens with subtle accents. Consumed via Tailwind utilities
  (e.g. bg-surface, text-fg-muted, border-line, text-accent).
*/
@theme {
  --font-sans:
    'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial,
    sans-serif;

  /* Neutral surfaces (dark) */
  --color-canvas: #0a0b0f;
  --color-surface: #101218;
  --color-surface-2: #161922;
  --color-elevated: #1c2029;

  /* Borders / hairlines */
  --color-line: #23262f;
  --color-line-strong: #2e323d;

  /* Foreground */
  --color-fg: #f4f5f7;
  --color-fg-muted: #a1a5b0;
  --color-fg-subtle: #6b6f7b;

  /* Accent — a restrained corporate indigo/blue */
  --color-accent: #6366f1;
  --color-accent-hover: #7c7ff5;
  --color-accent-soft: rgba(99, 102, 241, 0.12);
  --color-accent-ring: rgba(99, 102, 241, 0.35);

  /* Feedback */
  --color-danger: #f87171;

  --radius-xl: 1rem;
  --radius-2xl: 1.25rem;
}

@layer base {
  html {
    color-scheme: dark;
    -webkit-text-size-adjust: 100%;
  }

  body {
    margin: 0;
    min-height: 100svh;
    background-color: var(--color-canvas);
    color: var(--color-fg);
    font-family: var(--font-sans);
    font-synthesis: none;
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  /* Respect device safe areas (notch / dynamic island / home indicator)
     so the layout is flawless on iPhone 17 Pro Max and similar. */
  #root {
    min-height: 100svh;
    padding: env(safe-area-inset-top) env(safe-area-inset-right)
      env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  /* Neutralize the aggressive autofill styling in webkit for dark forms */
  input:-webkit-autofill,
  input:-webkit-autofill:hover,
  input:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--color-fg);
    -webkit-box-shadow: 0 0 0 1000px var(--color-surface-2) inset;
    caret-color: var(--color-fg);
    transition: background-color 9999s ease-in-out 0s;
  }
}

```

### `src/App.tsx`

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminDashboardPage from '@/pages/AdminDashboardPage';
import ChangePasswordPage from '@/pages/ChangePasswordPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['transito']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cambiar-password"
          element={
            <ProtectedRoute>
              <ChangePasswordPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

```

### `src/components/Logo.tsx`

```tsx
import { ShieldCheck } from 'lucide-react';

interface LogoProps {
  className?: string;
}

/**
 * Brand mark for SCC. A shield conveys security/authority for field officers,
 * paired with the product wordmark.
 */
export function Logo({ className }: LogoProps) {
  return (
    <div className={`flex items-center gap-3 ${className ?? ''}`}>
      <span className="grid size-11 place-items-center rounded-xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
        <ShieldCheck className="size-6 text-accent" strokeWidth={2} />
      </span>
      <div className="flex flex-col leading-none">
        <span className="text-lg font-semibold tracking-tight text-fg">SCC</span>
        <span className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          Sistema de Control
        </span>
      </div>
    </div>
  );
}

```

### `src/components/ProtectedRoute.tsx`

```tsx
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authService } from '@/services/authService';

/** Ruta donde el usuario cambia su contraseña preliminar (HU002). */
const PASSWORD_CHANGE_PATH = '/cambiar-password';

/**
 * Ruta "segura" a la que mandamos a cada rol cuando intenta entrar a una
 * sección que no le corresponde. Sirve como destino canónico por rol y evita
 * que un rol termine rebotando entre pantallas ajenas.
 */
const ROLE_HOME: Record<string, string> = {
  transito: '/dashboard',
  admin_scc: '/admin',
};

interface ProtectedRouteProps {
  children: ReactNode;
  /**
   * Roles autorizados para esta ruta. Si se omite, basta con estar autenticado
   * (útil para pantallas comunes como el cambio de contraseña).
   */
  allowedRoles?: string[];
}

/**
 * Guarda rutas privadas y aplica el control de acceso basado en roles (RBAC).
 *
 * Orden de las comprobaciones (importa para evitar bucles de redirección):
 *  1. Sin token → login (`/`).
 *  2. HU002: si el token exige cambio de contraseña y no estamos ya en
 *     `/cambiar-password`, se fuerza esa ruta.
 *  3. RBAC: si la ruta declara `allowedRoles` y el rol no encaja, se redirige
 *     al "home" del rol; si ese home es la ruta actual, se renderiza el
 *     contenido para no entrar en un ciclo.
 */
export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const location = useLocation();
  const token = authService.getToken();

  if (!token) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  const payload = authService.decodeToken();

  // HU002: cambio de contraseña obligatorio. Tiene prioridad sobre el RBAC:
  // hasta que no la cambie, el usuario solo puede estar en `/cambiar-password`.
  if (
    payload?.requires_password_change === true &&
    location.pathname !== PASSWORD_CHANGE_PATH
  ) {
    return <Navigate to={PASSWORD_CHANGE_PATH} replace />;
  }

  // RBAC: solo aplica si la ruta restringe por rol.
  if (allowedRoles && allowedRoles.length > 0) {
    const rol = payload?.rol;
    const isAllowed = Boolean(rol && allowedRoles.includes(rol));

    if (!isAllowed) {
      // Destino seguro según el rol; si no reconocemos el rol lo mandamos al
      // login. La comprobación `!== location.pathname` corta cualquier bucle.
      const safeRoute = (rol && ROLE_HOME[rol]) || '/';
      if (safeRoute !== location.pathname) {
        return <Navigate to={safeRoute} replace />;
      }
    }
  }

  return <>{children}</>;
}

```

### `src/services/authService.ts`

```ts
// src/services/authService.ts

const API_URL = 'https://scc-backend-878420104051.us-central1.run.app/api';

/**
 * Forma mínima del payload del JWT que la app necesita para el control de
 * acceso. Dejamos un índice abierto porque el token trae más campos (exp, sub,
 * etc.) que no consumimos aquí, pero podrían usarse más adelante.
 */
export interface TokenPayload {
  rol?: string;
  requires_password_change?: boolean;
  [key: string]: unknown;
}

/**
 * Decodifica (sin verificar la firma) el payload del JWT.
 *
 * La verificación de la firma es responsabilidad del backend; en el cliente
 * solo leemos los claims para tomar decisiones de enrutamiento (rol y si se
 * exige cambio de contraseña). Ante cualquier token ausente o malformado
 * devolvemos `null` para que quien lo consuma trate al usuario como no válido.
 */
function decodeJwt(token: string): TokenPayload | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;

    // JWT usa base64url; lo convertimos a base64 estándar antes de `atob`.
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((char) => '%' + ('00' + char.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );

    return JSON.parse(json) as TokenPayload;
  } catch {
    return null;
  }
}

export const authService = {
  login: async (placa_empleado: string, password: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ placa_empleado, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error al iniciar sesión');
      }

      // Guardamos el token en el almacenamiento del navegador
      localStorage.setItem('scc_token', data.token);
      localStorage.setItem('scc_user', JSON.stringify(data.usuario));

      return data;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  },

  logout: () => {
    localStorage.removeItem('scc_token');
    localStorage.removeItem('scc_user');
    window.location.href = '/';
  },

  getToken: () => {
    return localStorage.getItem('scc_token');
  },

  /**
   * Lee el JWT guardado en `localStorage` y devuelve su payload decodificado.
   * Devuelve `null` si no hay token o si no se puede decodificar.
   */
  decodeToken: (): TokenPayload | null => {
    const token = localStorage.getItem('scc_token');
    if (!token) return null;
    return decodeJwt(token);
  },

  /**
   * Actualiza la contraseña del usuario autenticado (HU002).
   *
   * Envía el JWT vigente en el header `Authorization` para que el backend sepa
   * a qué usuario le cambia la contraseña y marque `requires_password_change`
   * en `false`. Tras un cambio exitoso conviene cerrar sesión para forzar un
   * nuevo login y obtener un token limpio.
   *
   * El backend espera un `POST` con la nueva contraseña en la propiedad
   * `nuevaContrasena` (camelCase).
   */
  actualizarPassword: async (nuevaContrasena: string) => {
    const token = localStorage.getItem('scc_token');

    const response = await fetch(`${API_URL}/auth/cambiar-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ nuevaContrasena: nuevaContrasena }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error || 'No se pudo actualizar la contraseña. Intenta de nuevo.',
      );
    }

    return data;
  },
};
```

### `src/services/infraccionesService.ts`

```ts
// src/services/infraccionesService.ts

import { authService } from '@/services/authService';

const API_URL = 'https://scc-backend-878420104051.us-central1.run.app/api';

export interface InfraccionPayload {
  placa_vehiculo: string;
  motivo: string;
  // El backend acepta las coordenadas como string.
  latitud: number | string;
  longitud: number | string;
  offline_sync_id: string;
}

/** Registro creado por la base de datos, devuelto por /sync. */
export interface InfraccionSincronizada {
  id: string;
  offline_sync_id: string;
}

/**
 * Alerta de seguridad devuelta por el backend tras registrar una infracción
 * (p. ej. reporte de robo, adeudos o ameritar inmovilizador). El contrato puede
 * variar: a veces llega como texto simple y a veces como objeto con metadatos,
 * así que la tipamos de forma tolerante y la normalizamos en la UI.
 */
export interface AlertaObjeto {
  tipo?: string;
  mensaje?: string;
  descripcion?: string;
  nivel?: string;
  severidad?: string;
  gravedad?: string;
  [key: string]: unknown;
}

export type Alerta = string | AlertaObjeto;

/** Forma de la respuesta de éxito de /infracciones/sync. */
export interface SyncInfraccionesResponse {
  data: {
    sincronizadas: InfraccionSincronizada[];
    /**
     * Alertas del vehículo detonadas al guardar la infracción. Permiten avisar
     * al oficial si debe llamar a la grúa o colocar un inmovilizador (HU001).
     */
    alertas?: Alerta[];
  };
}

/** Estados posibles del ciclo de vida de una infracción. */
export type InfraccionEstado = 'pendiente' | 'procesada';

/** Infracción tal como la devuelve el listado del backend (GET /infracciones). */
export interface Infraccion {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  fecha_hora: string;
  oficial_id: string;
  estado: InfraccionEstado;
  /** Dirección legible geocodificada por el backend (nuevo campo, HU006). */
  direccion_formateada?: string;
  /** Coordenadas originales; usadas para el enlace a Google Maps. */
  latitud?: string | number;
  longitud?: string | number;
}

export const infraccionesService = {
  /**
   * Obtiene el listado completo de infracciones para el panel de supervisión.
   * Inyecta el JWT del usuario en el header Authorization.
   *
   * El backend puede devolver el arreglo directamente o envuelto en `{ data }`,
   * así que normalizamos ambos casos y siempre resolvemos un `Infraccion[]`.
   */
  getInfracciones: async (): Promise<Infraccion[]> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/infracciones`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudieron cargar las infracciones. Intenta de nuevo.',
      );
    }

    // Toleramos tanto `[...]` como `{ data: [...] }`.
    if (Array.isArray(result)) return result;
    if (Array.isArray(result?.data)) return result.data;

    return [];
  },

  /**
   * Descarga la evidencia fotográfica de una infracción de forma segura.
   *
   * El endpoint exige el JWT en el header, así que no podemos usar `<img src>`
   * directamente (no adjunta headers). En su lugar hacemos el fetch autenticado
   * y devolvemos el Blob para que el componente arme un object URL efímero.
   *
   * Lanza un error si la respuesta no es OK o si no es una imagen, para que la
   * UI muestre el placeholder de "sin evidencia".
   */
  getEvidenciaBlob: async (infraccionId: string): Promise<Blob> => {
    const token = authService.getToken();

    const response = await fetch(
      `${API_URL}/infracciones/${infraccionId}/evidencias`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error('No se pudo cargar la evidencia fotográfica.');
    }

    const blob = await response.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error('El recurso devuelto no es una imagen.');
    }

    return blob;
  },

  /**
   * Envía una o varias infracciones al endpoint de sincronización.
   * El backend espera SIEMPRE un arreglo, por eso envolvemos el payload en `[ data ]`.
   * Inyecta el JWT del oficial en el header Authorization.
   *
   * Devuelve el objeto completo de la respuesta (registro creado + alertas
   * detonadas) para que el llamador pueda extraer el ID de la infracción.
   */
  syncInfracciones: async (
    data: InfraccionPayload,
  ): Promise<SyncInfraccionesResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/infracciones/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      // El endpoint /sync espera un arreglo de objetos.
      body: JSON.stringify([data]),
    });

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudo registrar la infracción. Intenta de nuevo.',
      );
    }

    return result;
  },

  /**
   * Sube la evidencia fotográfica de una infracción ya creada.
   * Usa multipart/form-data con el archivo bajo la llave 'foto' (así lo espera
   * Multer en el backend).
   *
   * OJO: NO seteamos Content-Type manualmente; el navegador debe calcularlo
   * junto con el boundary del multipart automáticamente.
   */
  uploadEvidencia: async (infraccionId: string, imageBlob: Blob) => {
    const token = authService.getToken();

    const formData = new FormData();
    formData.append('foto', imageBlob);

    const response = await fetch(
      `${API_URL}/infracciones/${infraccionId}/evidencias`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      },
    );

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudo subir la evidencia fotográfica.',
      );
    }

    return result;
  },
};

```

### `src/pages/LoginPage.tsx`

```tsx
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IdCard,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';

export default function LoginPage() {
  const navigate = useNavigate();
  const [badge, setBadge] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Aviso "de una sola vez" tras acciones que recargan la app (p. ej. el cambio
  // de contraseña de la HU002). Lo leemos y lo limpiamos al montar.
  useEffect(() => {
    const flash = sessionStorage.getItem('scc_flash');
    if (flash) {
      setNotice(flash);
      sessionStorage.removeItem('scc_flash');
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authService.login(badge.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Credenciales incorrectas o error de red.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-svh w-full items-center justify-center overflow-hidden px-5 py-10 sm:px-6">
      {/* Ambient background — subtle radial glows for depth without noise. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60rem 60rem at 50% -20%, rgba(99,102,241,0.10), transparent 60%), radial-gradient(40rem 40rem at 100% 100%, rgba(99,102,241,0.06), transparent 60%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(60rem 40rem at 50% 0%, #000 30%, transparent 75%)',
        }}
      />

      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center sm:mb-10">
          <Logo />
        </div>

        {/* Card — subtle glassmorphism with a soft diffused shadow. */}
        <section className="rounded-2xl border border-line bg-surface/70 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          <header className="mb-7 space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[1.7rem]">
              Iniciar sesión
            </h1>
            <p className="text-sm text-fg-muted">
              Accede con tu placa de empleado para continuar.
            </p>
          </header>

          {notice && (
            <p
              role="status"
              className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
            >
              <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} />
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field
              id="badge"
              label="Placa de empleado"
              icon={<IdCard className="size-5" strokeWidth={1.75} />}
            >
              <input
                id="badge"
                name="badge"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Ej. TRANS-001"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                required
                className="w-full bg-transparent py-3.5 pr-4 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            <Field
              id="password"
              label="Contraseña"
              icon={<Lock className="size-5" strokeWidth={1.75} />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="grid place-items-center rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-fg-muted focus-visible:text-fg-muted focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-5" strokeWidth={1.75} />
                  )}
                </button>
              }
            >
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-base font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  Verificando…
                </>
              ) : (
                <>
                  Ingresar
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <a
              href="#"
              className="text-sm font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </a>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-fg-subtle">
          Uso exclusivo del personal autorizado · SCC © {new Date().getFullYear()}
        </p>
      </div>
    </main>
  );
}

interface FieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

/** Labeled input shell with a leading icon and optional trailing control. */
function Field({ id, label, icon, trailing, children }: FieldProps) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-fg-muted"
      >
        {label}
      </label>
      <div className="group relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
        <span className="pointer-events-none absolute left-3.5 text-fg-subtle transition-colors group-focus-within:text-accent">
          {icon}
        </span>
        {children}
        {trailing && <span className="pr-2">{trailing}</span>}
      </div>
    </div>
  );
}
```

### `src/pages/DashboardPage.tsx`

```tsx
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  FileWarning,
  Camera,
  ChevronDown,
  LogOut,
  Send,
  CheckCircle2,
  X,
  Loader2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  LayoutDashboard,
  Siren,
  OctagonAlert,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  infraccionesService,
  type Alerta,
} from '@/services/infraccionesService';

/**
 * Promesa alrededor de la API nativa de geolocalización para poder usarla con
 * async/await. Pide la ubicación de alta precisión (GPS del dispositivo).
 */
function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este dispositivo no soporta geolocalización.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
  });
}


const INFRACTION_REASONS = [
  'Estacionamiento en lugar prohibido',
  'Exceso de velocidad',
  'No respetar señal de alto',
  'Invasión de carril exclusivo',
  'Documentación vencida',
  'Uso de teléfono al conducir',
  'No portar cinturón de seguridad',
];

/**
 * Regla de negocio para la placa del vehículo:
 * - 6 a 7 caracteres alfanuméricos (los guiones se limpian antes de validar).
 * - Se excluyen I, O, Q (y Ñ, que no cae en A-Z) para evitar confusiones
 *   visuales: A-H, J-N (sin I), P y R-Z (sin O ni Q).
 */
const PLACA_REGEX = /^[A-HJ-NPR-Z0-9]{6,7}$/i;

/** Quita guiones y espacios, y normaliza a mayúsculas. */
function normalizePlaca(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

/**
 * Alerta ya normalizada para pintar en la UI: un mensaje legible y una
 * severidad que decide el color (rojo peligro vs. ámbar advertencia).
 */
type AlertSeverity = 'danger' | 'warning';

interface AlertaView {
  message: string;
  severity: AlertSeverity;
}

// Situaciones que exigen acción física inmediata (grúa / inmovilizador) → rojo.
const DANGER_KEYWORDS = [
  'robo',
  'inmoviliz',
  'asegura',
  'grúa',
  'grua',
  'arrastre',
  'detenc',
  'orden',
];

/** Extrae un texto legible de una alerta (venga como string u objeto). */
function alertaMessage(alerta: Alerta): string {
  if (typeof alerta === 'string') return alerta;
  return (
    alerta.mensaje ||
    alerta.descripcion ||
    alerta.tipo ||
    'Alerta de seguridad del vehículo'
  );
}

/**
 * Deriva la severidad. Priorizamos el campo explícito del backend
 * (nivel/severidad/gravedad); si no viene, la inferimos por palabras clave.
 * Ante la duda, marcamos peligro: es más seguro sobre-avisar al oficial.
 */
function alertaSeverity(alerta: Alerta): AlertSeverity {
  const explicit =
    typeof alerta === 'object'
      ? String(
          alerta.nivel ?? alerta.severidad ?? alerta.gravedad ?? '',
        ).toLowerCase()
      : '';

  if (['baja', 'media', 'advertencia', 'warning', 'low', 'medium'].includes(explicit))
    return 'warning';
  if (
    ['alta', 'critica', 'crítica', 'critical', 'high', 'peligro', 'danger'].includes(
      explicit,
    )
  )
    return 'danger';

  const text = alertaMessage(alerta).toLowerCase();
  if (DANGER_KEYWORDS.some((keyword) => text.includes(keyword))) return 'danger';
  // Adeudos "a secas" (sin inmovilizador) son relevantes, pero menos urgentes.
  if (text.includes('adeudo')) return 'warning';
  return 'danger';
}

function toAlertaView(alerta: Alerta): AlertaView {
  return {
    message: alertaMessage(alerta),
    severity: alertaSeverity(alerta),
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [plate, setPlate] = useState('');
  const [reason, setReason] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // Alertas de seguridad del vehículo devueltas por el backend al registrar
  // (robo, adeudos, ameritar inmovilizador…). Guían la acción del oficial.
  const [alertas, setAlertas] = useState<AlertaView[]>([]);
  // Cuando el texto se sincroniza pero la evidencia falla, guardamos el folio y
  // el archivo para poder reintentar sólo la subida de la foto.
  const [pendingEvidencia, setPendingEvidencia] = useState<{
    id: string;
    file: File;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleLogout() {
    authService.logout();
  }

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      setPhoto(URL.createObjectURL(file));
    }
  }

  function resetForm() {
    setPlate('');
    setReason('');
    setPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    setAlertas([]);
    setPendingEvidencia(null);

    // La foto vive como URL temporal (preview), pero el archivo real lo
    // leemos directo del input para poder enviarlo como Blob en el multipart.
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setError('Adjunta la evidencia fotográfica antes de registrar.');
      return;
    }

    // ID de deduplicación offline; lo usamos también para casar la infracción
    // creada en la respuesta del backend.
    const offlineSyncId = crypto.randomUUID();

    setLoading(true);

    try {
      // Ubicación real del dispositivo (GPS) al momento de registrar.
      const position = await getCurrentPosition();

      // Paso 1: registrar los datos de la infracción y detonar alertas.
      setStatusText('Registrando datos…');
      const syncResult = await infraccionesService.syncInfracciones({
        placa_vehiculo: normalizedPlate,
        motivo: reason,
        // El backend espera las coordenadas como string.
        latitud: position.coords.latitude.toString(),
        longitud: position.coords.longitude.toString(),
        offline_sync_id: offlineSyncId,
      });

      // HU001: si el backend detonó alertas (robo, adeudos, inmovilizador…),
      // las capturamos de inmediato para avisar al oficial. Lo hacemos aquí,
      // antes de subir la foto, para que la alerta se muestre aunque la
      // evidencia falle: la seguridad del oficial no depende de esa subida.
      setAlertas((syncResult.data.alertas ?? []).map(toAlertaView));

      // Casamos por offline_sync_id el registro creado para leer su id real.
      const infraccionId = syncResult.data.sincronizadas.find(
        (item) => item.offline_sync_id === offlineSyncId,
      )?.id;

      if (!infraccionId) {
        throw new Error(
          'La infracción se registró, pero no se recibió su folio para adjuntar la evidencia.',
        );
      }

      // Paso 2: subir la evidencia fotográfica a la infracción recién creada.
      // Si esto falla, el texto YA quedó registrado: ofrecemos reintentar la foto.
      try {
        setStatusText('Subiendo evidencia…');
        await infraccionesService.uploadEvidencia(infraccionId, file);
        resetForm();
        setSuccess(true);
      } catch {
        resetForm();
        setPendingEvidencia({ id: infraccionId, file });
      }
    } catch (err) {
      if (err instanceof GeolocationPositionError) {
        setError(
          'No pudimos obtener tu ubicación. Activa el GPS y concede permisos de ubicación.',
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al registrar la infracción.',
        );
      }
    } finally {
      setLoading(false);
      setStatusText('');
    }
  }

  /** Reintenta subir SÓLO la evidencia de una infracción ya registrada. */
  async function handleRetryEvidencia() {
    if (!pendingEvidencia) return;
    setError(null);
    setLoading(true);
    setStatusText('Subiendo evidencia…');
    try {
      await infraccionesService.uploadEvidencia(
        pendingEvidencia.id,
        pendingEvidencia.file,
      );
      setPendingEvidencia(null);
      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir la evidencia. Intenta de nuevo.',
      );
    } finally {
      setLoading(false);
      setStatusText('');
    }
  }

  const normalizedPlate = normalizePlaca(plate);
  const isPlateValid = PLACA_REGEX.test(normalizedPlate);
  // Sólo mostramos el error cuando el usuario ya escribió algo inválido.
  const showPlateError = plate.trim().length > 0 && !isPlateValid;

  const canSubmit = Boolean(isPlateValid && reason && photo) && !loading;

  return (
    <div className="min-h-svh w-full">
      <Header onLogout={handleLogout} onAdmin={() => navigate('/admin')} />

      <main className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU001
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Captura de infracción
          </h1>
          <p className="text-sm text-fg-muted">
            Registra la falta y adjunta la evidencia fotográfica.
          </p>
        </div>

        <section className="rounded-2xl border border-line bg-surface/70 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Placa del vehículo */}
            <div className="space-y-2">
              <label
                htmlFor="plate"
                className="block text-sm font-medium text-fg-muted"
              >
                Placa del vehículo
              </label>
              <div
                className={`group relative flex items-center rounded-xl border bg-surface-2/60 transition-colors focus-within:ring-2 ${
                  showPlateError
                    ? 'border-danger/50 focus-within:border-danger/60 focus-within:ring-danger/30'
                    : 'border-line focus-within:border-accent/60 focus-within:ring-accent-ring'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-3.5 transition-colors ${
                    showPlateError
                      ? 'text-danger'
                      : 'text-fg-subtle group-focus-within:text-accent'
                  }`}
                >
                  <Car className="size-5" strokeWidth={1.75} />
                </span>
                <input
                  id="plate"
                  name="plate"
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Ej. ABC-123-D"
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  required
                  aria-invalid={showPlateError}
                  aria-describedby={showPlateError ? 'plate-error' : undefined}
                  className="w-full bg-transparent py-3.5 pr-4 pl-11 text-base tracking-wider text-fg uppercase outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-fg-subtle"
                />
              </div>
              {showPlateError && (
                <p id="plate-error" className="text-xs text-danger">
                  Formato inválido. Usa 6-7 caracteres sin I, O, Q, Ñ.
                </p>
              )}
            </div>

            {/* Motivo de infracción */}
            <div className="space-y-2">
              <label
                htmlFor="reason"
                className="block text-sm font-medium text-fg-muted"
              >
                Motivo de infracción
              </label>
              <div className="group relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
                <span className="pointer-events-none absolute left-3.5 text-fg-subtle transition-colors group-focus-within:text-accent">
                  <FileWarning className="size-5" strokeWidth={1.75} />
                </span>
                <select
                  id="reason"
                  name="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  className={`w-full appearance-none bg-transparent py-3.5 pr-10 pl-11 text-base outline-none ${
                    reason ? 'text-fg' : 'text-fg-subtle'
                  }`}
                >
                  <option value="" disabled>
                    Selecciona un motivo
                  </option>
                  {INFRACTION_REASONS.map((item) => (
                    <option key={item} value={item} className="bg-elevated text-fg">
                      {item}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3.5 text-fg-subtle">
                  <ChevronDown className="size-5" strokeWidth={1.75} />
                </span>
              </div>
            </div>

            {/* Captura de evidencia */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-fg-muted">
                Evidencia fotográfica
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />

              {photo ? (
                <div className="relative overflow-hidden rounded-xl border border-line">
                  <img
                    src={photo}
                    alt="Evidencia capturada"
                    className="aspect-video w-full object-cover"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-fg backdrop-blur-sm">
                    <CheckCircle2 className="size-3.5 text-accent" />
                    Evidencia lista
                  </div>
                  <div className="absolute right-2 bottom-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-fg backdrop-blur-sm transition-colors hover:bg-black/80"
                    >
                      Reemplazar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      aria-label="Quitar evidencia"
                      className="grid place-items-center rounded-lg bg-black/60 p-1.5 text-fg backdrop-blur-sm transition-colors hover:bg-black/80"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-2/40 px-4 py-10 text-center transition-colors hover:border-accent/50 hover:bg-accent-soft active:scale-[0.99]"
                >
                  <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
                    <Camera className="size-7 text-accent" strokeWidth={1.75} />
                  </span>
                  <span className="space-y-0.5">
                    <span className="block text-base font-semibold text-fg">
                      Capturar evidencia
                    </span>
                    <span className="block text-sm text-fg-muted">
                      Toca para abrir la cámara
                    </span>
                  </span>
                </button>
              )}
            </div>

            {alertas.length > 0 && <CriticalAlertCard alertas={alertas} />}

            {success && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm font-medium text-fg"
              >
                <CheckCircle2 className="size-5 shrink-0 text-accent" />
                Infracción registrada y sincronizada con la nube.
              </p>
            )}

            {pendingEvidencia && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-200"
              >
                <p className="flex items-start gap-2">
                  <AlertTriangle className="size-5 shrink-0 text-amber-400" />
                  <span>
                    Infracción registrada (Folio: {pendingEvidencia.id}), pero
                    falló la subida de evidencia. Reintenta enviar la foto.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={handleRetryEvidencia}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 py-2.5 text-sm font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {statusText || 'Reintentando…'}
                    </>
                  ) : (
                    <>
                      <RefreshCw className="size-4" strokeWidth={2} />
                      Reintentar envío de evidencia
                    </>
                  )}
                </button>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                <AlertCircle className="size-5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-4 text-base font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  {statusText || 'Procesando…'}
                </>
              ) : (
                <>
                  <Send className="size-5" strokeWidth={2} />
                  Registrar infracción
                </>
              )}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

interface CriticalAlertCardProps {
  alertas: AlertaView[];
}

/**
 * Tarjeta de alerta crítica (HU001). Se muestra tras registrar la infracción
 * cuando el backend devuelve alertas del vehículo, para que el oficial sepa de
 * inmediato si debe llamar a la grúa o colocar un inmovilizador.
 *
 * Toma un tono rojo (peligro) si alguna alerta es crítica; de lo contrario,
 * ámbar (advertencia). Cada alerta se colorea según su propia severidad.
 */
function CriticalAlertCard({ alertas }: CriticalAlertCardProps) {
  const hasDanger = alertas.some((alerta) => alerta.severity === 'danger');

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`space-y-3.5 rounded-xl border p-4 shadow-lg backdrop-blur-sm sm:p-5 ${
        hasDanger
          ? 'border-danger/40 bg-danger/10 shadow-danger/10'
          : 'border-amber-500/40 bg-amber-500/10 shadow-amber-500/10'
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`relative grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${
            hasDanger
              ? 'bg-danger/15 ring-danger/40'
              : 'bg-amber-500/15 ring-amber-500/40'
          }`}
        >
          <span
            aria-hidden
            className={`absolute inset-0 animate-ping rounded-xl opacity-40 ${
              hasDanger ? 'bg-danger/30' : 'bg-amber-500/30'
            }`}
          />
          <Siren
            className={`relative size-6 ${
              hasDanger ? 'text-danger' : 'text-amber-400'
            }`}
            strokeWidth={2}
          />
        </span>
        <div className="min-w-0">
          <h2
            className={`text-base font-semibold tracking-tight ${
              hasDanger ? 'text-danger' : 'text-amber-300'
            }`}
          >
            {hasDanger
              ? 'Alerta crítica del vehículo'
              : 'Advertencia del vehículo'}
          </h2>
          <p className="text-sm text-fg-muted">
            Atiende esto antes de retirarte del lugar.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {alertas.map((alerta, index) => (
          <li
            key={`${alerta.message}-${index}`}
            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium ${
              alerta.severity === 'danger'
                ? 'border-danger/30 bg-danger/10 text-danger'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            {alerta.severity === 'danger' ? (
              <OctagonAlert
                className="mt-px size-4.5 shrink-0"
                strokeWidth={2}
              />
            ) : (
              <AlertTriangle className="mt-px size-4.5 shrink-0" strokeWidth={2} />
            )}
            <span>{alerta.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
  onAdmin: () => void;
}

function Header({ onLogout, onAdmin }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          {/* Acceso temporal al panel de supervisión (facilita pruebas de HU006). */}
          <button
            type="button"
            onClick={onAdmin}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
          >
            <LayoutDashboard className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Panel admin</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-none active:scale-[0.98]"
          >
            <LogOut className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
}
```

### `src/pages/AdminDashboardPage.tsx`

```tsx
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  Loader2,
  RefreshCw,
  AlertCircle,
  Inbox,
  ShieldAlert,
  Eye,
  X,
  Hash,
  Car,
  FileWarning,
  Calendar,
  MapPin,
  ExternalLink,
  ImageOff,
  ClipboardList,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  infraccionesService,
  type Infraccion,
} from '@/services/infraccionesService';

/**
 * Formatea la fecha/hora ISO a un formato corto y legible en español.
 * Si el valor no es una fecha válida, devuelve el original para no romper la UI.
 */
function formatFecha(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Folio corto derivado del UUID (primeros 8 caracteres, en mayúsculas). */
function toFolio(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/** Ordena las infracciones de más recientes a más antiguas. */
function sortByRecent(data: Infraccion[]): Infraccion[] {
  return [...data].sort(
    (a, b) =>
      new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime(),
  );
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : 'Ocurrió un error al cargar las infracciones.';
}

/**
 * Arma el enlace a Google Maps. Preferimos las coordenadas exactas; si no
 * vienen, buscamos por la dirección formateada. Devuelve `null` si no hay nada
 * con qué ubicar el vehículo.
 */
function buildMapsUrl(infraccion: Infraccion): string | null {
  const { latitud, longitud, direccion_formateada } = infraccion;
  const hasCoords =
    latitud !== undefined &&
    latitud !== null &&
    String(latitud).trim() !== '' &&
    longitud !== undefined &&
    longitud !== null &&
    String(longitud).trim() !== '';

  if (hasCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`;
  }
  if (direccion_formateada) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      direccion_formateada,
    )}`;
  }
  return null;
}

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [infracciones, setInfracciones] = useState<Infraccion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Vista detallada (slide-over). `selected` controla el montaje del panel y
  // `panelOpen` dispara la transición de entrada/salida.
  const [selected, setSelected] = useState<Infraccion | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const openDetail = useCallback((infraccion: Infraccion) => {
    setSelected(infraccion);
    // Montamos primero en la posición cerrada y, en el siguiente frame,
    // activamos la clase "abierto" para que la transición se anime con fluidez.
    requestAnimationFrame(() => setPanelOpen(true));
  }, []);

  const closeDetail = useCallback(() => setPanelOpen(false), []);

  // Se llama cuando termina la animación de salida: recién ahí desmontamos.
  const handlePanelClosed = useCallback(() => setSelected(null), []);

  // Carga inicial: patrón async con bandera de cancelación para evitar
  // actualizar el estado si el componente se desmonta (o el doble montaje de
  // StrictMode) antes de que resuelva la petición.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await infraccionesService.getInfracciones();
        if (active) setInfracciones(sortByRecent(data));
      } catch (err) {
        if (active) setError(toErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Recarga manual (botón "Actualizar" y reintento tras error). Al dispararse
  // desde eventos del usuario, sí podemos actualizar el estado de inmediato.
  const reload = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await infraccionesService.getInfracciones();
      setInfracciones(sortByRecent(data));
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  function handleLogout() {
    authService.logout();
  }

  return (
    <div className="min-h-svh w-full">
      <Header
        onLogout={handleLogout}
        onBack={() => navigate('/dashboard')}
      />

      <main className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              HU006 · Supervisión
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Dashboard de administrador
            </h1>
            <p className="text-sm text-fg-muted">
              Monitorea todas las infracciones que ingresan en tiempo real.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {!loading && !error && (
              <span className="hidden text-sm text-fg-muted sm:inline">
                <span className="font-semibold text-fg">
                  {infracciones.length}
                </span>{' '}
                {infracciones.length === 1 ? 'registro' : 'registros'}
              </span>
            )}
            <button
              type="button"
              onClick={() => reload(true)}
              disabled={loading || refreshing}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>
        </div>

        <section className="overflow-hidden rounded-2xl border border-line bg-surface/70 shadow-2xl shadow-black/40 backdrop-blur-xl">
          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={() => reload()} />
          ) : infracciones.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              {/* Tabla — visible en tablet/desktop */}
              <div className="hidden md:block">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs font-medium tracking-wider text-fg-subtle uppercase">
                      <th className="px-5 py-3.5">Folio</th>
                      <th className="px-5 py-3.5">Placa</th>
                      <th className="px-5 py-3.5">Motivo</th>
                      <th className="px-5 py-3.5">Fecha</th>
                      <th className="px-5 py-3.5">Estado</th>
                      <th className="px-5 py-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {infracciones.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-line/60 transition-colors last:border-0 hover:bg-surface-2/40"
                      >
                        <td className="px-5 py-4">
                          <span className="font-mono text-xs tracking-wider text-fg-muted">
                            #{toFolio(item.id)}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className="font-semibold tracking-wide text-fg tabular-nums">
                            {item.placa_vehiculo}
                          </span>
                        </td>
                        <td className="max-w-xs px-5 py-4">
                          <span className="block truncate text-fg-muted">
                            {item.motivo}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-fg-muted">
                          {formatFecha(item.fecha_hora)}
                        </td>
                        <td className="px-5 py-4">
                          <EstadoBadge estado={item.estado} />
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => openDetail(item)}
                            title="Ver detalles"
                            aria-label={`Ver detalles de la infracción ${item.placa_vehiculo}`}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.97]"
                          >
                            <Eye className="size-4" strokeWidth={2} />
                            <span>Ver detalles</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Lista de tarjetas — optimizada para iPhone / pantallas chicas */}
              <ul className="divide-y divide-line/60 md:hidden">
                {infracciones.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openDetail(item)}
                      aria-label={`Ver detalles de la infracción ${item.placa_vehiculo}`}
                      className="w-full p-4 text-left transition-colors hover:bg-surface-2/40 focus-visible:bg-surface-2/40 focus-visible:outline-none active:bg-surface-2/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-base font-semibold tracking-wide text-fg">
                            {item.placa_vehiculo}
                          </p>
                          <p className="truncate text-sm text-fg-muted">
                            {item.motivo}
                          </p>
                        </div>
                        <EstadoBadge estado={item.estado} />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-fg-subtle">
                        <span className="font-mono tracking-wider">
                          #{toFolio(item.id)}
                        </span>
                        <span className="flex items-center gap-3">
                          <span>{formatFecha(item.fecha_hora)}</span>
                          <Eye className="size-4 text-fg-muted" strokeWidth={2} />
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>

      {selected && (
        <DetailSlideOver
          infraccion={selected}
          open={panelOpen}
          onClose={closeDetail}
          onClosed={handlePanelClosed}
        />
      )}
    </div>
  );
}

interface DetailSlideOverProps {
  infraccion: Infraccion;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
}

/**
 * Panel lateral (slide-over) con la vista detallada de una infracción (HU006).
 *
 * La animación es puramente CSS: al montar entra por la derecha y, al cerrar,
 * `onTransitionEnd` avisa al padre para desmontar recién cuando termina la
 * transición de salida (así no se corta a medias).
 */
function DetailSlideOver({
  infraccion,
  open,
  onClose,
  onClosed,
}: DetailSlideOverProps) {
  // Cerrar con Escape y bloquear el scroll del fondo mientras está abierto.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Vista detallada de la infracción"
    >
      <div
        aria-hidden
        onClick={onClose}
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && !open) onClosed();
        }}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl shadow-black/60 transition-transform duration-300 ease-out will-change-transform ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              Vista detallada
            </p>
            <h2 className="truncate text-lg font-semibold tracking-tight text-fg">
              {infraccion.placa_vehiculo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-surface-2/60 text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.97]"
          >
            <X className="size-4.5" strokeWidth={2} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <InfraccionDetail infraccion={infraccion} />
        </div>
      </div>
    </div>
  );
}

interface InfraccionDetailProps {
  infraccion: Infraccion;
}

function InfraccionDetail({ infraccion }: InfraccionDetailProps) {
  const mapsUrl = buildMapsUrl(infraccion);

  return (
    <div className="space-y-6">
      <dl className="space-y-3">
        <DetailRow icon={<Hash className="size-4.5" strokeWidth={2} />} label="Folio">
          <span className="font-mono text-sm tracking-wider text-fg">
            #{toFolio(infraccion.id)}
          </span>
        </DetailRow>
        <DetailRow icon={<Car className="size-4.5" strokeWidth={2} />} label="Placa">
          <span className="font-semibold tracking-wide text-fg">
            {infraccion.placa_vehiculo}
          </span>
        </DetailRow>
        <DetailRow
          icon={<FileWarning className="size-4.5" strokeWidth={2} />}
          label="Motivo"
        >
          <span className="text-fg">{infraccion.motivo}</span>
        </DetailRow>
        <DetailRow
          icon={<Calendar className="size-4.5" strokeWidth={2} />}
          label="Fecha"
        >
          <span className="text-fg">{formatFecha(infraccion.fecha_hora)}</span>
        </DetailRow>
        <DetailRow
          icon={<ClipboardList className="size-4.5" strokeWidth={2} />}
          label="Estado"
        >
          <EstadoBadge estado={infraccion.estado} />
        </DetailRow>
      </dl>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
          Ubicación exacta
        </h3>
        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="group flex items-start gap-3 rounded-xl border border-line bg-surface-2/60 px-4 py-3 transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none"
          >
            <MapPin
              className="mt-0.5 size-5 shrink-0 text-accent"
              strokeWidth={2}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-fg">
                {infraccion.direccion_formateada ?? 'Ver ubicación en el mapa'}
              </span>
              <span className="mt-1 flex items-center gap-1 text-xs font-medium text-accent">
                Abrir en Google Maps
                <ExternalLink className="size-3.5" strokeWidth={2} />
              </span>
            </span>
          </a>
        ) : (
          <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
            Ubicación no disponible.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
          Evidencia fotográfica
        </h3>
        <EvidenceImage infraccionId={infraccion.id} />
      </div>
    </div>
  );
}

interface DetailRowProps {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}

function DetailRow({ icon, label, children }: DetailRowProps) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2/60 text-fg-subtle ring-1 ring-inset ring-line">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          {label}
        </dt>
        <dd className="mt-0.5 break-words">{children}</dd>
      </div>
    </div>
  );
}

interface EvidenceImageProps {
  infraccionId: string;
}

/**
 * Carga la evidencia de forma segura: hace un fetch autenticado (el endpoint
 * exige el token), crea un object URL efímero y lo libera al desmontar. Si algo
 * falla, muestra un placeholder gris.
 */
function EvidenceImage({ infraccionId }: EvidenceImageProps) {
  const [phase, setPhase] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await infraccionesService.getEvidenciaBlob(infraccionId);
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (active) setPhase('error');
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [infraccionId]);

  if (phase === 'error') {
    return <EvidencePlaceholder />;
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-2/60">
      {phase === 'loading' && (
        <div className="absolute inset-0 grid place-items-center">
          <Loader2 className="size-6 animate-spin text-fg-subtle" strokeWidth={2} />
        </div>
      )}
      {src && (
        <img
          src={src}
          alt="Evidencia fotográfica de la infracción"
          onLoad={() => setPhase('loaded')}
          onError={() => setPhase('error')}
          className={`size-full object-cover transition-opacity duration-300 ${
            phase === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

function EvidencePlaceholder() {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2/40 text-center">
      <ImageOff className="size-8 text-fg-subtle" strokeWidth={1.5} />
      <p className="text-sm font-medium text-fg-muted">
        Sin evidencia fotográfica
      </p>
    </div>
  );
}

interface EstadoBadgeProps {
  estado: string;
}

/**
 * Pill de estado con colores sutiles acordes al sistema de diseño:
 * ámbar para 'pendiente', verde para 'procesada', gris para lo desconocido.
 */
function EstadoBadge({ estado }: EstadoBadgeProps) {
  const styles: Record<string, string> = {
    pendiente: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    procesada: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  };
  const dotStyles: Record<string, string> = {
    pendiente: 'bg-amber-400',
    procesada: 'bg-emerald-400',
  };

  const key = estado?.toLowerCase();
  const badgeClass =
    styles[key] ?? 'border-line-strong bg-surface-2 text-fg-muted';
  const dotClass = dotStyles[key] ?? 'bg-fg-subtle';
  const label = estado
    ? estado.charAt(0).toUpperCase() + estado.slice(1)
    : 'Desconocido';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${badgeClass}`}
    >
      <span className={`size-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" strokeWidth={2} />
      <p className="text-sm text-fg-muted">Cargando infracciones…</p>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
        <Inbox className="size-7 text-accent" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">Sin infracciones</p>
        <p className="text-sm text-fg-muted">
          Aún no hay registros para mostrar.
        </p>
      </div>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-danger/10 ring-1 ring-inset ring-danger/30">
        <ShieldAlert className="size-7 text-danger" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">
          No se pudieron cargar los datos
        </p>
        <p className="flex items-center justify-center gap-1.5 text-sm text-fg-muted">
          <AlertCircle className="size-4 shrink-0 text-danger" />
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
      >
        <RefreshCw className="size-4" strokeWidth={2} />
        Reintentar
      </button>
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
  onBack: () => void;
}

function Header({ onLogout, onBack }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3.5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
          >
            <ArrowLeft className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Captura</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-none active:scale-[0.98]"
          >
            <LogOut className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
}

```

### `src/pages/ChangePasswordPage.tsx`

```tsx
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Check,
  X,
  Circle,
  AlertCircle,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';

/**
 * Reglas de seguridad de la contraseña (HU002). Son las validaciones
 * "universales": longitud mínima y presencia de mayúscula, minúscula, número y
 * carácter especial. Cada regla expone su propio test para poder mostrarle al
 * usuario, en vivo, exactamente qué le falta.
 */
const PASSWORD_RULES: { id: string; label: string; test: (v: string) => boolean }[] = [
  { id: 'length', label: 'Mínimo 8 caracteres', test: (v) => v.length >= 8 },
  { id: 'uppercase', label: 'Una letra mayúscula (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { id: 'lowercase', label: 'Una letra minúscula (a-z)', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label: 'Un número (0-9)', test: (v) => /\d/.test(v) },
  {
    id: 'special',
    label: 'Un carácter especial (!@#$%…)',
    test: (v) => /[^A-Za-z0-9]/.test(v),
  },
];

/**
 * Pantalla de cambio de contraseña obligatorio (HU002).
 *
 * Valida en el cliente que la nueva contraseña cumpla los criterios de
 * seguridad y coincida con su confirmación. Al guardarla con éxito, destruye la
 * sesión (para forzar un nuevo JWT con `requires_password_change = false`) y
 * regresa al login mostrando un mensaje de éxito.
 */
export default function ChangePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Evaluamos cada regla en cada render para reflejar el estado en vivo.
  const ruleResults = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) })),
    [password],
  );
  const allRulesOk = ruleResults.every((rule) => rule.ok);
  const passwordsMatch = password.length > 0 && password === confirm;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    setError(null);

    if (!allRulesOk) {
      const missing = ruleResults
        .filter((rule) => !rule.ok)
        .map((rule) => rule.label.toLowerCase());
      setError(`A tu contraseña le falta: ${missing.join(', ')}.`);
      return;
    }

    if (!passwordsMatch) {
      setError('Las contraseñas no coinciden. Verifica que sean idénticas.');
      return;
    }

    setLoading(true);
    try {
      await authService.actualizarPassword(password);
      // Guardamos el aviso para mostrarlo tras el redirect. Usamos sessionStorage
      // porque `logout()` recarga la página y perderíamos el estado del router.
      sessionStorage.setItem(
        'scc_flash',
        'Contraseña actualizada, vuelve a iniciar sesión.',
      );
      // Destruye el token y redirige a `/`; el próximo login traerá un JWT
      // nuevo con `requires_password_change = false`.
      authService.logout();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la contraseña. Intenta de nuevo.',
      );
      setLoading(false);
    }
  }

  const showMismatch = confirm.length > 0 && !passwordsMatch;

  return (
    <main className="relative flex min-h-svh w-full items-center justify-center overflow-hidden px-5 py-10 sm:px-6">
      {/* Fondo ambiental — mismos glows radiales que el login para coherencia. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60rem 60rem at 50% -20%, rgba(99,102,241,0.10), transparent 60%), radial-gradient(40rem 40rem at 100% 100%, rgba(99,102,241,0.06), transparent 60%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(60rem 40rem at 50% 0%, #000 30%, transparent 75%)',
        }}
      />

      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center sm:mb-10">
          <Logo />
        </div>

        <section className="rounded-2xl border border-line bg-surface/70 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          <header className="mb-7 space-y-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
              <ShieldCheck className="size-6 text-accent" strokeWidth={2} />
            </span>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[1.7rem]">
                Cambia tu contraseña
              </h1>
              <p className="text-sm text-fg-muted">
                Por seguridad, define una nueva contraseña antes de continuar.
              </p>
            </div>
          </header>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field
              id="new-password"
              label="Nueva contraseña"
              icon={<Lock className="size-5" strokeWidth={1.75} />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="grid place-items-center rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-fg-muted focus-visible:text-fg-muted focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-5" strokeWidth={1.75} />
                  )}
                </button>
              }
            >
              <input
                id="new-password"
                name="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="password-requirements"
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {/* Checklist de requisitos — se actualiza en vivo mientras escribe. */}
            <ul id="password-requirements" className="grid gap-2 sm:grid-cols-2">
              {ruleResults.map((rule) => (
                <Requirement key={rule.id} ok={rule.ok} showAsError={submitted}>
                  {rule.label}
                </Requirement>
              ))}
            </ul>

            <Field
              id="confirm-password"
              label="Confirmar contraseña"
              icon={<Lock className="size-5" strokeWidth={1.75} />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={
                    showConfirm ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="grid place-items-center rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-fg-muted focus-visible:text-fg-muted focus-visible:outline-none"
                >
                  {showConfirm ? (
                    <EyeOff className="size-5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-5" strokeWidth={1.75} />
                  )}
                </button>
              }
            >
              <input
                id="confirm-password"
                name="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {showMismatch && (
              <p className="flex items-center gap-1.5 text-sm text-danger">
                <AlertCircle className="size-4 shrink-0" strokeWidth={2} />
                Las contraseñas no coinciden.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-base font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  Guardando…
                </>
              ) : (
                <>
                  Guardar contraseña
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>
        </section>

        <p className="mt-8 text-center text-xs text-fg-subtle">
          Uso exclusivo del personal autorizado · SCC © {new Date().getFullYear()}
        </p>
      </div>
    </main>
  );
}

interface RequirementProps {
  ok: boolean;
  /** Cuando el usuario ya intentó enviar, los requisitos sin cumplir van en rojo. */
  showAsError: boolean;
  children: ReactNode;
}

/** Ítem del checklist de requisitos con su indicador de estado. */
function Requirement({ ok, showAsError, children }: RequirementProps) {
  const tone = ok
    ? 'text-emerald-300'
    : showAsError
      ? 'text-danger'
      : 'text-fg-subtle';

  return (
    <li className={`flex items-center gap-2 text-xs ${tone}`}>
      {ok ? (
        <Check className="size-3.5 shrink-0" strokeWidth={2.5} />
      ) : showAsError ? (
        <X className="size-3.5 shrink-0" strokeWidth={2.5} />
      ) : (
        <Circle className="size-3.5 shrink-0" strokeWidth={2} />
      )}
      <span>{children}</span>
    </li>
  );
}

interface FieldProps {
  id: string;
  label: string;
  icon: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}

/** Shell de input con etiqueta, icono principal y control opcional a la derecha. */
function Field({ id, label, icon, trailing, children }: FieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-fg-muted">
        {label}
      </label>
      <div className="group relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
        <span className="pointer-events-none absolute left-3.5 text-fg-subtle transition-colors group-focus-within:text-accent">
          {icon}
        </span>
        {children}
        {trailing && <span className="pr-2">{trailing}</span>}
      </div>
    </div>
  );
}

```

---

## 11. Historias de Usuario (docs/HUs.md)

```markdown
## HU001 Registro y sincronización de infracciones

**Descripción**
Como oficial de tránsito, quiero capturar infracciones con la placa, seleccionar un motivo de infracción, adjuntar fotos tomadas por la cámara como evidencia y obtener la ubicación de la evidencia de infracción. Requiero que la infracción se envíe a la SSC, en caso de no contar con conexión a internet, se debe guardar la infracción localmente hasta que se recupera la conexión (una vez recuperada la conexión se envía). Requiero que el sistema me alerte si un vehículo debe ser inmovilizado, si tiene reporte de robo o adeudos después de guardar la infracción.

**Servicio Asociado**
SRV1.1

**Criterios de aceptación**
- Si todos los campos se encuentran llenos, y se encuentra con conexión a internet, se deberá enviar la infracción al servidor central.
- Si no se encuentran todos los campos llenos no se puede guardar y/o enviar la infracción.
- Se debe permitir al oficial seguir capturando infracciones cuando no hay conexión.

---

## HU002 Autenticación y control de sesión

**Descripción**
Como Oficial de Tránsito autorizado, quiero iniciar sesión de forma segura con mi placa y contraseña, garantizando el acceso en un único dispositivo a la vez manteniendo la sesión durante 8 horas. Al iniciar sesión por primera vez debo actualizar la contraseña preliminar por una contraseña segura.

**Servicio Asociado**
SRV1.3

**Criterios de aceptación**
- Al dar los datos correctos de placa y contraseña, se crea un variable de sesión, y se elimina cualquier otra sesión activa.
- Si la nueva contraseña cumple con las restricciones de una contraseña (caracteres especiales, mayúsculas, longitud, etc.), se deberá actualizar su contraseña, y se emitirá un mensaje de éxito.

---

## HU003 Solicitud y priorización de grúa

**Descripción**
Como oficial de tránsito, quiero poder solicitar una grúa cuando la infracción lo amerite, la grúa debe ser asignada automáticamente según la ubicación. Y quiero conocer el estado de mi solicitud (pendiente, en camino, asignado, etc.), así como los datos de la grúa.
En caso de que no se encuentre disponible la llegada de una grúa dentro de 15 minutos. Debo ser notificado del retraso, y dado la opción de crear un temporizador de 2 horas como recordatorio (en caso de que se involucre un inmovilizador).

**Servicio Asociado**
SRV1.2

**Criterios de aceptación**
- Al finalizar la solicitud, se emite una notificación a la grúa del arrastre.
- El sistema deberá priorizar la solicitud primeramente por el tipo de infracción y secundariamente por la cercanía de la grúa.
- Para la gestión de las solicitudes, la prioridad es la siguiente: Tipo de infracción (parquímetros, cajones de servicios especiales, cajones para residentes con permiso), cercanía geográfica. Si existen dos solicitudes con la misma infracción y distancia, se asignará la grúa a la solicitud que entró primero al sistema.
- Se pueden visualizar datos asociados a la grúa.
- Se puede ver el estado de solicitud de la grúa.
- Si no hay disponibilidad de grúas, se deberá iniciar un temporizador en caso de que involucre un inmovilizador. De lo contrario solamente se deberá notificar del retraso.
- Al terminar el temporizador, deberá existir la opción de volver a solicitar una grúa. Este ya no será posible retrasar.

---

## HU004 Recordatorio de seguimiento de grúa

**Descripción**
Como oficial de tránsito en espera, requiero que después de colocar un inmovilizador al vehículo, poder configurar un recordatorio si no hay grúas disponibles durante los primeros 15 minutos de haberla solicitado, para asegurar que el vehículo no sea retirado por el conductor y poder atender otras tareas mientras espero a la grúa.

**Servicio Asociado**
SRV1.4

**Criterios de aceptación**
- La opción de crear un recordatorio aparece si una grúa tarda más de 15 minutos en llegar.
- Permite activar un temporizador de 2 horas como recordatorio.
- Notifica al oficial con la ubicación y detalles de la infracción al finalizar el tiempo.

---

## HU005 Recibir solicitudes de apoyo de agentes de medio ambiente

**Descripción**
Como oficial de tránsito, quiero recibir notificaciones cuando un oficial de medio ambiente solicite apoyo cercano, para acudir a terminar el proceso de infracción correspondiente.

**Servicio Asociado**
SRV1.5

**Criterios de aceptación**
- Recibe notificaciones de solicitud de apoyo enviadas por oficiales de medio ambiente (vía API).
- Cuando el oficial selecciona la opción "Aceptar apoyo", el sistema debe trazar una ruta hacia el oficial de medio ambiente y notificar al oficial de medio ambiente que la ayuda está en camino.

---

## HU006 Búsqueda y visualización de infracciones

**Descripción**
Como administrador del SCC, quiero realizar búsquedas de infracciones combinando múltiples criterios (AND) y tener dos modos de visualización (resumida y detallada) para localizar una infracción rápidamente y acceder a los detalles (incluyendo placa, fecha, ubicación, motivo, evidencias, y si se encuentra en depósito) cuando sea necesario.

**Servicio Asociado**
SRV2.1

**Criterios de aceptación**
- La búsqueda permite combinar múltiples filtros (AND).
- Existe una vista resumida con placa, fecha y ubicación.
- Existe una vista detallada con más información de la infracción (placa, fecha, ubicación, motivo, evidencias, si se encuentra en depósito, etc).

---

## HU007 Modificación de infracciones

**Descripción**
Como administrador del SCC, quiero corregir errores mínimos en la información de una infracción, tales como errores en la placa (máximo 2-3 caracteres si la evidencia lo permite), también poder anular infracciones que lo requieran, siempre bajo un proceso de autorización. Cada cambio se registra para que sea posible realizar una auditoría.

**Servicio Asociado**
SRV2.1

**Criterios de aceptación**
- Permite correcciones menores en la placa (e.g., 2-3 caracteres).
- La anulación de una infracción requiere autorización.
- Se genera un registro de auditoría.

---

## HU008 Auditoría de cambios de una infracción

**Descripción**
Como administrador del SCC, quiero consultar el historial de modificaciones de cualquier infracción para saber exactamente qué datos se modificaron, fecha, hora, y quién realizó el cambio, asegurando la trazabilidad y autorización a sus correspondientes.

**Servicio Asociado**
SRV2.2

**Criterios de aceptación**
- Se registra y muestra la información de: qué se modificó, cuándo y por quién.

---

## HU009 Generación de carpeta de evidencias

**Descripción**
Como administrador del SCC, quiero crear automáticamente una carpeta de evidencias (como zip) directamente desde la vista detallada de una infracción, para almacenar de forma estructurada toda la información y archivos multimedia relacionados (fotografías).

**Servicio Asociado**
SRV2.3

**Criterios de aceptación**
- La carpeta de evidencias se genera desde la vista de la infracción. Que incluye información de la infracción, y las evidencias fotográficas.

---

## HU010 Visualización de estadísticas de infracciones

**Descripción**
Como administrador del SCC, quiero un módulo de estadísticas e indicadores clave (KPIs) para visualizar información agregada y clara sobre la incidencia, tipos, ubicaciones y tendencias de las infracciones, además de una gráfica por cada categoría principal, para permitir analizar el panorama general, identificar patrones críticos y soportar la toma de decisiones estratégicas.

**Servicio Asociado**
SRV2.4

**Criterios de aceptación**
- El sistema provee un módulo para visualizar las estadísticas e indicadores clave.
- Gráfica: Infracciones por zona (identificar puntos claves donde más infracciones de realizan).
- Gráfica: Infracciones por edad (Identificar qué grupo de edad es el más afectado).
- Gráfica: Infracciones por tipo (Identificar el tipo de infracción que más se comete).

---

## HU011 Recepción de infracciones desde SEMOVI

**Descripción**
Como SEMOVI, quiero transmitir los datos para generar nuevas infracciones al SCC, estos deberán ser validados y registrados en el sistema de infracciones del SSC.

**Servicio Asociado**
SRV3.1

**Criterios de aceptación**
- El SCC valida y registra correctamente la infracción recibida.

---

## HU012 Registro de arrastre y recepción de evidencias de Grúas

**Descripción**
Como operador de grúa, quiero realizar el registro de arrastre, capturando el estado inicial del vehículo y las evidencias del traslado, con el fin de asegurar la trazabilidad del proceso. Para asociar correctamente la infracción, el sistema debe comunicar los datos de la infracción original y los datos del vehículo.

**Servicio Asociado**
SRV3.2

**Criterios de aceptación**
- El SCC asocia y almacena correctamente las evidencias recibidas con la infracción.
- El sistema debe presentar un checklist obligatorio que incluya el estado de cristales, carrocería, luces y objetos visibles, asegurando que el registro sea exhaustivo antes de iniciar el traslado.
- El sistema debe enviar una notificación al SCC para actualizar el estatus a "En traslado/Entrada a depósito".

---

## HU013 Reporte de capacidad de depósito

**Descripción**
Como SSC, quiero conocer la ocupación actual de cada corralón, para optimizar la asignación de grúas y evitar la saturación de los depósitos.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando se realice la consulta al sistema, se debe mostrar la capacidad disponible de los depósitos cercanos.

---

## HU014 Registro de ingreso a depósito

**Descripción**
Como encargado de corralón, quiero registrar el ingreso de un vehículo y generar un folio de entrada asociado a la placa, para llevar una trazabilidad del vehículo.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando el vehículo entra al depósito, se genera el registro, entonces el sistema debe validar que el folio sea único y que un mismo número de placa no pueda tener dos folios de ingreso.

---

## HU015 Gestión de egreso y actualización de estatus

**Descripción**
Como encargado de corralón, quiero registrar la salida de un vehículo, para que el sistema de la SSC sepa que el auto ya no se encuentra en el corralón.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando se confirma el egreso, el estatus del vehículo se actualiza a "Fuera de depósito".

---

## HU016 Consulta de datos estadísticos para SEMOVI

**Descripción**
Como sistema de SEMOVI, quiero solicitar y recibir datos brutos de infracciones (sin agrupar) para poder realizar análisis estadísticos e independientes fuera de la plataforma SCC.

**Servicio Asociado**
SRV3.4

**Criterios de aceptación**
- La consulta devuelve los datos de infracciones sin agrupar.

---

## HU017 Comunicación de líneas de captura con Finanzas

**Descripción**
Como SSC, quiero solicitar las líneas de captura de pago a la Secretaría de Finanzas brindando los datos de la placa y el motivo de la infracción, para permitir que el ciudadano realice el pago correspondiente de la sanción de forma correcta.

**Servicio Asociado**
SRV3.5

**Criterios de aceptación**
- Se recibe la línea de captura de forma correcta entre los sistemas.

---

## HU018 Consulta de pagos pendientes e historial y pagos

**Descripción**
Como conductor, quiero consultar mi historial completo de infracciones y el estado de sus pagos correspondientes.

**Servicio Asociado**
SRV4.1

**Criterios de aceptación**
- Muestra un listado de pagos pendientes.
- Muestra un listado del historial completo de infracciones.

---

## HU019 Envío y seguimiento de quejas

**Descripción**
Como conductor, quiero tener un mecanismo para presentar una queja si considero que una infracción no tiene evidencias suficientes, y poder consultar el estatus de mi queja para hacer un seguimiento.

**Servicio Asociado**
SRV4.2

**Criterios de aceptación**
- Permite el registro de una queja.
- Muestra el estatus actual (Recibida, En revisión, Resuelta).
- El estatus de la queja se actualiza correctamente.

---

## HU020 Notificación de nuevas infracciones

**Descripción**
Como conductor, quiero ser notificado (vía web) cada vez que se registre una nueva infracción asociada a mis datos vehiculares, asegurando que siempre tenga un conocimiento oportuno de la multa.

**Servicio Asociado**
SRV4.3

**Criterios de aceptación**
- Notifica a través de un aviso en la plataforma web.
- Envía un correo de notificación a la dirección registrada. (opcional a realizar)

---

## HU021 Solicitud de apoyo desde Medio Ambiente

**Descripción**
Como oficial de medio ambiente, quiero enviar una solicitud de apoyo al oficial de tránsito a través del sistema, para que un oficial de tránsito acuda a finalizar un proceso de infracción.

**Servicio Asociado**
SRV1.5

**Criterios de aceptación**
- El sistema debe capturar automáticamente su ubicación.
- El sistema debe confirmar al agente que su solicitud ha sido enviada y está en espera de asignación.
```
