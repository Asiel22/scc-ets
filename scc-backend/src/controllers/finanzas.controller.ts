import type { Request, Response } from 'express';
import {
  FinanzasError,
  finanzasService,
  type FinanzasErrorCode,
} from '../services/finanzas.service.js';

const FINANZAS_ERROR_STATUS: Record<FinanzasErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  LINEA_NOT_FOUND: 404,
  INVALID_STATUS: 409,
  FORBIDDEN: 403,
  INTERNAL_ERROR: 500,
};

function handleFinanzasError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof FinanzasError) {
    const status = FINANZAS_ERROR_STATUS[error.code];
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
    error: 'Error interno al procesar la operación de finanzas.',
  });
}

function requireAuthUser(req: Request, res: Response) {
  if (!req.user) {
    res.status(401).json({
      success: false,
      code: 'UNAUTHENTICATED',
      error: 'No autenticado.',
    });
    return null;
  }

  return { id: req.user.id, rol: req.user.rol };
}

export async function generarLineaCapturaController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthUser(req, res);
  if (!actor) {
    return;
  }

  try {
    const data = await finanzasService.generarLineaCaptura(actor, req.body);
    res.status(data.idempotente ? 200 : 201).json({
      success: true,
      message: data.idempotente
        ? 'Ya existe una línea de captura vigente para esta infracción.'
        : 'Línea de captura generada correctamente.',
      data,
    });
  } catch (error) {
    handleFinanzasError(error, res, 'generarLineaCaptura');
  }
}

export async function consultarLineaCapturaController(
  req: Request,
  res: Response,
): Promise<void> {
  const linea = req.params.linea;
  if (typeof linea !== 'string' || linea.trim().length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro linea es requerido.',
    });
    return;
  }

  try {
    const data = await finanzasService.consultarLineaCaptura(linea);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleFinanzasError(error, res, 'consultarLineaCaptura');
  }
}

export async function listarPagosController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthUser(req, res);
  if (!actor) {
    return;
  }

  try {
    const data = await finanzasService.listarPagos(actor, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleFinanzasError(error, res, 'listarPagos');
  }
}

export async function simularPagoController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthUser(req, res);
  if (!actor) {
    return;
  }

  const linea = req.params.linea;
  if (typeof linea !== 'string' || linea.trim().length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro linea es requerido.',
    });
    return;
  }

  try {
    const data = await finanzasService.simularPago(actor, linea, req.body);
    res.status(200).json({
      success: true,
      message: data.idempotente
        ? 'La línea de captura ya estaba pagada.'
        : 'Pago simulado correctamente.',
      data,
    });
  } catch (error) {
    handleFinanzasError(error, res, 'simularPago');
  }
}

export async function listarHistorialController(
  req: Request,
  res: Response,
): Promise<void> {
  const actor = requireAuthUser(req, res);
  if (!actor) {
    return;
  }

  try {
    const data = await finanzasService.listarHistorial(actor, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleFinanzasError(error, res, 'listarHistorial');
  }
}
