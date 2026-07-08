import type { Request, Response } from 'express';
import {
  MedioAmbienteError,
  medioAmbienteService,
  type MedioAmbienteErrorCode,
} from '../services/medio-ambiente.service.js';

const MEDIO_AMBIENTE_ERROR_STATUS: Record<MedioAmbienteErrorCode, number> = {
  VALIDATION_ERROR: 400,
  SOLICITUD_NOT_FOUND: 404,
  FORBIDDEN: 403,
  INVALID_STATUS: 409,
};

function handleMedioAmbienteError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof MedioAmbienteError) {
    const status = MEDIO_AMBIENTE_ERROR_STATUS[error.code];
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
    error: 'Error interno al procesar la solicitud de apoyo.',
  });
}

function requireUser(req: Request, res: Response) {
  if (!req.user) {
    res.status(401).json({
      success: false,
      code: 'UNAUTHENTICATED',
      error: 'No autenticado.',
    });
    return null;
  }
  return req.user;
}

export async function crearSolicitudApoyoController(
  req: Request,
  res: Response,
): Promise<void> {
  const usuario = requireUser(req, res);
  if (!usuario) {
    return;
  }

  try {
    const data = await medioAmbienteService.crearSolicitudApoyo(
      { id: usuario.id, rol: usuario.rol },
      req.body,
    );
    res.status(201).json({
      success: true,
      message: data.mensaje_confirmacion,
      data: {
        solicitud: data.solicitud,
      },
    });
  } catch (error) {
    handleMedioAmbienteError(error, res, 'crearSolicitudApoyo');
  }
}

export async function listarSolicitudesApoyoController(
  req: Request,
  res: Response,
): Promise<void> {
  const usuario = requireUser(req, res);
  if (!usuario) {
    return;
  }

  try {
    const data = await medioAmbienteService.listarSolicitudesApoyo(
      { id: usuario.id, rol: usuario.rol },
      req.query,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleMedioAmbienteError(error, res, 'listarSolicitudesApoyo');
  }
}

export async function atenderSolicitudApoyoController(
  req: Request,
  res: Response,
): Promise<void> {
  const usuario = requireUser(req, res);
  if (!usuario) {
    return;
  }

  const solicitudId = req.params.id;
  if (typeof solicitudId !== 'string' || solicitudId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id de la solicitud es requerido.',
    });
    return;
  }

  try {
    const data = await medioAmbienteService.atenderSolicitudApoyo(solicitudId, {
      id: usuario.id,
      rol: usuario.rol,
    });
    res.status(200).json({
      success: true,
      message: 'Solicitud de apoyo aceptada. El oficial de medio ambiente fue notificado.',
      data,
    });
  } catch (error) {
    handleMedioAmbienteError(error, res, 'atenderSolicitudApoyo');
  }
}

export async function actualizarEstatusSolicitudApoyoController(
  req: Request,
  res: Response,
): Promise<void> {
  const usuario = requireUser(req, res);
  if (!usuario) {
    return;
  }

  const solicitudId = req.params.id;
  if (typeof solicitudId !== 'string' || solicitudId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id de la solicitud es requerido.',
    });
    return;
  }

  try {
    const data = await medioAmbienteService.actualizarEstatusSolicitudApoyo(
      solicitudId,
      { id: usuario.id, rol: usuario.rol },
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Estatus de la solicitud de apoyo actualizado correctamente.',
      data,
    });
  } catch (error) {
    handleMedioAmbienteError(error, res, 'actualizarEstatusSolicitudApoyo');
  }
}
