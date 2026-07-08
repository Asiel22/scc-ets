import type { Request, Response } from 'express';
import {
  GruasError,
  gruasService,
  type GruasErrorCode,
} from '../services/gruas.service.js';

const GRUAS_ERROR_STATUS: Record<GruasErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  SOLICITUD_NOT_FOUND: 404,
  FORBIDDEN: 403,
  SOLICITUD_DUPLICADA: 409,
  INVALID_STATUS: 409,
  RECORDATORIO_NO_DISPONIBLE: 409,
  // 502 Bad Gateway: el algoritmo se modela como un motor externo de logística.
  ALGORITHM_ERROR: 502,
};

function handleGruasError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof GruasError) {
    const status = GRUAS_ERROR_STATUS[error.code];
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
    error: 'Error interno al solicitar la grúa.',
  });
}

export async function solicitarGruaController(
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

  const infraccionId = req.params.id;
  if (typeof infraccionId !== 'string' || infraccionId.length === 0) {
    res.status(400).json({
      success: false,
      error: 'El parámetro id de la infracción es requerido.',
    });
    return;
  }

  try {
    const { infraccion, logistica, requiere_temporizador } =
      await gruasService.solicitarGrua(infraccionId, req.user.id);
    res.status(200).json({
      success: true,
      data: { infraccion, logistica, requiere_temporizador },
    });
  } catch (error) {
    handleGruasError(error, res, 'solicitarGrua');
  }
}

export async function crearSolicitudGruaController(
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
    const result = await gruasService.crearSolicitudGrua(req.body, {
      id: req.user.id,
      rol: req.user.rol,
    });
    res.status(201).json({
      success: true,
      message: 'Solicitud de grúa registrada correctamente',
      data: result,
    });
  } catch (error) {
    handleGruasError(error, res, 'crearSolicitudGrua');
  }
}

export async function obtenerEstadoSolicitudGruaController(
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

  const solicitudId = req.params.id;
  if (typeof solicitudId !== 'string' || solicitudId.length === 0) {
    res.status(400).json({
      success: false,
      error: 'El parámetro id de la solicitud es requerido.',
    });
    return;
  }

  try {
    const data = await gruasService.obtenerEstadoSolicitudGrua(solicitudId, {
      id: req.user.id,
      rol: req.user.rol,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleGruasError(error, res, 'obtenerEstadoSolicitudGrua');
  }
}

export async function activarRecordatorioGruaController(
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

  const solicitudId = req.params.id;
  if (typeof solicitudId !== 'string' || solicitudId.length === 0) {
    res.status(400).json({
      success: false,
      error: 'El parámetro id de la solicitud es requerido.',
    });
    return;
  }

  try {
    const data = await gruasService.activarRecordatorioGrua(
      solicitudId,
      { id: req.user.id, rol: req.user.rol },
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Recordatorio de grúa activado correctamente',
      data,
    });
  } catch (error) {
    handleGruasError(error, res, 'activarRecordatorioGrua');
  }
}
