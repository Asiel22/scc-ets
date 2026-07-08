import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infracciones,
  type InfraccionStatus,
  type NuevaInfraccion,
} from '../db/schema.js';
import { obtenerDireccion } from '../utils/geocoding.js';
import { edadConductorOpcionalSchema } from '../utils/edad-conductor.js';
import { crearNotificacionNuevaInfraccion } from './notificaciones-ciudadanas.service.js';

export const syncInfraccionSchema = z.object({
  placa_vehiculo: z
    .string()
    .min(1, 'placa_vehiculo es requerida.')
    .max(20, 'placa_vehiculo excede la longitud máxima (20).'),
  motivo: z
    .string()
    .min(1, 'motivo es requerido.')
    .max(255, 'motivo excede la longitud máxima (255).'),
  latitud: z.string().min(1, 'latitud es requerida.'),
  longitud: z.string().min(1, 'longitud es requerida.'),
  offline_sync_id: z
    .string()
    .min(1, 'offline_sync_id es requerido.')
    .max(100, 'offline_sync_id excede la longitud máxima (100).'),
  edad_conductor: edadConductorOpcionalSchema,
});

export type SyncInfraccionInput = z.infer<typeof syncInfraccionSchema>;

export interface AlertaVehiculo {
  placa: string;
  infracciones_previas: number;
  inmovilizar: boolean;
  reporte_robo: boolean;
  adeudos: boolean;
}

export interface InfraccionSincronizada {
  id: string;
  offline_sync_id: string;
}

export interface SyncOfflineResult {
  recibidas: number;
  insertadas: number;
  alertas: AlertaVehiculo[];
  sincronizadas: InfraccionSincronizada[];
}

/**
 * Proyección para el dashboard de administrador. Los nombres de campo se
 * exponen tal como los espera el frontend: `fecha_hora` (created_at) y
 * `estado` (estatus).
 */
export interface InfraccionListItem {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  fecha_hora: Date;
  oficial_id: string;
  estado: InfraccionStatus;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  edad_conductor: number | null;
}

export type InfraccionesErrorCode =
  | 'VALIDATION_ERROR'
  | 'EMPTY_PAYLOAD'
  | 'INVALID_PAYLOAD'
  | 'DUPLICATE_SYNC_IDS';

export type InfraccionesErrorDetails = Record<string, unknown>;

export class InfraccionesError extends Error {
  public readonly code: InfraccionesErrorCode;
  public readonly details?: InfraccionesErrorDetails;

  constructor(
    code: InfraccionesErrorCode,
    message: string,
    details?: InfraccionesErrorDetails,
  ) {
    super(message);
    this.name = 'InfraccionesError';
    this.code = code;
    this.details = details;
  }
}

export interface InfraccionesServiceOptions {
  db?: DB;
}

export class InfraccionesService {
  private readonly db: DB;

