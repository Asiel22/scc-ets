import type { NextFunction, Request, Response } from 'express';
import type { Role } from '../db/schema.js';

/**
 * Control de acceso basado en roles (RBAC).
 *
 * Devuelve un middleware que exige que el usuario autenticado tenga uno de los
 * roles permitidos. Debe montarse SIEMPRE después de `authMiddleware`, ya que
 * depende de que `req.user` esté poblado.
 *
 * @param rolesPermitidos Lista blanca de roles autorizados para la ruta.
 */
export function requireRoles(rolesPermitidos: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        code: 'UNAUTHENTICATED',
        error: 'No autenticado.',
      });
      return;
    }

    if (!rolesPermitidos.includes(req.user.rol)) {
      res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'No cuentas con los permisos necesarios para esta acción.',
      });
      return;
    }

    next();
  };
}
