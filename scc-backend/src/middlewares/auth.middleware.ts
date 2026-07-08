import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { usuarios, type Usuario } from '../db/schema.js';

export interface AuthTokenPayload extends JwtPayload {
  id: string;
  userId: string;
  device_id: string;
  rol: Usuario['rol'];
  requires_password_change: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: Usuario;
      auth?: AuthTokenPayload;
    }
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.header('Authorization');

  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      code: 'TOKEN_MISSING',
      error: 'Token no proporcionado.',
    });
    return;
  }

  const token = header.slice('Bearer '.length).trim();

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('[authMiddleware] JWT_SECRET no está definido.');
    res.status(500).json({
      success: false,
      code: 'CONFIG_ERROR',
      error: 'Configuración del servidor incompleta.',
    });
    return;
  }

  let payload: AuthTokenPayload;
  try {
    payload = jwt.verify(token, secret) as AuthTokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        error: 'La sesión ha expirado. Inicia sesión nuevamente.',
      });
      return;
    }
    res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      error: 'Token inválido.',
    });
    return;
  }

  if (!payload.userId || !payload.device_id) {
    res.status(401).json({
      success: false,
      code: 'MALFORMED_TOKEN',
      error: 'Token mal formado.',
    });
    return;
  }

  const [usuario] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.id, payload.userId))
    .limit(1);

  if (!usuario || !usuario.activo) {
    res.status(401).json({
      success: false,
      code: 'USER_NOT_FOUND',
      error: 'Usuario no encontrado o inactivo.',
    });
    return;
  }

  if (usuario.device_id !== payload.device_id) {
    res.status(401).json({
      success: false,
      code: 'INVALID_SESSION',
      error: 'Sesión inválida: se inició sesión desde otro dispositivo.',
    });
    return;
  }

  req.user = usuario;
  req.auth = payload;
  next();
}