  constructor(options: InfraccionesServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async syncOffline(
    data: unknown,
    oficialId: string,
  ): Promise<SyncOfflineResult> {
    if (!Array.isArray(data)) {
      throw new InfraccionesError(
        'INVALID_PAYLOAD',
        'El body debe ser un arreglo de infracciones.',
      );
    }

    if (data.length === 0) {
      throw new InfraccionesError(
        'EMPTY_PAYLOAD',
        'El arreglo de infracciones no puede estar vacío.',
      );
    }

    const parsed = z.array(syncInfraccionSchema).safeParse(data);
    if (!parsed.success) {
      throw new InfraccionesError(
        'VALIDATION_ERROR',
        'Una o más infracciones son inválidas.',
        { issues: parsed.error.flatten() },
      );
    }

    const syncIds = parsed.data.map((item) => item.offline_sync_id);
    if (new Set(syncIds).size !== syncIds.length) {
      throw new InfraccionesError(
        'DUPLICATE_SYNC_IDS',
        'El arreglo contiene offline_sync_id duplicados en el mismo lote.',
      );
    }

    // Antes de persistir, resolvemos las coordenadas a una dirección legible vía
    // reverse geocoding. `obtenerDireccion` nunca lanza (devuelve un fallback),
    // por lo que un fallo de Nominatim no interrumpe la sincronización.
    const mappedData: NuevaInfraccion[] = await Promise.all(
      parsed.data.map(async (item) => ({
        placa_vehiculo: item.placa_vehiculo,
        motivo: item.motivo,
        latitud: item.latitud,
        longitud: item.longitud,
        direccion_formateada: await obtenerDireccion(
          Number(item.latitud),
          Number(item.longitud),
        ),
        offline_sync_id: item.offline_sync_id,
        oficial_id: oficialId,
        estatus: 'registrada',
        edad_conductor: item.edad_conductor ?? null,
      })),
    );

    const inserted = await this.db
      .insert(infracciones)
      .values(mappedData)
      .onConflictDoNothing({ target: infracciones.offline_sync_id })
      .returning({
        id: infracciones.id,
        offline_sync_id: infracciones.offline_sync_id,
      });

    if (inserted.length > 0) {
      await Promise.all(
        inserted.map((row) => {
          const item = mappedData.find(
            (mapped) => mapped.offline_sync_id === row.offline_sync_id,
          );
          if (!item) {
            return Promise.resolve();
          }
          return crearNotificacionNuevaInfraccion(this.db, {
            id: row.id,
            placa_vehiculo: item.placa_vehiculo,
          });
        }),
      );
    }

    // Mapeo completo para el flujo de dos pasos: además de las recién
    // insertadas, recuperamos los UUID de los offline_sync_id que ya existían
    // (ignorados por onConflictDoNothing) para que el front siempre pueda
    // adjuntar evidencia, incluso en reintentos. El SELECT se acota al oficial
    // dueño para no exponer UUID de infracciones ajenas.
    let sincronizadas: InfraccionSincronizada[] = inserted;
    if (inserted.length < syncIds.length) {
      const insertedSyncIds = new Set(
        inserted.map((row) => row.offline_sync_id),
      );
      const missingSyncIds = syncIds.filter(
        (id) => !insertedSyncIds.has(id),
      );

      const existentes = await this.db
        .select({
          id: infracciones.id,
          offline_sync_id: infracciones.offline_sync_id,
        })
        .from(infracciones)
        .where(
          and(
            eq(infracciones.oficial_id, oficialId),
            inArray(infracciones.offline_sync_id, missingSyncIds),
          ),
        );

      sincronizadas = [...inserted, ...existentes];
    }

    const placasUnicas = Array.from(
      new Set(parsed.data.map((item) => item.placa_vehiculo)),
    );

    const alertasEvaluadas = await Promise.all(
      placasUnicas.map((placa) => this.checkAlertasVehiculo(placa)),
    );

    const alertas = alertasEvaluadas.filter(
      (alerta) => alerta.inmovilizar || alerta.reporte_robo || alerta.adeudos,
    );

    return {
      recibidas: parsed.data.length,
      insertadas: inserted.length,
      alertas,
      sincronizadas,
    };
  }

  /**
   * Lista todas las infracciones para el dashboard, más recientes primero.
   * Devuelve una proyección con los campos que consume el frontend.
   */
  public async listarInfracciones(): Promise<InfraccionListItem[]> {
    return this.db
      .select({
        id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
        motivo: infracciones.motivo,
        fecha_hora: infracciones.created_at,
        oficial_id: infracciones.oficial_id,
        estado: infracciones.estatus,
        latitud: infracciones.latitud,
        longitud: infracciones.longitud,
        direccion_formateada: infracciones.direccion_formateada,
        edad_conductor: infracciones.edad_conductor,
      })
      .from(infracciones)
      .orderBy(desc(infracciones.created_at));
  }

  /**
   * Umbral de infracciones acumuladas a partir del cual el vehículo debe ser
   * inmovilizado. Se evalúa con `>=` (no `===`) para que la alerta se dispare
   * SIEMPRE de la 3ra infracción en adelante, no solo exactamente en la 3ra.
   */
  private static readonly UMBRAL_INMOVILIZACION = 3;

  private async checkAlertasVehiculo(placa: string): Promise<AlertaVehiculo> {
    const [conteo] = await this.db
      .select({ total: count() })
      .from(infracciones)
      .where(eq(infracciones.placa_vehiculo, placa));

    const infracciones_previas = conteo?.total ?? 0;

    // Fuentes externas simuladas (SEMOVI / reporte de robo vehicular).
    const reporte_robo = Math.random() < 0.1;
    const adeudos = Math.random() < 0.2;

    // Regla de negocio (HU001): se inmoviliza si el vehículo acumula 3 O MÁS
    // infracciones (>= UMBRAL, antes fallaba por comparar === 3) o si tiene un
    // reporte de robo activo. En ambos casos la alerta se dispara siempre.
    const inmovilizar =
      infracciones_previas >= InfraccionesService.UMBRAL_INMOVILIZACION ||
      reporte_robo;

    return {
      placa,
      infracciones_previas,
      reporte_robo,
      adeudos,
      inmovilizar,
    };
  }
}

export const infraccionesService = new InfraccionesService();
