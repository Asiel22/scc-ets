import path from 'node:path';
import { existsSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import type { Request, Response } from 'express';
import {
  EvidenceStorageError,
  evidenceStorageService,
} from '../services/evidence-storage.service.js';
import {
  EvidenciasError,
  evidenciasService,
  type EvidenciasErrorCode,
} from '../services/evidencias.service.js';

const EVIDENCIAS_ERROR_STATUS: Record<EvidenciasErrorCode, number> = {
  INFRACCION_NOT_FOUND: 404,
  EVIDENCIA_NOT_FOUND: 404,
  INVALID_INPUT: 400,
};

async function cleanupOrphanFile(filePath: string | undefined): Promise<void> {
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (cleanupError) {
    console.error(
      `[evidencias] No se pudo eliminar archivo huérfano '${filePath}':`,
      cleanupError,
    );
  }
}

function handleEvidenciasError(
  error: unknown,
  res: Response,
  context: string,
): void {
  if (error instanceof EvidenceStorageError) {
    if (error.code === 'FILE_NOT_FOUND') {
      res.status(404).json({
        success: false,
        code: 'FILE_NOT_FOUND',
        error: error.message,
      });
      return;
    }

    if (error.code === 'CONFIG_ERROR' || error.code === 'INVALID_STORAGE_PATH') {
      res.status(500).json({
        success: false,
        code: error.code,
        error: error.message,
      });
      return;
    }

    console.error(`[${context}] Error de almacenamiento:`, error);
    res.status(500).json({
      success: false,
      error: 'Error interno al procesar la evidencia.',
    });
    return;
  }

  if (error instanceof EvidenciasError) {
    const status = EVIDENCIAS_ERROR_STATUS[error.code];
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
    error: 'Error interno al procesar la evidencia.',
  });
}

export async function uploadEvidenciaController(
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
      error: 'Falta el parámetro de ruta :id de la infracción.',
    });
    return;
  }

  if (!req.file) {
    res.status(400).json({
      success: false,
      error: 'No se subió ninguna foto. Adjunte un archivo en el campo "foto".',
    });
    return;
  }

  try {
    const stored = await evidenceStorageService.saveEvidence(req.file);
    const evidencia = await evidenciasService.uploadEvidencia(
      infraccionId,
      stored.storage_path,
      req.user.id,
    );

    res.status(201).json({
      success: true,
      data: evidencia,
    });
  } catch (error) {
    await cleanupOrphanFile(req.file.path);
    handleEvidenciasError(error, res, 'uploadEvidenciaController');
  }
}

export async function descargarEvidenciaInfraccionController(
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
      error: 'Falta el parámetro de ruta :id de la infracción.',
    });
    return;
  }

  try {
    const evidencia =
      await evidenciasService.obtenerEvidenciaDeInfraccion(infraccionId);
    const contenido = await evidenceStorageService.getEvidence(
      evidencia.url_archivo,
    );

    res.setHeader('Content-Type', contenido.content_type);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${contenido.filename}"`,
    );
    res.send(contenido.buffer);
  } catch (error) {
    handleEvidenciasError(error, res, 'descargarEvidenciaInfraccionController');
  }
}

export function descargarEvidenciaController(req: Request, res: Response): void {
  const filename = req.params.filename;

  if (typeof filename !== 'string' || filename.length === 0) {
    res.status(400).json({
      success: false,
      code: 'INVALID_FILENAME',
      error: 'Nombre de archivo inválido.',
    });
    return;
  }

  if (
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('..')
  ) {
    res.status(400).json({
      success: false,
      code: 'INVALID_FILENAME',
      error: 'Nombre de archivo inválido.',
    });
    return;
  }

  const rutaAbsoluta = path.join(process.cwd(), 'uploads', filename);

  if (!existsSync(rutaAbsoluta)) {
    res.status(404).json({
      success: false,
      code: 'FILE_NOT_FOUND',
      error: 'La evidencia solicitada no existe.',
    });
    return;
  }

  res.sendFile(rutaAbsoluta);
}
