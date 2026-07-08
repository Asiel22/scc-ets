import { and, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infracciones,
  notificacionesCiudadanas,
  type InfraccionStatus,
  type NotificacionCiudadanaTipo,
} from '../db/schema.js';
import { construirFolioCiudadano } from '../utils/folio-ciudadano.js';
import { normalizarPlacaVehiculo } from '../utils/semovi-infraccion.js';

const DEFAULT_NOTIFICACIONES_LIMIT = 20;
const MAX_NOTIFICACIONES_LIMIT = 100;

const listarNotificacionesQuerySchema = z.object({
  solo_no_vistas: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((valor) => {
      if (valor === undefined) {
        return undefined;
      }
      if (typeof valor === 'boolean') {
        return valor;
      }
      return valor === 'true';
    }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_NOTIFICACIONES_LIMIT)
    .default(DEFAULT_NOTIFICACIONES_LIMIT),
});

const marcarVistasSchema = z.object({
  ids: z.array(z.string().uuid()).optional(),
});

export type NotificacionesCiudadanasErrorCode =
  | 'VALIDATION_ERROR'
  | 'INTERNAL_ERROR';

export class NotificacionesCiudadanasError extends Error {
  public readonly code: NotificacionesCiudadanasErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: NotificacionesCiudadanasErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'NotificacionesCiudadanasError';
    this.code = code;
    this.details = details;
  }
}

export interface NotificacionCiudadanaInfraccionResumen {
  folio_ciudadano: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: InfraccionStatus;
  created_at: Date;
}

export interface NotificacionCiudadanaItem {
  id: string;
  tipo: NotificacionCiudadanaTipo;
  mensaje: string;
  vista: boolean;
  created_at: Date;
  vista_at: Date | null;
  infraccion: NotificacionCiudadanaInfraccionResumen;
}

export interface ListarNotificacionesCiudadanoResult {
  placa_vehiculo: string;
  total_no_vistas: number;
  items: NotificacionCiudadanaItem[];
}

export interface MarcarNotificacionesVistasResult {
  marcadas: number;
}

export interface NotificacionesCiudadanasServiceOptions {
  db?: DB;
}

function condicionPlacaNotificacion(placaNormalizada: string) {
  return sql`upper(replace(replace(${notificacionesCiudadanas.placa_vehiculo}, ' ', ''), '-', '')) = ${placaNormalizada}`;
}

export function construirMensajeNuevaInfraccion(placaNormalizada: string): string {
  return `Nueva infracción registrada para la placa ${placaNormalizada}.`;
}

export async function crearNotificacionNuevaInfraccion(
  db: DB,
  infraccion: { id: string; placa_vehiculo: string },
): Promise<{ creada: boolean }> {
  const placaNormalizada = normalizarPlacaVehiculo(infraccion.placa_vehiculo);
  const mensaje = construirMensajeNuevaInfraccion(placaNormalizada);

  const [insertada] = await db
    .insert(notificacionesCiudadanas)
    .values({
      placa_vehiculo: placaNormalizada,
      infraccion_id: infraccion.id,
      tipo: 'nueva_infraccion',
      mensaje,
    })
    .onConflictDoNothing({
      target: [
        notificacionesCiudadanas.infraccion_id,
        notificacionesCiudadanas.tipo,
      ],
    })
    .returning({ id: notificacionesCiudadanas.id });

  return { creada: Boolean(insertada) };
}

export class NotificacionesCiudadanasService {
  private readonly db: DB;

  constructor(options: NotificacionesCiudadanasServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async contarNoVistasPorPlaca(placaNormalizada: string): Promise<number> {
    const [resultado] = await this.db
      .select({ total: count() })
      .from(notificacionesCiudadanas)
      .where(
        and(
          condicionPlacaNotificacion(placaNormalizada),
          eq(notificacionesCiudadanas.vista, false),
        ),
      );

    return Number(resultado?.total ?? 0);
  }

  public async obtenerInfraccionIdsConNotificacionNoVista(
    placaNormalizada: string,
    infraccionIds: string[],
  ): Promise<Set<string>> {
    if (infraccionIds.length === 0) {
      return new Set();
    }

    const filas = await this.db
      .select({ infraccion_id: notificacionesCiudadanas.infraccion_id })
      .from(notificacionesCiudadanas)
      .where(
        and(
          condicionPlacaNotificacion(placaNormalizada),
          eq(notificacionesCiudadanas.vista, false),
          inArray(notificacionesCiudadanas.infraccion_id, infraccionIds),
        ),
      );

    return new Set(filas.map((fila) => fila.infraccion_id));
  }

  public async listarNotificacionesPorPlaca(
    placa: string,
    query: unknown,
  ): Promise<ListarNotificacionesCiudadanoResult> {
    const placaNormalizada = this.normalizarPlacaPath(placa);
    const parsed = listarNotificacionesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new NotificacionesCiudadanasError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const { solo_no_vistas: soloNoVistas, limit } = parsed.data;
    const condiciones: SQL[] = [
      condicionPlacaNotificacion(placaNormalizada),
    ];

    if (soloNoVistas === true) {
      condiciones.push(eq(notificacionesCiudadanas.vista, false));
    }

    const [filas, totalNoVistas] = await Promise.all([
      this.db
        .select({
          id: notificacionesCiudadanas.id,
          tipo: notificacionesCiudadanas.tipo,
          mensaje: notificacionesCiudadanas.mensaje,
          vista: notificacionesCiudadanas.vista,
          created_at: notificacionesCiudadanas.created_at,
          vista_at: notificacionesCiudadanas.vista_at,
          infraccion_id: notificacionesCiudadanas.infraccion_id,
          motivo: infracciones.motivo,
          placa_infraccion: infracciones.placa_vehiculo,
          estatus: infracciones.estatus,
          infraccion_created_at: infracciones.created_at,
        })
        .from(notificacionesCiudadanas)
        .innerJoin(
          infracciones,
          eq(notificacionesCiudadanas.infraccion_id, infracciones.id),
        )
        .where(and(...condiciones))
        .orderBy(desc(notificacionesCiudadanas.created_at))
        .limit(limit),
      this.contarNoVistasPorPlaca(placaNormalizada),
    ]);

    return {
      placa_vehiculo: placaNormalizada,
      total_no_vistas: totalNoVistas,
      items: filas.map((fila) => this.mapearNotificacionItem(fila)),
    };
  }

  public async marcarNotificacionesVistas(
    placa: string,
    body: unknown,
  ): Promise<MarcarNotificacionesVistasResult> {
    const placaNormalizada = this.normalizarPlacaPath(placa);
    const parsed = marcarVistasSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new NotificacionesCiudadanasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const condiciones: SQL[] = [
      condicionPlacaNotificacion(placaNormalizada),
      eq(notificacionesCiudadanas.vista, false),
    ];

    if (parsed.data.ids && parsed.data.ids.length > 0) {
      condiciones.push(inArray(notificacionesCiudadanas.id, parsed.data.ids));
    }

    const ahora = new Date();
    const actualizadas = await this.db
      .update(notificacionesCiudadanas)
      .set({ vista: true, vista_at: ahora })
      .where(and(...condiciones))
      .returning({ id: notificacionesCiudadanas.id });

    return { marcadas: actualizadas.length };
  }

  private normalizarPlacaPath(placa: string): string {
    const normalizada = normalizarPlacaVehiculo(placa);
    if (normalizada.length === 0) {
      throw new NotificacionesCiudadanasError(
        'VALIDATION_ERROR',
        'La placa del vehículo es inválida.',
      );
    }
    return normalizada;
  }

  private mapearNotificacionItem(fila: {
    id: string;
    tipo: NotificacionCiudadanaTipo;
    mensaje: string;
    vista: boolean;
    created_at: Date;
    vista_at: Date | null;
    infraccion_id: string;
    motivo: string;
    placa_infraccion: string;
    estatus: InfraccionStatus;
    infraccion_created_at: Date;
  }): NotificacionCiudadanaItem {
    return {
      id: fila.id,
      tipo: fila.tipo,
      mensaje: fila.mensaje,
      vista: fila.vista,
      created_at: fila.created_at,
      vista_at: fila.vista_at,
      infraccion: {
        folio_ciudadano: construirFolioCiudadano(fila.infraccion_id),
        placa_vehiculo: normalizarPlacaVehiculo(fila.placa_infraccion),
        motivo: fila.motivo,
        estatus: fila.estatus,
        created_at: fila.infraccion_created_at,
      },
    };
  }
}

export const notificacionesCiudadanasService =
  new NotificacionesCiudadanasService();
