import { and, asc, count, desc, eq, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  apoyoStatusEnum,
  solicitudesApoyo,
  usuarios,
  type ApoyoStatus,
  type Role,
  type SolicitudApoyo,
} from '../db/schema.js';
import {
  coordenadaLatitudSchema,
  coordenadaLongitudSchema,
} from '../utils/semovi-infraccion.js';

const idSchema = z.uuid();

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

const crearSolicitudApoyoSchema = z.object({
  latitud: coordenadaLatitudSchema,
  longitud: coordenadaLongitudSchema,
});

const listarSolicitudesApoyoQuerySchema = z.object({
  estatus: z.enum(apoyoStatusEnum.enumValues).optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

const actualizarEstatusApoyoSchema = z.object({
  estatus: z.enum(apoyoStatusEnum.enumValues),
});

const TRANSICIONES_APOYO: Record<ApoyoStatus, readonly ApoyoStatus[]> = {
  pendiente: ['en_camino'],
  en_camino: ['completada'],
  completada: [],
};

export type MedioAmbienteErrorCode =
  | 'VALIDATION_ERROR'
  | 'SOLICITUD_NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_STATUS';

export type MedioAmbienteErrorDetails = Record<string, unknown>;

export class MedioAmbienteError extends Error {
  public readonly code: MedioAmbienteErrorCode;
  public readonly details?: MedioAmbienteErrorDetails;

  constructor(
    code: MedioAmbienteErrorCode,
    message: string,
    details?: MedioAmbienteErrorDetails,
  ) {
    super(message);
    this.name = 'MedioAmbienteError';
    this.code = code;
    this.details = details;
  }
}

export interface SolicitudApoyoItem {
  id: string;
  oficial_solicitante_id: string;
  oficial_solicitante_placa: string | null;
  oficial_asignado_id: string | null;
  oficial_asignado_placa: string | null;
  latitud: string;
  longitud: string;
  estatus: ApoyoStatus;
  created_at: Date;
}

export interface ListarSolicitudesApoyoResult {
  items: SolicitudApoyoItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CrearSolicitudApoyoResult {
  solicitud: SolicitudApoyo;
  mensaje_confirmacion: string;
}

export interface AtenderSolicitudApoyoResult {
  solicitud: SolicitudApoyoItem;
  ruta: {
    destino_latitud: string;
    destino_longitud: string;
  };
  notificacion: {
    tipo: 'web';
    mensaje: string;
    destinatario_placa: string | null;
  };
}

export interface ActualizarEstatusApoyoResult {
  solicitud: SolicitudApoyoItem;
}

export interface AuthActor {
  id: string;
  rol: Role;
}

export interface MedioAmbienteServiceOptions {
  db?: DB;
}

export class MedioAmbienteService {
  private readonly db: DB;

  constructor(options: MedioAmbienteServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async crearSolicitudApoyo(
    actor: AuthActor,
    body: unknown,
  ): Promise<CrearSolicitudApoyoResult> {
    this.assertRol(actor, ['medio_ambiente'], 'crear solicitudes de apoyo');

    const parsed = crearSolicitudApoyoSchema.safeParse(body);
    if (!parsed.success) {
      throw new MedioAmbienteError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const [insertada] = await this.db
      .insert(solicitudesApoyo)
      .values({
        oficial_solicitante_id: actor.id,
        latitud: String(parsed.data.latitud),
        longitud: String(parsed.data.longitud),
        estatus: 'pendiente',
      })
      .returning();

    if (!insertada) {
      throw new MedioAmbienteError(
        'VALIDATION_ERROR',
        'No se pudo registrar la solicitud de apoyo.',
      );
    }

    return {
      solicitud: insertada,
      mensaje_confirmacion:
        'Tu solicitud de apoyo fue enviada y está en espera de asignación.',
    };
  }

  public async listarSolicitudesApoyo(
    actor: AuthActor,
    query: unknown,
  ): Promise<ListarSolicitudesApoyoResult> {
    this.assertRol(
      actor,
      ['medio_ambiente', 'transito', 'admin_scc'],
      'consultar solicitudes de apoyo',
    );

    const parsed = listarSolicitudesApoyoQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new MedioAmbienteError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const { estatus, page, limit } = parsed.data;
    const offset = (page - 1) * limit;
    const condiciones: SQL[] = [];

    if (actor.rol === 'medio_ambiente') {
      condiciones.push(eq(solicitudesApoyo.oficial_solicitante_id, actor.id));
      if (estatus) {
        condiciones.push(eq(solicitudesApoyo.estatus, estatus));
      }
    } else if (actor.rol === 'transito') {
      if (!estatus) {
        condiciones.push(eq(solicitudesApoyo.estatus, 'pendiente'));
      } else if (estatus === 'pendiente' || estatus === 'en_camino') {
        condiciones.push(eq(solicitudesApoyo.estatus, estatus));
      } else if (estatus === 'completada') {
        condiciones.push(eq(solicitudesApoyo.estatus, 'completada'));
        condiciones.push(eq(solicitudesApoyo.oficial_asignado_id, actor.id));
      }
    } else if (actor.rol === 'admin_scc' && estatus) {
      condiciones.push(eq(solicitudesApoyo.estatus, estatus));
    }

    const whereClause =
      condiciones.length > 0 ? and(...condiciones) : undefined;

    const solicitante = alias(usuarios, 'solicitante');
    const asignado = alias(usuarios, 'asignado');

    const [filas, totalRows] = await Promise.all([
      this.db
        .select({
          id: solicitudesApoyo.id,
          oficial_solicitante_id: solicitudesApoyo.oficial_solicitante_id,
          oficial_solicitante_placa: solicitante.placa_empleado,
          oficial_asignado_id: solicitudesApoyo.oficial_asignado_id,
          oficial_asignado_placa: asignado.placa_empleado,
          latitud: solicitudesApoyo.latitud,
          longitud: solicitudesApoyo.longitud,
          estatus: solicitudesApoyo.estatus,
          created_at: solicitudesApoyo.created_at,
        })
        .from(solicitudesApoyo)
        .leftJoin(
          solicitante,
          eq(solicitudesApoyo.oficial_solicitante_id, solicitante.id),
        )
        .leftJoin(
          asignado,
          eq(solicitudesApoyo.oficial_asignado_id, asignado.id),
        )
        .where(whereClause)
        .orderBy(
          actor.rol === 'transito'
            ? asc(solicitudesApoyo.created_at)
            : desc(solicitudesApoyo.created_at),
        )
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(solicitudesApoyo)
        .where(whereClause),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      items: filas,
      pagination: {
        page,
        limit,
        total,
        total_pages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  public async atenderSolicitudApoyo(
    solicitudId: string,
    actor: AuthActor,
  ): Promise<AtenderSolicitudApoyoResult> {
    this.assertRol(actor, ['transito', 'admin_scc'], 'atender solicitudes de apoyo');

    const idParsed = idSchema.safeParse(solicitudId);
    if (!idParsed.success) {
      throw new MedioAmbienteError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de apoyo no existe.',
      );
    }

    const solicitud = await this.obtenerSolicitudPorId(idParsed.data);

    if (solicitud.estatus !== 'pendiente') {
      throw new MedioAmbienteError(
        'INVALID_STATUS',
        'Solo se pueden atender solicitudes en estatus pendiente.',
        { estatus_actual: solicitud.estatus },
      );
    }

    const [actualizada] = await this.db
      .update(solicitudesApoyo)
      .set({
        estatus: 'en_camino',
        oficial_asignado_id: actor.id,
      })
      .where(eq(solicitudesApoyo.id, solicitud.id))
      .returning();

    if (!actualizada) {
      throw new MedioAmbienteError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de apoyo no existe.',
      );
    }

    const item = await this.mapearSolicitudItem(actualizada);

    return {
      solicitud: item,
      ruta: {
        destino_latitud: actualizada.latitud,
        destino_longitud: actualizada.longitud,
      },
      notificacion: {
        tipo: 'web',
        mensaje:
          'Un oficial de tránsito aceptó tu solicitud de apoyo y está en camino.',
        destinatario_placa: item.oficial_solicitante_placa,
      },
    };
  }

  public async actualizarEstatusSolicitudApoyo(
    solicitudId: string,
    actor: AuthActor,
    body: unknown,
  ): Promise<ActualizarEstatusApoyoResult> {
    const idParsed = idSchema.safeParse(solicitudId);
    if (!idParsed.success) {
      throw new MedioAmbienteError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de apoyo no existe.',
      );
    }

    const parsed = actualizarEstatusApoyoSchema.safeParse(body);
    if (!parsed.success) {
      throw new MedioAmbienteError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const solicitud = await this.obtenerSolicitudPorId(idParsed.data);
    const nuevoEstatus = parsed.data.estatus;

    this.validarTransicionApoyo(solicitud, nuevoEstatus, actor);
    this.assertPuedeActualizarEstatus(solicitud, actor, nuevoEstatus);

    const [actualizada] = await this.db
      .update(solicitudesApoyo)
      .set({ estatus: nuevoEstatus })
      .where(eq(solicitudesApoyo.id, solicitud.id))
      .returning();

    if (!actualizada) {
      throw new MedioAmbienteError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de apoyo no existe.',
      );
    }

    return {
      solicitud: await this.mapearSolicitudItem(actualizada),
    };
  }

  private assertRol(
    actor: AuthActor,
    rolesPermitidos: Role[],
    accion: string,
  ): void {
    if (!rolesPermitidos.includes(actor.rol)) {
      throw new MedioAmbienteError(
        'FORBIDDEN',
        `No cuentas con permisos para ${accion}.`,
      );
    }
  }

  private validarTransicionApoyo(
    solicitud: SolicitudApoyo,
    nuevoEstatus: ApoyoStatus,
    actor: AuthActor,
  ): void {
    if (solicitud.estatus === nuevoEstatus) {
      return;
    }

    const permitidos = TRANSICIONES_APOYO[solicitud.estatus];
    if (!permitidos.includes(nuevoEstatus)) {
      throw new MedioAmbienteError(
        'INVALID_STATUS',
        `No se puede cambiar de '${solicitud.estatus}' a '${nuevoEstatus}'.`,
        {
          estatus_actual: solicitud.estatus,
          estatus_solicitado: nuevoEstatus,
        },
      );
    }

    if (
      nuevoEstatus === 'en_camino' &&
      actor.rol === 'transito' &&
      solicitud.oficial_asignado_id &&
      solicitud.oficial_asignado_id !== actor.id
    ) {
      throw new MedioAmbienteError(
        'FORBIDDEN',
        'La solicitud ya fue asignada a otro oficial de tránsito.',
      );
    }
  }

  private assertPuedeActualizarEstatus(
    solicitud: SolicitudApoyo,
    actor: AuthActor,
    nuevoEstatus: ApoyoStatus,
  ): void {
    if (actor.rol === 'admin_scc') {
      return;
    }

    if (actor.rol === 'medio_ambiente') {
      if (solicitud.oficial_solicitante_id !== actor.id) {
        throw new MedioAmbienteError(
          'FORBIDDEN',
          'Solo puedes actualizar tus propias solicitudes de apoyo.',
        );
      }
      if (nuevoEstatus !== 'completada') {
        throw new MedioAmbienteError(
          'FORBIDDEN',
          'Como oficial de medio ambiente solo puedes marcar la solicitud como completada.',
        );
      }
      return;
    }

    if (actor.rol === 'transito') {
      if (nuevoEstatus === 'en_camino') {
        return;
      }
      if (
        nuevoEstatus === 'completada' &&
        solicitud.oficial_asignado_id === actor.id
      ) {
        return;
      }
      throw new MedioAmbienteError(
        'FORBIDDEN',
        'No cuentas con permisos para actualizar el estatus de esta solicitud.',
      );
    }

    throw new MedioAmbienteError(
      'FORBIDDEN',
      'No cuentas con permisos para actualizar el estatus de esta solicitud.',
    );
  }

  private async obtenerSolicitudPorId(id: string): Promise<SolicitudApoyo> {
    const [solicitud] = await this.db
      .select()
      .from(solicitudesApoyo)
      .where(eq(solicitudesApoyo.id, id))
      .limit(1);

    if (!solicitud) {
      throw new MedioAmbienteError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de apoyo no existe.',
      );
    }

    return solicitud;
  }

  private async mapearSolicitudItem(
    solicitud: SolicitudApoyo,
  ): Promise<SolicitudApoyoItem> {
    const [solicitante] = await this.db
      .select({ placa_empleado: usuarios.placa_empleado })
      .from(usuarios)
      .where(eq(usuarios.id, solicitud.oficial_solicitante_id))
      .limit(1);

    let oficialAsignadoPlaca: string | null = null;
    if (solicitud.oficial_asignado_id) {
      const [asignado] = await this.db
        .select({ placa_empleado: usuarios.placa_empleado })
        .from(usuarios)
        .where(eq(usuarios.id, solicitud.oficial_asignado_id))
        .limit(1);
      oficialAsignadoPlaca = asignado?.placa_empleado ?? null;
    }

    return {
      id: solicitud.id,
      oficial_solicitante_id: solicitud.oficial_solicitante_id,
      oficial_solicitante_placa: solicitante?.placa_empleado ?? null,
      oficial_asignado_id: solicitud.oficial_asignado_id,
      oficial_asignado_placa: oficialAsignadoPlaca,
      latitud: solicitud.latitud,
      longitud: solicitud.longitud,
      estatus: solicitud.estatus,
      created_at: solicitud.created_at,
    };
  }
}

export const medioAmbienteService = new MedioAmbienteService();
