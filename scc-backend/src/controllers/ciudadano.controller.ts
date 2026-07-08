import type { Request, Response } from 'express';
import {
  CiudadanoError,
  ciudadanoService,
  type CiudadanoErrorCode,
} from '../services/ciudadano.service.js';

const CIUDADANO_ERROR_STATUS: Record<CiudadanoErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  LINEA_NOT_FOUND: 404,
  INVALID_STATUS: 409,
  PLACA_NO_COINCIDE: 409,
  INTERNAL_ERROR: 500,
};

function handleCiudadanoError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof CiudadanoError) {
    const status = CIUDADANO_ERROR_STATUS[error.code];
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
    code: 'INTERNAL_ERROR',
    error: 'Error interno al procesar la solicitud ciudadana.',
  });
}

function obtenerPlacaParam(req: Request, res: Response): string | null {
  const placa = req.params.placa;
  if (typeof placa !== 'string' || placa.trim().length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro placa es requerido.',
    });
    return null;
  }

  return placa;
}

export async function listarInfraccionesCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const placa = obtenerPlacaParam(req, res);
  if (!placa) {
    return;
  }

  try {
    const data = await ciudadanoService.listarInfraccionesPorPlaca(
      placa,
      req.query,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleCiudadanoError(error, res, 'listarInfraccionesCiudadano');
  }
}

export async function listarNotificacionesCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const placa = obtenerPlacaParam(req, res);
  if (!placa) {
    return;
  }

  try {
    const data = await ciudadanoService.listarNotificacionesPorPlaca(
      placa,
      req.query,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleCiudadanoError(error, res, 'listarNotificacionesCiudadano');
  }
}

export async function marcarNotificacionesVistasCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const placa = obtenerPlacaParam(req, res);
  if (!placa) {
    return;
  }

  try {
    const data = await ciudadanoService.marcarNotificacionesVistas(
      placa,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Notificaciones marcadas como vistas.',
      data,
    });
  } catch (error) {
    handleCiudadanoError(error, res, 'marcarNotificacionesVistasCiudadano');
  }
}

export async function generarLineaCapturaCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const placa = obtenerPlacaParam(req, res);
  if (!placa) {
    return;
  }

  try {
    const data = await ciudadanoService.generarLineaCapturaPorPlaca(
      placa,
      req.body,
    );
    res.status(data.idempotente ? 200 : 201).json({
      success: true,
      message: data.idempotente
        ? 'Ya existe una línea de captura vigente para esta infracción.'
        : 'Línea de captura generada correctamente.',
      data,
    });
  } catch (error) {
    handleCiudadanoError(error, res, 'generarLineaCapturaCiudadano');
  }
}

export async function crearQuejaCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const placa = obtenerPlacaParam(req, res);
  if (!placa) {
    return;
  }

  try {
    const data = await ciudadanoService.crearQuejaPorPlaca(placa, req.body);
    res.status(201).json({
      success: true,
      message:
        'Tu queja fue registrada correctamente. Conserva el identificador para dar seguimiento.',
      data,
    });
  } catch (error) {
    handleCiudadanoError(error, res, 'crearQuejaCiudadano');
  }
}

function obtenerLineaParam(req: Request, res: Response): string | null {
  const linea = req.params.linea;
  if (typeof linea !== 'string' || linea.trim().length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro linea es requerido.',
    });
    return null;
  }

  return linea;
}

export async function registrarPagoDemoCiudadanoController(
  req: Request,
  res: Response,
): Promise<void> {
  const linea = obtenerLineaParam(req, res);
  if (!linea) {
    return;
  }

  try {
    const data = await ciudadanoService.registrarPagoDemo(linea, req.body);
    res.status(200).json({
      success: true,
      message: data.idempotente
        ? 'La línea de captura ya estaba pagada.'
        : 'Pago demo registrado correctamente.',
      data,
    });
  } catch (error) {
    handleCiudadanoError(error, res, 'registrarPagoDemoCiudadano');
  }
}
