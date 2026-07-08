import type { Request, Response } from 'express';
import {
  OperacionesError,
  operacionesService,
  type OperacionesErrorCode,
} from '../services/operaciones.service.js';

const OPERACIONES_ERROR_STATUS: Record<OperacionesErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  SOLICITUD_NOT_FOUND: 404,
  INVALID_STATUS: 409,
  OPERADOR_GRUA_OCUPADO: 409,
  CORRALON_NOT_FOUND: 404,
  CORRALON_SIN_CAPACIDAD: 409,
  INGRESO_DUPLICADO: 409,
  INGRESO_NOT_FOUND: 404,
  EGRESO_YA_REGISTRADO: 409,
};

function handleOperacionesError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof OperacionesError) {
    const status = OPERACIONES_ERROR_STATUS[error.code];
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
    error: 'Error interno al procesar la operación.',
  });
}

function requireUser(req: Request, res: Response): string | null {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'No autenticado.',
    });
    return null;
  }
  return req.user.id;
}

export async function listarPendientesGruaController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await operacionesService.listarPendientesGrua();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleOperacionesError(error, res, 'listarPendientesGrua');
  }
}

export async function listarGruaActivosController(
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
    const data = await operacionesService.listarGruaActivos({
      id: req.user.id,
      rol: req.user.rol,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleOperacionesError(error, res, 'listarGruaActivos');
  }
}

export async function iniciarTrasladoConChecklistController(
  req: Request,
  res: Response,
): Promise<void> {
  const operadorId = requireUser(req, res);
  if (!operadorId) {
    return;
  }

  const infraccionId = req.params.infraccion_id;
  if (typeof infraccionId !== 'string' || infraccionId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro infraccion_id es requerido.',
    });
    return;
  }

  try {
    const data = await operacionesService.iniciarTrasladoConChecklist(
      infraccionId,
      operadorId,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Traslado iniciado correctamente.',
      data,
    });
  } catch (error) {
    handleOperacionesError(error, res, 'iniciarTrasladoConChecklist');
  }
}

export async function listarCorralonesController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await operacionesService.listarCorralones(req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleOperacionesError(error, res, 'listarCorralones');
  }
}

export async function registrarIngresoDepositoController(
  req: Request,
  res: Response,
): Promise<void> {
  const encargadoId = requireUser(req, res);
  if (!encargadoId) {
    return;
  }

  try {
    const data = await operacionesService.registrarIngresoDeposito(
      encargadoId,
      req.body,
    );
    res.status(201).json({
      success: true,
      message: 'Ingreso a depósito registrado correctamente.',
      data,
    });
  } catch (error) {
    handleOperacionesError(error, res, 'registrarIngresoDeposito');
  }
}

export async function registrarEgresoDepositoController(
  req: Request,
  res: Response,
): Promise<void> {
  const encargadoId = requireUser(req, res);
  if (!encargadoId) {
    return;
  }

  const ingresoId = req.params.ingreso_id;
  if (typeof ingresoId !== 'string' || ingresoId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro ingreso_id es requerido.',
    });
    return;
  }

  try {
    const data = await operacionesService.registrarEgresoDeposito(
      encargadoId,
      ingresoId,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Egreso registrado correctamente.',
      data,
    });
  } catch (error) {
    handleOperacionesError(error, res, 'registrarEgresoDeposito');
  }
}

export async function listarIngresosDepositoController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await operacionesService.listarIngresosDeposito(req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleOperacionesError(error, res, 'listarIngresosDeposito');
  }
}

export async function listarPendientesIngresoDepositoController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await operacionesService.listarPendientesIngresoDeposito();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleOperacionesError(error, res, 'listarPendientesIngresoDeposito');
  }
}

/** Legacy — PATCH /api/infracciones/:id/iniciar-traslado */
export async function iniciarTrasladoController(
  req: Request,
  res: Response,
): Promise<void> {
  const infraccionId = req.params.id;
  if (typeof infraccionId !== 'string' || infraccionId.length === 0) {
    res.status(400).json({
      success: false,
      error: 'El parámetro id de la infracción es requerido.',
    });
    return;
  }

  try {
    const actualizada = await operacionesService.iniciarTraslado(infraccionId);
    res.status(200).json({
      success: true,
      data: actualizada,
    });
  } catch (error) {
    handleOperacionesError(error, res, 'iniciarTraslado');
  }
}

/** Legacy — PATCH /api/infracciones/:id/ingresar-deposito */
export async function ingresarADepositoController(
  req: Request,
  res: Response,
): Promise<void> {
  const infraccionId = req.params.id;
  if (typeof infraccionId !== 'string' || infraccionId.length === 0) {
    res.status(400).json({
      success: false,
      error: 'El parámetro id de la infracción es requerido.',
    });
    return;
  }

  try {
    const actualizada =
      await operacionesService.ingresarADeposito(infraccionId);
    res.status(200).json({
      success: true,
      data: actualizada,
    });
  } catch (error) {
    handleOperacionesError(error, res, 'ingresarADeposito');
  }
}
