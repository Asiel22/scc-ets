import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infracciones,
  quejaStatusEnum,
  quejas,
  type Queja,
  type QuejaStatus,
  type QuejaTipo,
  type Role,
} from '../db/schema.js';
import { construirFolioCorto } from '../utils/evidencias-zip-reports.js';
import { normalizarPlacaVehiculo } from '../utils/semovi-infraccion.js';

const idSchema = z.uuid();

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

const motivoQuejaSchema = z
  .string()
  .trim()
  .min(20, 'El motivo de la queja debe tener al menos 20 caracteres.')
  .max(2000, 'El motivo de la queja excede la longitud máxima (2000).');

const placaVehiculoSchema = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .optional();

const crearQuejaInfraccionSchema = z.object({
  tipo: z.literal('infraccion'),
  referencia_infraccion: z
    .string()
    .trim()
    .min(1, 'La referencia de infracción es requerida.'),
  placa_vehiculo: placaVehiculoSchema,
  motivo_queja: motivoQuejaSchema,
});

const crearQuejaGeneralSchema = z.object({
  tipo: z.literal('general'),
  placa_vehiculo: placaVehiculoSchema,
  motivo_queja: motivoQuejaSchema,
});

const crearQuejaSchema = z.discriminatedUnion('tipo', [
  crearQuejaInfraccionSchema,
  crearQuejaGeneralSchema,
]);

