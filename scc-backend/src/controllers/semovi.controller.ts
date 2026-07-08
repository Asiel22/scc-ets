import type { Request, Response } from 'express';
import {
  SemoviError,
  semoviService,
  type SemoviErrorCode,
} from '../services/semovi.service.js';

const SEMOVI_ERROR_STATUS: Record<SemoviErrorCode, number> = {
  VALIDATION_ERROR: 400,
  SISTEMA_NO_DISPONIBLE: 503,
};

function handleSemoviError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof SemoviError) {
    const status = SEMOVI_ERROR_STATUS[error.code];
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
    error: 'Error interno al registrar la infracción de SEMOVI.',
  });
}

export async function recibirInfraccionController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const result = await semoviService.recibirInfraccion(req.body);

    if (result.idempotente) {
      res.status(200).json({
        success: true,
        message: 'Evento SEMOVI ya registrado previamente.',
        data: {
          infraccion: result.infraccion,
          camara_id: result.camara_id,
          idempotente: true,
          evidencia_registrada: result.evidencia_registrada,
        },
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: 'Infracción automática registrada correctamente.',
      data: {
        infraccion: result.infraccion,
        camara_id: result.camara_id,
        idempotente: false,
        evidencia_registrada: result.evidencia_registrada,
      },
    });
  } catch (error) {
    handleSemoviError(error, res, 'recibirInfraccion');
  }
}

export async function obtenerEstadisticasSemoviController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await semoviService.obtenerEstadisticas(req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleSemoviError(error, res, 'obtenerEstadisticas');
  }
}
