import type { Request, Response } from 'express';
import {
  AuthError,
  authService,
  type AuthErrorCode,
} from '../services/auth.service.js';

const AUTH_ERROR_STATUS: Record<AuthErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INVALID_CREDENTIALS: 401,
  USER_INACTIVE: 403,
  USER_NOT_FOUND: 401,
  INVALID_SESSION: 401,
  CONFIG_ERROR: 500,
};

function handleAuthError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof AuthError) {
    const status = AUTH_ERROR_STATUS[error.code];
    res.status(status).json({
      success: false,
      code: error.code,
      error: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
    return;
  }

  console.error(`[${context}] Error inesperado:`, error);
  res.status(500).json({
    success: false,
    error: 'Error interno del servidor.',
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const result = await authService.login(req.body);
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleAuthError(error, res, 'login');
  }
}

export async function updatePassword(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user || !req.auth) {
    res.status(401).json({
      success: false,
      error: 'No autenticado.',
    });
    return;
  }

  try {
    const result = await authService.updatePassword(
      req.user.id,
      req.auth.device_id,
      req.body?.new_password,
    );
    res.status(200).json({
      success: true,
      message: 'Contraseña actualizada correctamente.',
      ...result,
    });
  } catch (error) {
    handleAuthError(error, res, 'updatePassword');
  }
}

export async function cambiarPassword(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'No autenticado.',
    });
    return;
  }

  try {
    const result = await authService.cambiarPassword(
      req.user.id,
      req.body?.nuevaContrasena,
    );
    res.status(200).json({
      success: true,
      message: 'Contraseña actualizada correctamente.',
      ...result,
    });
  } catch (error) {
    handleAuthError(error, res, 'cambiarPassword');
  }
}

export async function logoutController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'No autenticado.',
    });
    return;
  }

  try {
    await authService.logout(req.user.id);
    res.status(200).json({
      success: true,
      message: 'Sesión cerrada exitosamente.',
    });
  } catch (error) {
    handleAuthError(error, res, 'logout');
  }
}
