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
  operador_grua: '/grua',
  encargado_deposito: '/deposito',
  medio_ambiente: '/medio-ambiente',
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
