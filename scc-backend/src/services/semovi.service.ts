import { eq, and, gte, lte, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  evidencias,
  infracciones,
  usuarios,
  type Infraccion,
} from '../db/schema.js';
import { edadConductorOpcionalSchema } from '../utils/edad-conductor.js';
import {
  calcularEstadisticasSemovi,
  estadisticasFechaQuerySchema,
  parseEstadisticasFechaParam,
  type EstadisticasSemoviResult,
} from '../utils/estadisticas.js';
import {
  construirOfflineSyncIdSemovi,
  coordenadaLatitudSchema,
  coordenadaLongitudSchema,
  DIRECCION_CAMARA_DEFAULT,
  normalizarPlacaVehiculo,
  PLACA_EMPLEADO_SISTEMA_SEMOVI,
  resolverCapturadaEn,
} from '../utils/semovi-infraccion.js';
import { crearNotificacionNuevaInfraccion } from './notificaciones-ciudadanas.service.js';

/**
 * UUID fijo del usuario sistema SEMOVI (debe existir vía seed o demo-users).
 */
export const SEMOVI_OFICIAL_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Contrato HU011 — compatible con payload legado (`folio_semovi`) y cámaras
 * (`camara_id`, `capturada_en`, `evidencia_url`).
 */
export const recibirInfraccionSchema = z
  .object({
    placa_vehiculo: z
      .string()
      .trim()
      .min(1, 'placa_vehiculo es requerida.')
      .transform(normalizarPlacaVehiculo)
      .pipe(
        z
          .string()
          .min(5, 'placa_vehiculo debe tener al menos 5 caracteres.')
          .max(10, 'placa_vehiculo no puede exceder 10 caracteres.'),
      ),
    motivo: z.string().trim().min(1, 'motivo es requerido.').max(255),
    latitud: coordenadaLatitudSchema,
    longitud: coordenadaLongitudSchema,
    edad_conductor: edadConductorOpcionalSchema,
    direccion_formateada: z.string().trim().min(1).optional(),
    camara_id: z.string().trim().min(3).max(80).optional(),
    capturada_en: z.union([z.iso.datetime(), z.coerce.date()]).optional(),
    evidencia_url: z.url().optional(),
    folio_semovi: z.string().trim().min(1).max(90).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.camara_id && !data.folio_semovi) {
      ctx.addIssue({
        code: 'custom',
        message: 'camara_id o folio_semovi es requerido.',
        path: ['camara_id'],
      });
    }
  });

export type RecibirInfraccionInput = z.infer<typeof recibirInfraccionSchema>;

export interface RecibirInfraccionResult {
  idempotente: boolean;
  infraccion: Infraccion;
  camara_id: string | null;
  evidencia_registrada: boolean;
}

export type SemoviErrorCode = 'VALIDATION_ERROR' | 'SISTEMA_NO_DISPONIBLE';

export type SemoviErrorDetails = Record<string, unknown>;

export class SemoviError extends Error {
  public readonly code: SemoviErrorCode;
  public readonly details?: SemoviErrorDetails;

  constructor(
    code: SemoviErrorCode,
    message: string,
    details?: SemoviErrorDetails,
  ) {
    super(message);
    this.name = 'SemoviError';
    this.code = code;
    this.details = details;
  }
}

export interface SemoviServiceOptions {
  db?: DB;
}

export class SemoviService {
  private readonly db: DB;

