import type { Request, Response } from 'express';
import {
  QuejasError,
  quejasService,
  type QuejasErrorCode,
} from '../services/quejas.service.js';

const QUEJAS_ERROR_STATUS: Record<QuejasErrorCode, number> = {
  VALIDATION_ERROR: 400,
  QUEJA_NOT_FOUND: 404,
  INFRACCION_NOT_FOUND: 404,
  FORBIDDEN: 403,
  INVALID_STATUS: 409,
  PLACA_NO_COINCIDE: 409,
  FOLIO_AMBIGUO: 409,
};

function handleQuejasError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof QuejasError) {
    const status = QUEJAS_ERROR_STATUS[error.code];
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
    error: 'Error interno al procesar la queja.',
  });
}

export async function crearQuejaController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await quejasService.crearQueja(req.body);
    res.status(201).json({
      success: true,
      message:
        'Tu queja fue registrada correctamente. Conserva el identificador para dar seguimiento.',
      data,
    });
  } catch (error) {
    handleQuejasError(error, res, 'crearQueja');
  }
}

export async function obtenerQuejaController(
  req: Request,
  res: Response,
): Promise<void> {
  const quejaId = req.params.id;
  if (typeof quejaId !== 'string' || quejaId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id de la queja es requerido.',
    });
    return;
  }

  try {
    const actor = req.user
      ? { id: req.user.id, rol: req.user.rol }
      : undefined;
    const data = await quejasService.obtenerQueja(quejaId, actor);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleQuejasError(error, res, 'obtenerQueja');
  }
}

export async function listarQuejasController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      code: 'UNAUTHENTICATED',
      error: 'No autenticado.',
    });
    return;
  }

  try {
    const data = await quejasService.listarQuejas(
      { id: req.user.id, rol: req.user.rol },
      req.query,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleQuejasError(error, res, 'listarQuejas');
  }
}

export async function actualizarEstatusQuejaController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      code: 'UNAUTHENTICATED',
      error: 'No autenticado.',
    });
    return;
  }

  const quejaId = req.params.id;
  if (typeof quejaId !== 'string' || quejaId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id de la queja es requerido.',
    });
    return;
  }

  try {
    const data = await quejasService.actualizarEstatusQueja(
      quejaId,
      { id: req.user.id, rol: req.user.rol },
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Estatus de la queja actualizado correctamente.',
      data,
    });
  } catch (error) {
    handleQuejasError(error, res, 'actualizarEstatusQueja');
  }
}
