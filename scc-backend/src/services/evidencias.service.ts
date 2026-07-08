import { and, desc, eq } from 'drizzle-orm';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  evidencias,
  infracciones,
  type Evidencia,
} from '../db/schema.js';

export type EvidenciasErrorCode =
  | 'INFRACCION_NOT_FOUND'
  | 'EVIDENCIA_NOT_FOUND'
  | 'INVALID_INPUT';

export type EvidenciasErrorDetails = Record<string, unknown>;

export class EvidenciasError extends Error {
  public readonly code: EvidenciasErrorCode;
  public readonly details?: EvidenciasErrorDetails;

  constructor(
    code: EvidenciasErrorCode,
    message: string,
    details?: EvidenciasErrorDetails,
  ) {
    super(message);
    this.name = 'EvidenciasError';
    this.code = code;
    this.details = details;
  }
}

export interface EvidenciasServiceOptions {
  db?: DB;
}

export class EvidenciasService {
  private readonly db: DB;

  constructor(options: EvidenciasServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async uploadEvidencia(
    infraccionId: string,
    filePath: string,
    oficialId: string,
  ): Promise<Evidencia> {
    if (!infraccionId || typeof infraccionId !== 'string') {
      throw new EvidenciasError(
        'INVALID_INPUT',
        'infraccion_id es requerido.',
      );
    }

    if (!filePath || typeof filePath !== 'string') {
      throw new EvidenciasError(
        'INVALID_INPUT',
        'filePath es requerido.',
      );
    }

    if (!oficialId || typeof oficialId !== 'string') {
      throw new EvidenciasError(
        'INVALID_INPUT',
        'oficial_id es requerido.',
      );
    }

    const [infraccion] = await this.db
      .select({ id: infracciones.id })
      .from(infracciones)
      .where(
        and(
          eq(infracciones.id, infraccionId),
          eq(infracciones.oficial_id, oficialId),
        ),
      )
      .limit(1);

    if (!infraccion) {
      throw new EvidenciasError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    const [evidencia] = await this.db
      .insert(evidencias)
      .values({
        infraccion_id: infraccion.id,
        url_archivo: filePath,
      })
      .returning();

    if (!evidencia) {
      throw new EvidenciasError(
        'INVALID_INPUT',
        'No se pudo registrar la evidencia.',
      );
    }

    return evidencia;
  }

  /**
   * Recupera la evidencia más reciente asociada a una infracción. La usa el
   * endpoint de descarga (GET) para que el frontend obtenga la foto de la multa.
   * Devuelve el registro (incluido `url_archivo`); leer el archivo del storage
   * (disco o GCS) es responsabilidad del controlador vía EvidenceStorageService.
   */
  public async obtenerEvidenciaDeInfraccion(
    infraccionId: string,
  ): Promise<Evidencia> {
    if (!infraccionId || typeof infraccionId !== 'string') {
      throw new EvidenciasError(
        'INVALID_INPUT',
        'infraccion_id es requerido.',
      );
    }

    const [evidencia] = await this.db
      .select()
      .from(evidencias)
      .where(eq(evidencias.infraccion_id, infraccionId))
      .orderBy(desc(evidencias.created_at))
      .limit(1);

    if (!evidencia) {
      throw new EvidenciasError(
        'EVIDENCIA_NOT_FOUND',
        'No existe evidencia registrada para la infracción especificada.',
        { infraccion_id: infraccionId },
      );
    }

    return evidencia;
  }
}

export const evidenciasService = new EvidenciasService();