const listarQuejasQuerySchema = z.object({
  estatus: z.enum(quejaStatusEnum.enumValues).optional(),
  infraccion_id: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

const actualizarEstatusQuejaSchema = z.object({
  estatus: z.enum(quejaStatusEnum.enumValues),
  respuesta_admin: z.string().trim().optional(),
});

const TRANSICIONES_QUEJA: Record<QuejaStatus, readonly QuejaStatus[]> = {
  recibida: ['en_revision'],
  en_revision: ['resuelta'],
  resuelta: [],
};

const FOLIO_CORTO_REGEX = /^[0-9A-F]{8}$/;

export type QuejasErrorCode =
  | 'VALIDATION_ERROR'
  | 'QUEJA_NOT_FOUND'
  | 'INFRACCION_NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_STATUS'
  | 'PLACA_NO_COINCIDE'
  | 'FOLIO_AMBIGUO';

export type QuejasErrorDetails = Record<string, unknown>;

export class QuejasError extends Error {
  public readonly code: QuejasErrorCode;
  public readonly details?: QuejasErrorDetails;

  constructor(
    code: QuejasErrorCode,
    message: string,
    details?: QuejasErrorDetails,
  ) {
    super(message);
    this.name = 'QuejasError';
    this.code = code;
    this.details = details;
  }
}

export interface QuejaDetalle {
  id: string;
  tipo: QuejaTipo;
  infraccion_id: string | null;
  folio_infraccion: string | null;
  placa_vehiculo: string | null;
  motivo_queja: string;
  respuesta_admin: string | null;
  estatus: QuejaStatus;
  created_at: Date;
  updated_at: Date;
}

export interface ListarQuejasResult {
  items: QuejaDetalle[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface AuthActor {
  id: string;
  rol: Role;
}

export interface QuejasServiceOptions {
  db?: DB;
}

interface InfraccionResuelta {
  id: string;
  placa_vehiculo: string;
}

interface QuejaConInfraccion {
  queja: Queja;
  infraccion_placa: string | null;
}

export function normalizarReferenciaInfraccion(referencia: string): string {
  const sinHash = referencia.trim().replace(/^#/, '');
  if (idSchema.safeParse(sinHash).success) {
    return sinHash.toLowerCase();
  }
  return sinHash.toUpperCase();
}

export class QuejasService {
  private readonly db: DB;

  constructor(options: QuejasServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async crearQueja(body: unknown): Promise<QuejaDetalle> {
    const parsed = crearQuejaSchema.safeParse(body);
    if (!parsed.success) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    if (parsed.data.tipo === 'general') {
      return this.crearQuejaGeneral(parsed.data);
    }

    return this.crearQuejaInfraccion(parsed.data);
  }

  public async obtenerQueja(
    quejaId: string,
    actor?: AuthActor,
  ): Promise<QuejaDetalle> {
    const idParsed = idSchema.safeParse(quejaId);
    if (!idParsed.success) {
      throw new QuejasError('QUEJA_NOT_FOUND', 'La queja no existe.');
    }

    const fila = await this.cargarQuejaConDetalle(idParsed.data);
    if (!fila) {
      throw new QuejasError('QUEJA_NOT_FOUND', 'La queja no existe.');
    }

    if (actor && actor.rol !== 'admin_scc') {
      throw new QuejasError(
        'FORBIDDEN',
        'No cuentas con permisos para consultar esta queja.',
      );
    }

    return this.mapearQuejaDetalle(fila.queja, fila.infraccion_placa);
  }

  public async listarQuejas(
    actor: AuthActor,
    query: unknown,
  ): Promise<ListarQuejasResult> {
    if (actor.rol !== 'admin_scc') {
      throw new QuejasError(
        'FORBIDDEN',
        'Solo administradores pueden listar quejas.',
      );
    }

    const parsed = listarQuejasQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const { estatus, infraccion_id, page, limit } = parsed.data;
    const offset = (page - 1) * limit;
    const condiciones: SQL[] = [];

    if (estatus) {
      condiciones.push(eq(quejas.estatus, estatus));
    }
    if (infraccion_id) {
      condiciones.push(eq(quejas.infraccion_id, infraccion_id));
    }

    const whereClause =
      condiciones.length > 0 ? and(...condiciones) : undefined;

    const [filas, totalRows] = await Promise.all([
      this.db
        .select({
          queja: quejas,
          infraccion_placa: infracciones.placa_vehiculo,
        })
        .from(quejas)
        .leftJoin(infracciones, eq(quejas.infraccion_id, infracciones.id))
        .where(whereClause)
        .orderBy(desc(quejas.created_at))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(quejas)
        .where(whereClause),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      items: filas.map((fila) =>
        this.mapearQuejaDetalle(fila.queja, fila.infraccion_placa),
      ),
      pagination: {
        page,
        limit,
        total,
        total_pages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  public async actualizarEstatusQueja(
    quejaId: string,
    actor: AuthActor,
    body: unknown,
  ): Promise<QuejaDetalle> {
    if (actor.rol !== 'admin_scc') {
      throw new QuejasError(
        'FORBIDDEN',
        'Solo administradores pueden actualizar el estatus de una queja.',
      );
    }

    const idParsed = idSchema.safeParse(quejaId);
    if (!idParsed.success) {
      throw new QuejasError('QUEJA_NOT_FOUND', 'La queja no existe.');
    }

    const parsed = actualizarEstatusQuejaSchema.safeParse(body);
    if (!parsed.success) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const existente = await this.cargarQuejaConDetalle(idParsed.data);
    if (!existente) {
      throw new QuejasError('QUEJA_NOT_FOUND', 'La queja no existe.');
    }

    const nuevoEstatus = parsed.data.estatus;
    if (existente.queja.estatus !== nuevoEstatus) {
      const permitidos = TRANSICIONES_QUEJA[existente.queja.estatus];
      if (!permitidos.includes(nuevoEstatus)) {
        throw new QuejasError(
          'INVALID_STATUS',
          `No se puede cambiar de '${existente.queja.estatus}' a '${nuevoEstatus}'.`,
          {
            estatus_actual: existente.queja.estatus,
            estatus_solicitado: nuevoEstatus,
          },
        );
      }
    }

    this.validarRespuestaAdmin(
      nuevoEstatus,
      existente.queja.estatus,
      parsed.data.respuesta_admin,
    );

    const [actualizada] = await this.db
      .update(quejas)
      .set({
        estatus: nuevoEstatus,
        ...(parsed.data.respuesta_admin !== undefined
          ? { respuesta_admin: parsed.data.respuesta_admin }
          : {}),
        updated_at: new Date(),
      })
      .where(eq(quejas.id, existente.queja.id))
      .returning();

    if (!actualizada) {
      throw new QuejasError('QUEJA_NOT_FOUND', 'La queja no existe.');
    }

    return this.mapearQuejaDetalle(actualizada, existente.infraccion_placa);
  }

  private async crearQuejaGeneral(
    data: z.infer<typeof crearQuejaGeneralSchema>,
  ): Promise<QuejaDetalle> {
    const placaNormalizada = data.placa_vehiculo
      ? normalizarPlacaVehiculo(data.placa_vehiculo)
      : null;

    const [insertada] = await this.db
      .insert(quejas)
      .values({
        tipo: 'general',
        infraccion_id: null,
        placa_vehiculo: placaNormalizada,
        motivo_queja: data.motivo_queja,
        estatus: 'recibida',
      })
      .returning();

    if (!insertada) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'No se pudo registrar la queja.',
      );
    }

    return this.mapearQuejaDetalle(insertada, null);
  }

  private async crearQuejaInfraccion(
    data: z.infer<typeof crearQuejaInfraccionSchema>,
  ): Promise<QuejaDetalle> {
    const infraccion = await this.resolverInfraccionPorReferencia(
      data.referencia_infraccion,
      data.placa_vehiculo,
    );

    const [insertada] = await this.db
      .insert(quejas)
      .values({
        tipo: 'infraccion',
        infraccion_id: infraccion.id,
        placa_vehiculo: null,
        motivo_queja: data.motivo_queja,
        estatus: 'recibida',
      })
      .returning();

    if (!insertada) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'No se pudo registrar la queja.',
      );
    }

    return this.mapearQuejaDetalle(insertada, infraccion.placa_vehiculo);
  }

  private async resolverInfraccionPorReferencia(
    referencia: string,
    placaOpcional?: string,
  ): Promise<InfraccionResuelta> {
    const normalizada = normalizarReferenciaInfraccion(referencia);

    if (idSchema.safeParse(normalizada).success) {
      const [infraccion] = await this.db
        .select({
          id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
        })
        .from(infracciones)
        .where(eq(infracciones.id, normalizada))
        .limit(1);

      if (!infraccion) {
        throw new QuejasError(
          'INFRACCION_NOT_FOUND',
          'La infracción asociada a la queja no existe.',
        );
      }

      this.validarPlacaConInfraccion(infraccion, placaOpcional);
      return infraccion;
    }

    if (!FOLIO_CORTO_REGEX.test(normalizada)) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        {
          referencia_infraccion: [
            'Debe ser un UUID completo o un folio corto de 8 caracteres hexadecimales.',
          ],
        },
      );
    }

    const coincidencias = await this.db
      .select({
        id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
      })
      .from(infracciones)
      .where(
        sql`upper(replace(${infracciones.id}::text, '-', '')) like ${`${normalizada}%`}`,
      );

    if (coincidencias.length === 0) {
      throw new QuejasError(
        'INFRACCION_NOT_FOUND',
        'La infracción asociada a la queja no existe.',
      );
    }

    if (coincidencias.length === 1) {
      this.validarPlacaConInfraccion(coincidencias[0]!, placaOpcional);
      return coincidencias[0]!;
    }

    if (!placaOpcional) {
      throw new QuejasError(
        'FOLIO_AMBIGUO',
        'El folio coincide con más de una infracción. Proporciona la placa del vehículo para identificarla.',
      );
    }

    const placaNormalizada = normalizarPlacaVehiculo(placaOpcional);
    const filtradas = coincidencias.filter(
      (infraccion) =>
        normalizarPlacaVehiculo(infraccion.placa_vehiculo) ===
        placaNormalizada,
    );

    if (filtradas.length === 0) {
      throw new QuejasError(
        'PLACA_NO_COINCIDE',
        'La placa proporcionada no coincide con la infracción indicada.',
      );
    }

    if (filtradas.length > 1) {
      throw new QuejasError(
        'FOLIO_AMBIGUO',
        'El folio y la placa coinciden con más de una infracción.',
      );
    }

    return filtradas[0]!;
  }

  private validarRespuestaAdmin(
    estatusDestino: QuejaStatus,
    estatusActual: QuejaStatus,
    respuestaAdmin?: string,
  ): void {
    if (
      respuestaAdmin !== undefined &&
      respuestaAdmin.length > 0 &&
      respuestaAdmin.length < 20
    ) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'La respuesta administrativa debe tener al menos 20 caracteres.',
        {
          respuesta_admin: [
            'La respuesta administrativa debe tener al menos 20 caracteres.',
          ],
        },
      );
    }

    const transicionAResuelta =
      estatusDestino === 'resuelta' && estatusActual !== 'resuelta';

    if (
      transicionAResuelta &&
      (!respuestaAdmin || respuestaAdmin.length < 20)
    ) {
      throw new QuejasError(
        'VALIDATION_ERROR',
        'La respuesta administrativa es requerida al marcar la queja como resuelta.',
        {
          respuesta_admin: [
            'La respuesta administrativa es requerida al marcar la queja como resuelta.',
          ],
        },
      );
    }
  }

  private validarPlacaConInfraccion(
    infraccion: InfraccionResuelta,
    placaOpcional?: string,
  ): void {
    if (!placaOpcional) {
      return;
    }

    const placaNormalizada = normalizarPlacaVehiculo(placaOpcional);
    const placaInfraccion = normalizarPlacaVehiculo(infraccion.placa_vehiculo);
    if (placaNormalizada !== placaInfraccion) {
      throw new QuejasError(
        'PLACA_NO_COINCIDE',
        'La placa proporcionada no coincide con la infracción indicada.',
      );
    }
  }

  private async cargarQuejaConDetalle(
    quejaId: string,
  ): Promise<QuejaConInfraccion | undefined> {
    const [fila] = await this.db
      .select({
        queja: quejas,
        infraccion_placa: infracciones.placa_vehiculo,
      })
      .from(quejas)
      .leftJoin(infracciones, eq(quejas.infraccion_id, infracciones.id))
      .where(eq(quejas.id, quejaId))
      .limit(1);

    return fila;
  }

  private mapearQuejaDetalle(
    queja: Queja,
    infraccionPlaca: string | null,
  ): QuejaDetalle {
    const placaVehiculo =
      queja.tipo === 'infraccion'
        ? (infraccionPlaca ?? null)
        : (queja.placa_vehiculo ?? null);

    return {
      id: queja.id,
      tipo: queja.tipo,
      infraccion_id: queja.infraccion_id,
      folio_infraccion: queja.infraccion_id
        ? construirFolioCorto(queja.infraccion_id)
        : null,
      placa_vehiculo: placaVehiculo,
      motivo_queja: queja.motivo_queja,
      respuesta_admin: queja.respuesta_admin ?? null,
      estatus: queja.estatus,
      created_at: queja.created_at,
      updated_at: queja.updated_at,
    };
  }
}

export const quejasService = new QuejasService();
