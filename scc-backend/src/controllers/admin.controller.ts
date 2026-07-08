import type { Request, Response } from 'express';
import {
  AdminError,
  adminService,
  type AdminErrorCode,
} from '../services/admin.service.js';
import {
  AdminCorralonesError,
  adminCorralonesService,
  type AdminCorralonesErrorCode,
} from '../services/admin-corralones.service.js';
import {
  AdminUsuariosError,
  adminUsuariosService,
  type AdminUsuariosErrorCode,
} from '../services/admin-usuarios.service.js';
import {
  EvidenciasZipError,
  evidenciasZipService,
  type EvidenciasZipErrorCode,
} from '../services/evidencias-zip.service.js';

const ADMIN_ERROR_STATUS: Record<AdminErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  UNAUTHORIZED_ACTION: 403,
  PLACA_CORRECCION_EXCESIVA: 400,
  ANULACION_REQUIERE_AUTORIZACION: 400,
  SIN_CAMBIOS: 400,
};

const ADMIN_USUARIOS_ERROR_STATUS: Record<AdminUsuariosErrorCode, number> = {
  VALIDATION_ERROR: 400,
  USUARIO_DUPLICADO: 409,
  USUARIO_NOT_FOUND: 404,
};

const ADMIN_CORRALONES_ERROR_STATUS: Record<AdminCorralonesErrorCode, number> =
  {
    VALIDATION_ERROR: 400,
    CORRALON_DUPLICADO: 409,
    CORRALON_NOT_FOUND: 404,
    CORRALON_CAPACIDAD_INVALIDA: 400,
  };

const EVIDENCIAS_ZIP_ERROR_STATUS: Record<EvidenciasZipErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INFRACCION_NOT_FOUND: 404,
  EVIDENCIA_NOT_FOUND: 404,
  FILE_NOT_FOUND: 404,
};

function handleAdminUsuariosError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof AdminUsuariosError) {
    const status = ADMIN_USUARIOS_ERROR_STATUS[error.code];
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

function handleAdminCorralonesError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof AdminCorralonesError) {
    const status = ADMIN_CORRALONES_ERROR_STATUS[error.code];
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

function handleAdminError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof AdminError) {
    const status = ADMIN_ERROR_STATUS[error.code];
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

function handleEvidenciasZipError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof EvidenciasZipError) {
    const status = EVIDENCIAS_ZIP_ERROR_STATUS[error.code];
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

export async function buscarInfraccionesController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const result = await adminService.buscarInfracciones(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleAdminError(error, res, 'buscarInfracciones');
  }
}

export async function modificarInfraccionController(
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
    const result = await adminService.modificarInfraccion(
      infraccionId,
      req.user.id,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Infracción actualizada correctamente',
      data: result,
    });
  } catch (error) {
    handleAdminError(error, res, 'modificarInfraccion');
  }
}

export async function obtenerAuditoriaInfraccionController(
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
    const data = await adminService.obtenerAuditoriaInfraccion(infraccionId);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleAdminError(error, res, 'obtenerAuditoriaInfraccion');
  }
}

export async function obtenerEstadisticasController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await adminService.obtenerEstadisticas(req.query);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleAdminError(error, res, 'obtenerEstadisticas');
  }
}

export async function descargarZipEvidenciasController(
  req: Request,
  res: Response,
): Promise<void> {
  const infraccionId = req.params.id;
  if (typeof infraccionId !== 'string' || infraccionId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id de la infracción es requerido.',
    });
    return;
  }

  try {
    const resultado = await evidenciasZipService.generarZipEvidencias(
      infraccionId,
    );

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${resultado.filename}"`,
    );
    res.status(200).send(resultado.buffer);
  } catch (error) {
    handleEvidenciasZipError(error, res, 'descargarZipEvidencias');
  }
}

export async function listarUsuariosAdminController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await adminUsuariosService.listarUsuarios(req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleAdminUsuariosError(error, res, 'listarUsuariosAdmin');
  }
}

export async function crearUsuarioAdminController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const usuario = await adminUsuariosService.crearUsuario(req.body);
    res.status(201).json({
      success: true,
      message: 'Usuario operativo creado correctamente.',
      data: { usuario },
    });
  } catch (error) {
    handleAdminUsuariosError(error, res, 'crearUsuarioAdmin');
  }
}

export async function actualizarUsuarioAdminController(
  req: Request,
  res: Response,
): Promise<void> {
  const usuarioId = req.params.id;
  if (typeof usuarioId !== 'string' || usuarioId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id del usuario es requerido.',
    });
    return;
  }

  try {
    const usuario = await adminUsuariosService.actualizarUsuario(
      usuarioId,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Usuario operativo actualizado correctamente.',
      data: { usuario },
    });
  } catch (error) {
    handleAdminUsuariosError(error, res, 'actualizarUsuarioAdmin');
  }
}

export async function listarCorralonesAdminController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const data = await adminCorralonesService.listarCorralones();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleAdminCorralonesError(error, res, 'listarCorralonesAdmin');
  }
}

export async function crearCorralonAdminController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const corralon = await adminCorralonesService.crearCorralon(req.body);
    res.status(201).json({
      success: true,
      message: 'Corralón creado correctamente.',
      data: { corralon },
    });
  } catch (error) {
    handleAdminCorralonesError(error, res, 'crearCorralonAdmin');
  }
}

export async function actualizarCorralonAdminController(
  req: Request,
  res: Response,
): Promise<void> {
  const corralonId = req.params.id;
  if (typeof corralonId !== 'string' || corralonId.length === 0) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El parámetro id del corralón es requerido.',
    });
    return;
  }

  try {
    const corralon = await adminCorralonesService.actualizarCorralon(
      corralonId,
      req.body,
    );
    res.status(200).json({
      success: true,
      message: 'Corralón actualizado correctamente.',
      data: { corralon },
    });
  } catch (error) {
    handleAdminCorralonesError(error, res, 'actualizarCorralonAdmin');
  }
}