  constructor(options: SemoviServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  /**
   * Registra una infracción automática de cámara/SEMOVI con idempotencia por
   * `offline_sync_id` y evidencia opcional por URL (solo referencia, sin descarga).
   */
  public async recibirInfraccion(
    data: unknown,
  ): Promise<RecibirInfraccionResult> {
    const parsed = recibirInfraccionSchema.safeParse(data);
    if (!parsed.success) {
      throw new SemoviError('VALIDATION_ERROR', 'Payload de SEMOVI inválido.', {
        issues: parsed.error.flatten(),
      });
    }

    const oficialId = await this.resolverOficialSemovi();
    const capturadaEn = resolverCapturadaEn(parsed.data.capturada_en);
    const offlineSyncId = construirOfflineSyncIdSemovi({
      camaraId: parsed.data.camara_id,
      placaNormalizada: parsed.data.placa_vehiculo,
      capturadaEn,
      folioSemovi: parsed.data.folio_semovi,
    });

    const direccion =
      parsed.data.direccion_formateada ?? DIRECCION_CAMARA_DEFAULT;

    const [insertada] = await this.db
      .insert(infracciones)
      .values({
        placa_vehiculo: parsed.data.placa_vehiculo,
        motivo: parsed.data.motivo,
        latitud: String(parsed.data.latitud),
        longitud: String(parsed.data.longitud),
        direccion_formateada: direccion,
        edad_conductor: parsed.data.edad_conductor ?? null,
        oficial_id: oficialId,
        estatus: 'registrada',
        offline_sync_id: offlineSyncId,
      })
      .onConflictDoNothing({ target: infracciones.offline_sync_id })
      .returning();

    if (insertada) {
      const evidenciaRegistrada = await this.registrarEvidenciaUrl(
        insertada.id,
        parsed.data.evidencia_url,
      );

      await crearNotificacionNuevaInfraccion(this.db, insertada);

      return {
        idempotente: false,
        infraccion: insertada,
        camara_id: parsed.data.camara_id ?? null,
        evidencia_registrada: evidenciaRegistrada,
      };
    }

    const existente = await this.obtenerInfraccionPorSyncId(offlineSyncId);
    if (!existente) {
      throw new SemoviError(
        'VALIDATION_ERROR',
        'No se pudo registrar ni recuperar la infracción SEMOVI.',
        { offline_sync_id: offlineSyncId },
      );
    }

    const evidenciaRegistrada = await this.tieneEvidenciaRegistrada(
      existente.id,
    );

    return {
      idempotente: true,
      infraccion: existente,
      camara_id: parsed.data.camara_id ?? null,
      evidencia_registrada: evidenciaRegistrada,
    };
  }

  /**
   * HU016 — Estadísticas agregadas para consulta SEMOVI (sin datos sensibles).
   */
  public async obtenerEstadisticas(
    query: unknown,
  ): Promise<EstadisticasSemoviResult> {
    const parsed = estadisticasFechaQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new SemoviError(
        'VALIDATION_ERROR',
        'Parámetros de estadísticas inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const { fecha_inicio: fechaInicioRaw, fecha_fin: fechaFinRaw } = parsed.data;

    let fechaInicio: Date | undefined;
    let fechaFin: Date | undefined;

    try {
      fechaInicio = fechaInicioRaw
        ? parseEstadisticasFechaParam(fechaInicioRaw, 'inicio')
        : undefined;
      fechaFin = fechaFinRaw
        ? parseEstadisticasFechaParam(fechaFinRaw, 'fin')
        : undefined;
    } catch (error) {
      throw new SemoviError(
        'VALIDATION_ERROR',
        error instanceof Error ? error.message : 'Fecha inválida.',
      );
    }

    if (fechaInicio && fechaFin && fechaInicio.getTime() > fechaFin.getTime()) {
      throw new SemoviError(
        'VALIDATION_ERROR',
        'La fecha de inicio no puede ser posterior a la fecha fin.',
        { fecha_inicio: fechaInicioRaw, fecha_fin: fechaFinRaw },
      );
    }

    const condiciones: SQL[] = [];
    if (fechaInicio) {
      condiciones.push(gte(infracciones.created_at, fechaInicio));
    }
    if (fechaFin) {
      condiciones.push(lte(infracciones.created_at, fechaFin));
    }

    const whereClause =
      condiciones.length > 0 ? and(...condiciones) : undefined;

    const filas = await this.db
      .select({
        estatus: infracciones.estatus,
        motivo: infracciones.motivo,
        direccion_formateada: infracciones.direccion_formateada,
        edad_conductor: infracciones.edad_conductor,
        created_at: infracciones.created_at,
        offline_sync_id: infracciones.offline_sync_id,
      })
      .from(infracciones)
      .where(whereClause);

    const filters: { fecha_inicio?: string; fecha_fin?: string } = {};
    if (fechaInicioRaw) {
      filters.fecha_inicio = fechaInicioRaw;
    }
    if (fechaFinRaw) {
      filters.fecha_fin = fechaFinRaw;
    }

    return calcularEstadisticasSemovi(filas, filters);
  }

  private async resolverOficialSemovi(): Promise<string> {
    const [oficial] = await this.db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(eq(usuarios.placa_empleado, PLACA_EMPLEADO_SISTEMA_SEMOVI))
      .limit(1);

    if (oficial) {
      return oficial.id;
    }

    const [oficialPorId] = await this.db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(eq(usuarios.id, SEMOVI_OFICIAL_ID))
      .limit(1);

    if (oficialPorId) {
      return oficialPorId.id;
    }

    throw new SemoviError(
      'SISTEMA_NO_DISPONIBLE',
      'El usuario de sistema SISTEMA-SEMOVI no está configurado en la base de datos.',
    );
  }

  private async obtenerInfraccionPorSyncId(
    offlineSyncId: string,
  ): Promise<Infraccion | undefined> {
    const [infraccion] = await this.db
      .select()
      .from(infracciones)
      .where(eq(infracciones.offline_sync_id, offlineSyncId))
      .limit(1);

    return infraccion;
  }

  private async registrarEvidenciaUrl(
    infraccionId: string,
    evidenciaUrl?: string,
  ): Promise<boolean> {
    if (!evidenciaUrl) {
      return false;
    }

    await this.db.insert(evidencias).values({
      infraccion_id: infraccionId,
      url_archivo: evidenciaUrl,
    });

    return true;
  }

  private async tieneEvidenciaRegistrada(
    infraccionId: string,
  ): Promise<boolean> {
    const [evidencia] = await this.db
      .select({ id: evidencias.id })
      .from(evidencias)
      .where(eq(evidencias.infraccion_id, infraccionId))
      .limit(1);

    return Boolean(evidencia);
  }
}

export const semoviService = new SemoviService();

// Re-export para tests
export type { EstadisticasSemoviResult };

export {
  construirOfflineSyncIdSemovi,
  normalizarPlacaVehiculo,
};
