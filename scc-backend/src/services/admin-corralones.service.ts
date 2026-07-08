import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import { corralones, type Corralon } from '../db/schema.js';
import {
  actualizarCorralonBodySchema,
  buildCorralonValidationDetails,
  crearCorralonBodySchema,
  serializarCoordenadaCorralon,
} from '../utils/corralon-validation.js';

const idSchema = z.uuid();

export {
  actualizarCorralonBodySchema,
  crearCorralonBodySchema,
} from '../utils/corralon-validation.js';

export interface CorralonAdminItem {
  id: string;
  nombre: string;
  capacidad_maxima: number;
  ocupacion_actual: number;
  capacidad_disponible: number;
  porcentaje_ocupacion: number;
  latitud: string | null;
  longitud: string | null;
  direccion: string | null;
  zona: string | null;
  activo: boolean;
}

export type AdminCorralonesErrorCode =
  | 'VALIDATION_ERROR'
  | 'CORRALON_DUPLICADO'
  | 'CORRALON_NOT_FOUND'
  | 'CORRALON_CAPACIDAD_INVALIDA';

export type AdminCorralonesErrorDetails = Record<string, unknown>;

export class AdminCorralonesError extends Error {
  public readonly code: AdminCorralonesErrorCode;
  public readonly details?: AdminCorralonesErrorDetails;

  constructor(
    code: AdminCorralonesErrorCode,
    message: string,
    details?: AdminCorralonesErrorDetails,
  ) {
    super(message);
    this.name = 'AdminCorralonesError';
    this.code = code;
    this.details = details;
  }
}

export interface AdminCorralonesServiceOptions {
  db?: DB;
}

