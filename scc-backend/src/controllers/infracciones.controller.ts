import type { Request, Response } from 'express';
import {
  InfraccionesError,
  infraccionesService,
  type InfraccionesErrorCode,
} from '../services/infracciones.service.js';

const INFRACCIONES_ERROR_STATUS: Record<InfraccionesErrorCode, number> = {
  VALIDATION_ERROR: 400,
  EMPTY_PAYLOAD: 400,
  INVALID_PAYLOAD: 400,
  DUPLICATE_SYNC_IDS: 409,
};

function handleInfraccionesError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof InfraccionesError) {
    const status = INFRACCIONES_ERROR_STATUS[error.code];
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
    error: 'Error interno al sincronizar las infracciones.',
  });
}

export async function syncInfracciones(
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
    const result = await infraccionesService.syncOffline(
      req.body,
      req.user.id,
    );
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleInfraccionesError(error, res, 'syncInfracciones');
  }
}

export async function getInfracciones(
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
    const data = await infraccionesService.listarInfracciones();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleInfraccionesError(error, res, 'getInfracciones');
  }
}
