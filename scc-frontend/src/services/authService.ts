// src/services/authService.ts

import { API_URL } from '@/config/api';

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