function redondearPorcentaje(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function mapearCorralonAdmin(corralon: Corralon): CorralonAdminItem {
  const capacidadDisponible = Math.max(
    0,
    corralon.capacidad_maxima - corralon.ocupacion_actual,
  );
  const porcentaje =
    corralon.capacidad_maxima > 0
      ? redondearPorcentaje(
          (corralon.ocupacion_actual / corralon.capacidad_maxima) * 100,
        )
      : 0;

  return {
    id: corralon.id,
    nombre: corralon.nombre,
    capacidad_maxima: corralon.capacidad_maxima,
    ocupacion_actual: corralon.ocupacion_actual,
    capacidad_disponible: capacidadDisponible,
    porcentaje_ocupacion: porcentaje,
    latitud: corralon.latitud,
    longitud: corralon.longitud,
    direccion: corralon.direccion,
    zona: corralon.zona,
    activo: corralon.activo,
  };
}

export class AdminCorralonesService {
  private readonly db: DB;

  constructor(options: AdminCorralonesServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async listarCorralones(): Promise<CorralonAdminItem[]> {
    const filas = await this.db.select().from(corralones);
    return filas
      .map(mapearCorralonAdmin)
      .sort((a, b) => b.capacidad_disponible - a.capacidad_disponible);
  }

  public async crearCorralon(body: unknown): Promise<CorralonAdminItem> {
    const parsed = crearCorralonBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new AdminCorralonesError(
        'VALIDATION_ERROR',
        'Datos de creación de corralón inválidos.',
        buildCorralonValidationDetails(parsed.error),
      );
    }

    const [existente] = await this.db
      .select({ id: corralones.id })
      .from(corralones)
      .where(eq(corralones.nombre, parsed.data.nombre))
      .limit(1);

    if (existente) {
      throw new AdminCorralonesError(
        'CORRALON_DUPLICADO',
        'Ya existe un corralón con ese nombre.',
        { nombre: parsed.data.nombre },
      );
    }

    const [insertado] = await this.db
      .insert(corralones)
      .values({
        nombre: parsed.data.nombre,
        capacidad_maxima: parsed.data.capacidad_maxima,
        latitud: serializarCoordenadaCorralon(parsed.data.latitud),
        longitud: serializarCoordenadaCorralon(parsed.data.longitud),
        direccion: parsed.data.direccion ?? null,
        zona: parsed.data.zona ?? null,
        activo: parsed.data.activo,
        ocupacion_actual: 0,
      })
      .returning();

    if (!insertado) {
      throw new AdminCorralonesError(
        'VALIDATION_ERROR',
        'No se pudo crear el corralón.',
      );
    }

    return mapearCorralonAdmin(insertado);
  }

  public async actualizarCorralon(
    corralonId: string,
    body: unknown,
  ): Promise<CorralonAdminItem> {
    if (!idSchema.safeParse(corralonId).success) {
      throw new AdminCorralonesError(
        'CORRALON_NOT_FOUND',
        'El corralón especificado no existe.',
        { corralon_id: corralonId },
      );
    }

    const parsed = actualizarCorralonBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new AdminCorralonesError(
        'VALIDATION_ERROR',
        'Datos de actualización de corralón inválidos.',
        buildCorralonValidationDetails(parsed.error),
      );
    }

    const [actual] = await this.db
      .select()
      .from(corralones)
      .where(eq(corralones.id, corralonId))
      .limit(1);

    if (!actual) {
      throw new AdminCorralonesError(
        'CORRALON_NOT_FOUND',
        'El corralón especificado no existe.',
        { corralon_id: corralonId },
      );
    }

    if (
      parsed.data.nombre !== undefined &&
      parsed.data.nombre !== actual.nombre
    ) {
      const [duplicado] = await this.db
        .select({ id: corralones.id })
        .from(corralones)
        .where(eq(corralones.nombre, parsed.data.nombre))
        .limit(1);

      if (duplicado) {
        throw new AdminCorralonesError(
          'CORRALON_DUPLICADO',
          'Ya existe un corralón con ese nombre.',
          { nombre: parsed.data.nombre },
        );
      }
    }

    if (
      parsed.data.capacidad_maxima !== undefined &&
      parsed.data.capacidad_maxima < actual.ocupacion_actual
    ) {
      throw new AdminCorralonesError(
        'CORRALON_CAPACIDAD_INVALIDA',
        'La capacidad máxima no puede ser menor que la ocupación actual.',
        {
          ocupacion_actual: actual.ocupacion_actual,
          capacidad_maxima: parsed.data.capacidad_maxima,
        },
      );
    }

    const updatePayload: Partial<
      Pick<
        Corralon,
        | 'nombre'
        | 'capacidad_maxima'
        | 'latitud'
        | 'longitud'
        | 'direccion'
        | 'zona'
        | 'activo'
      >
    > = {};

    if (parsed.data.nombre !== undefined) {
      updatePayload.nombre = parsed.data.nombre;
    }
    if (parsed.data.capacidad_maxima !== undefined) {
      updatePayload.capacidad_maxima = parsed.data.capacidad_maxima;
    }
    if (parsed.data.latitud !== undefined) {
      updatePayload.latitud = serializarCoordenadaCorralon(parsed.data.latitud);
    }
    if (parsed.data.longitud !== undefined) {
      updatePayload.longitud = serializarCoordenadaCorralon(parsed.data.longitud);
    }
    if (parsed.data.direccion !== undefined) {
      updatePayload.direccion = parsed.data.direccion;
    }
    if (parsed.data.zona !== undefined) {
      updatePayload.zona = parsed.data.zona;
    }
    if (parsed.data.activo !== undefined) {
      updatePayload.activo = parsed.data.activo;
    }

    const [actualizado] = await this.db
      .update(corralones)
      .set(updatePayload)
      .where(eq(corralones.id, corralonId))
      .returning();

    if (!actualizado) {
      throw new AdminCorralonesError(
        'CORRALON_NOT_FOUND',
        'No se pudo actualizar el corralón.',
        { corralon_id: corralonId },
      );
    }

    return mapearCorralonAdmin(actualizado);
  }
}

export const adminCorralonesService = new AdminCorralonesService();
