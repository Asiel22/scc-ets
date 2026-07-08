import { and, count, desc, eq, gte, ilike, lte, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  auditoriaInfracciones,
  corralones,
  ingresosDeposito,
  infracciones,
  infraccionStatusEnum,
  usuarios,
  type AuditoriaInfraccion,
  type Corralon,
  type Infraccion,
  type InfraccionStatus,
  type IngresoDeposito,
} from '../db/schema.js';
import { edadConductorModificacionSchema } from '../utils/edad-conductor.js';
import {
  calcularEstadisticasInfracciones,
  type EstadisticasFiltrosAplicados,
  type EstadisticasResult,
} from '../utils/estadisticas.js';

const idSchema = z.uuid();

/** Máximo de caracteres que puede cambiar una corrección de placa (HU007). */
const MAX_CORRECCION_PLACA = 3;

/** Formato razonable de placa vehicular (alineado con reglas del frontend). */
const PLACA_VEHICULO_REGEX = /^[A-HJ-NPR-Z0-9]{6,7}$/;

const CAMPOS_AUDITABLES = [
  'placa_vehiculo',
  'motivo',
  'estatus',
  'edad_conductor',
] as const;

type CampoAuditable = (typeof CAMPOS_AUDITABLES)[number];
type ValorAuditable = string | number | null;

/** Paginación por defecto y cota superior del tamaño de página (HU006). */
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

/**
 * Distancia de Levenshtein: número mínimo de ediciones de un solo carácter
 * (inserción, eliminación o sustitución) para transformar `a` en `b`.
 * Implementación con una sola fila para mantener memoria en O(n).
 */
function distanciaLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const fila: number[] = Array.from({ length: n + 1 }, (_, i) => i);

  for (let i = 1; i <= m; i++) {
    let diagonal = fila[0];
    fila[0] = i;
    for (let j = 1; j <= n; j++) {
      const arriba = fila[j];
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      fila[j] = Math.min(
        fila[j] + 1, // eliminación
        fila[j - 1] + 1, // inserción
        diagonal + costo, // sustitución
      );
      diagonal = arriba;
    }
  }

  return fila[n];
}

/**
 * Query de búsqueda paginada (HU006). Todos los filtros son opcionales y se
 * combinan con AND. Las fechas se validan como string y se parsean en el
 * servicio para soportar ISO y `YYYY-MM-DD`.
 */
export const buscarInfraccionesQuerySchema = z.object({
  placa_vehiculo: z
    .union([z.string(), z.undefined()])
    .optional()
    .transform((valor) => {
      if (valor === undefined) {
        return undefined;
      }
      const normalizado = valor.trim();
      return normalizado.length > 0 ? normalizado : undefined;
    }),
  estatus: z.enum(infraccionStatusEnum.enumValues).optional(),
  fecha_inicio: z.string().trim().min(1).optional(),
  fecha_fin: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export type BuscarInfraccionesQuery = z.infer<
  typeof buscarInfraccionesQuerySchema
>;

export const estadisticasQuerySchema = z.object({
  fecha_inicio: z.string().trim().min(1).optional(),
  fecha_fin: z.string().trim().min(1).optional(),
});

export type EstadisticasQuery = z.infer<typeof estadisticasQuerySchema>;

export type { EstadisticasResult };

export interface DepositoInfraccionResumen {
  folio_ingreso: string;
  corralon_id: string;
  corralon_nombre: string;
  fecha_ingreso: Date;
  fecha_salida: Date | null;
  deposito_estado: 'activo' | 'egresado';
  activo: boolean;
}

export interface InfraccionAdminListItem {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: InfraccionStatus;
  estado: InfraccionStatus;
  created_at: Date;
  fecha_hora: Date;
  oficial_id: string;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  edad_conductor: number | null;
  en_deposito: boolean;
  deposito: DepositoInfraccionResumen | null;
}

export interface BuscarInfraccionesFiltrosAplicados {
  placa_vehiculo?: string;
  estatus?: InfraccionStatus;
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface BuscarInfraccionesPaginacion {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_next_page: boolean;
  has_previous_page: boolean;
}

export interface BuscarInfraccionesResult {
  items: InfraccionAdminListItem[];
  pagination: BuscarInfraccionesPaginacion;
  filters: BuscarInfraccionesFiltrosAplicados;
}

/**
 * Campos corregibles de una infracción (HU007). `.strict()` rechaza llaves
 * desconocidas para no permitir actualizaciones de columnas no autorizadas.
 */
export const modificarInfraccionSchema = z
  .object({
    placa_vehiculo: z.string().trim().min(1).max(20).optional(),
    motivo: z.string().trim().min(1).max(255).optional(),
    estatus: z.enum(infraccionStatusEnum.enumValues).optional(),
    motivo_anulacion: z.string().trim().min(10).optional(),
    autorizacion_anulacion: z.boolean().optional(),
    edad_conductor: edadConductorModificacionSchema,
  })
  .strict();

export type ModificarInfraccionInput = z.infer<typeof modificarInfraccionSchema>;

export interface CambiosAuditoriaJson {
  antes: Partial<Record<CampoAuditable, ValorAuditable>>;
  despues: Partial<Record<CampoAuditable, ValorAuditable>>;
  campos_modificados: CampoAuditable[];
  motivo_anulacion?: string;
  autorizacion_anulacion?: boolean;
}

export interface ModificarInfraccionResult {
  infraccion: Pick<
    Infraccion,
    | 'id'
    | 'placa_vehiculo'
    | 'motivo'
    | 'estatus'
    | 'edad_conductor'
    | 'created_at'
    | 'updated_at'
  >;
  auditoria: AuditoriaInfraccion;
}

export interface AuditoriaInfraccionItem {
  id: string;
  infraccion_id: string;
  administrador_id: string;
  administrador_placa: string;
  cambios_json: CambiosAuditoriaJson | Record<string, unknown>;
  created_at: Date;
}

export interface ObtenerAuditoriaInfraccionResult {
  infraccion_id: string;
  items: AuditoriaInfraccionItem[];
}

export type AdminErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'UNAUTHORIZED_ACTION'
  | 'PLACA_CORRECCION_EXCESIVA'
  | 'ANULACION_REQUIERE_AUTORIZACION'
  | 'SIN_CAMBIOS';

export type AdminErrorDetails = Record<string, unknown>;

export class AdminError extends Error {
  public readonly code: AdminErrorCode;
  public readonly details?: AdminErrorDetails;

  constructor(
    code: AdminErrorCode,
    message: string,
    details?: AdminErrorDetails,
  ) {
    super(message);
    this.name = 'AdminError';
    this.code = code;
    this.details = details;
  }
}

export interface AdminServiceOptions {
  db?: DB;
}

export class AdminService {
  private readonly db: DB;

  constructor(options: AdminServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  /**
   * Búsqueda dinámica de infracciones (HU006). Construye el `WHERE` únicamente
   * con los filtros presentes y los combina con AND. Sin filtros, devuelve
   * todas ordenadas por fecha de creación descendente con paginación y datos de
   * depósito cuando existan.
   */
  public async buscarInfracciones(
    query: unknown,
  ): Promise<BuscarInfraccionesResult> {
    const parsed = buscarInfraccionesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'Parámetros de búsqueda inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const {
      placa_vehiculo: placaVehiculo,
      estatus,
      fecha_inicio: fechaInicioRaw,
      fecha_fin: fechaFinRaw,
      page,
      limit,
    } = parsed.data;

    const fechaInicio = fechaInicioRaw
      ? this.parseFechaParam(fechaInicioRaw, 'inicio')
      : undefined;
    const fechaFin = fechaFinRaw
      ? this.parseFechaParam(fechaFinRaw, 'fin')
      : undefined;

    if (fechaInicio && fechaFin && fechaInicio.getTime() > fechaFin.getTime()) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'La fecha de inicio no puede ser posterior a la fecha fin.',
        { fecha_inicio: fechaInicioRaw, fecha_fin: fechaFinRaw },
      );
    }

    const whereClause = this.construirWhereBusqueda({
      placaVehiculo,
      estatus,
      fechaInicio,
      fechaFin,
    });
    const offset = (page - 1) * limit;

    const [filas, totalRow] = await Promise.all([
      this.db
        .select({
          infraccion: infracciones,
          ingreso: ingresosDeposito,
          corralon: corralones,
        })
        .from(infracciones)
        .leftJoin(
          ingresosDeposito,
          eq(ingresosDeposito.infraccion_id, infracciones.id),
        )
        .leftJoin(corralones, eq(corralones.id, ingresosDeposito.corralon_id))
        .where(whereClause)
        .orderBy(desc(infracciones.created_at))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(infracciones)
        .where(whereClause),
    ]);

    const total = totalRow[0]?.total ?? 0;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

    const filters: BuscarInfraccionesFiltrosAplicados = {};
    if (placaVehiculo) {
      filters.placa_vehiculo = placaVehiculo;
    }
    if (estatus) {
      filters.estatus = estatus;
    }
    if (fechaInicioRaw) {
      filters.fecha_inicio = fechaInicioRaw;
    }
    if (fechaFinRaw) {
      filters.fecha_fin = fechaFinRaw;
    }

    return {
      items: filas.map((fila) =>
        this.mapearInfraccionAdminListItem(
          fila.infraccion,
          fila.ingreso,
          fila.corralon,
        ),
      ),
      pagination: {
        page,
        limit,
        total,
        total_pages: totalPages,
        has_next_page: page < totalPages,
        has_previous_page: page > 1,
      },
      filters,
    };
  }

  private construirWhereBusqueda(filtros: {
    placaVehiculo?: string;
    estatus?: InfraccionStatus;
    fechaInicio?: Date;
    fechaFin?: Date;
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (filtros.placaVehiculo) {
      conditions.push(
        ilike(infracciones.placa_vehiculo, `%${filtros.placaVehiculo}%`),
      );
    }
    if (filtros.estatus) {
      conditions.push(eq(infracciones.estatus, filtros.estatus));
    }
    if (filtros.fechaInicio) {
      conditions.push(gte(infracciones.created_at, filtros.fechaInicio));
    }
    if (filtros.fechaFin) {
      conditions.push(lte(infracciones.created_at, filtros.fechaFin));
    }

    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  private parseFechaParam(
    valor: string,
    tipo: 'inicio' | 'fin',
  ): Date {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return tipo === 'inicio'
        ? new Date(`${valor}T00:00:00.000Z`)
        : new Date(`${valor}T23:59:59.999Z`);
    }

    const parsed = new Date(valor);
    if (Number.isNaN(parsed.getTime())) {
      throw new AdminError(
        'VALIDATION_ERROR',
        tipo === 'inicio'
          ? 'La fecha de inicio no es válida.'
          : 'La fecha fin no es válida.',
        { fecha: valor },
      );
    }

    return parsed;
  }

  private mapearInfraccionAdminListItem(
    infraccion: Infraccion,
    ingreso: IngresoDeposito | null,
    corralon: Corralon | null,
  ): InfraccionAdminListItem {
    const depositoActivo =
      ingreso !== null && ingreso.fecha_salida === null;

    return {
      id: infraccion.id,
      placa_vehiculo: infraccion.placa_vehiculo,
      motivo: infraccion.motivo,
      estatus: infraccion.estatus,
      estado: infraccion.estatus,
      created_at: infraccion.created_at,
      fecha_hora: infraccion.created_at,
      oficial_id: infraccion.oficial_id,
      latitud: infraccion.latitud,
      longitud: infraccion.longitud,
      direccion_formateada: infraccion.direccion_formateada,
      edad_conductor: infraccion.edad_conductor,
      en_deposito: depositoActivo,
      deposito:
        ingreso && corralon
          ? {
              folio_ingreso: ingreso.folio_ingreso,
              corralon_id: ingreso.corralon_id,
              corralon_nombre: corralon.nombre,
              fecha_ingreso: ingreso.created_at,
              fecha_salida: ingreso.fecha_salida,
              deposito_estado:
                ingreso.fecha_salida === null ? 'activo' : 'egresado',
              activo: ingreso.fecha_salida === null,
            }
          : null,
    };
  }

  /**
   * Modifica una infracción y deja traza de auditoría (HU007 + HU008) de forma
   * atómica: la actualización y el registro de auditoría viven en la misma
   * transacción, de modo que nunca exista un cambio sin su huella.
   */
  public async modificarInfraccion(
    infraccionId: string,
    administradorId: string,
    nuevosDatos: unknown,
  ): Promise<ModificarInfraccionResult> {
    if (!idSchema.safeParse(administradorId).success) {
      throw new AdminError(
        'UNAUTHORIZED_ACTION',
        'El administrador no está correctamente identificado.',
        { administrador_id: administradorId },
      );
    }

    if (!idSchema.safeParse(infraccionId).success) {
      throw new AdminError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    const parsed = modificarInfraccionSchema.safeParse(nuevosDatos);
    if (!parsed.success) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'Datos de modificación inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const datos = this.normalizarDatosModificacion(parsed.data);

    return this.db.transaction(async (tx) => {
      const [actual] = await tx
        .select()
        .from(infracciones)
        .where(eq(infracciones.id, infraccionId))
        .limit(1);

      if (!actual) {
        throw new AdminError(
          'INFRACCION_NOT_FOUND',
          'La infracción especificada no existe.',
          { infraccion_id: infraccionId },
        );
      }

      this.validarCorreccionPlaca(actual.placa_vehiculo, datos.placa_vehiculo);
      this.validarAnulacion(actual, datos);

      const cambiosJson = this.construirCambiosAuditoria(actual, datos);
      if (cambiosJson.campos_modificados.length === 0) {
        throw new AdminError(
          'SIN_CAMBIOS',
          'No se detectaron cambios en los datos enviados.',
        );
      }

      const updatePayload: Partial<
        Pick<
          Infraccion,
          'placa_vehiculo' | 'motivo' | 'estatus' | 'edad_conductor'
        >
      > = {};
      if (datos.placa_vehiculo !== undefined) {
        updatePayload.placa_vehiculo = datos.placa_vehiculo;
      }
      if (datos.motivo !== undefined) {
        updatePayload.motivo = datos.motivo;
      }
      if (datos.estatus !== undefined) {
        updatePayload.estatus = datos.estatus;
      }
      if (datos.edad_conductor !== undefined) {
        updatePayload.edad_conductor = datos.edad_conductor;
      }

      const [actualizada] = await tx
        .update(infracciones)
        .set({ ...updatePayload, updated_at: new Date() })
        .where(eq(infracciones.id, infraccionId))
        .returning();

      if (!actualizada) {
        throw new AdminError(
          'INFRACCION_NOT_FOUND',
          'La infracción dejó de existir durante la actualización.',
          { infraccion_id: infraccionId },
        );
      }

      const [auditoria] = await tx
        .insert(auditoriaInfracciones)
        .values({
          infraccion_id: infraccionId,
          administrador_id: administradorId,
          cambios_json: cambiosJson,
        })
        .returning();

      if (!auditoria) {
        throw new AdminError(
          'VALIDATION_ERROR',
          'No se pudo registrar la auditoría de la infracción.',
        );
      }

      return {
        infraccion: {
          id: actualizada.id,
          placa_vehiculo: actualizada.placa_vehiculo,
          motivo: actualizada.motivo,
          estatus: actualizada.estatus,
          edad_conductor: actualizada.edad_conductor,
          created_at: actualizada.created_at,
          updated_at: actualizada.updated_at,
        },
        auditoria,
      };
    });
  }

  /**
   * HU008 — Consulta el historial de auditoría de una infracción, ordenado por
   * fecha descendente e incluyendo la placa del administrador que realizó cada
   * cambio.
   */
  public async obtenerAuditoriaInfraccion(
    infraccionId: string,
  ): Promise<ObtenerAuditoriaInfraccionResult> {
    if (!idSchema.safeParse(infraccionId).success) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'El identificador de la infracción no es un UUID válido.',
        { infraccion_id: infraccionId },
      );
    }

    const [infraccion] = await this.db
      .select({ id: infracciones.id })
      .from(infracciones)
      .where(eq(infracciones.id, infraccionId))
      .limit(1);

    if (!infraccion) {
      throw new AdminError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    const filas = await this.db
      .select({
        id: auditoriaInfracciones.id,
        infraccion_id: auditoriaInfracciones.infraccion_id,
        administrador_id: auditoriaInfracciones.administrador_id,
        administrador_placa: usuarios.placa_empleado,
        cambios_json: auditoriaInfracciones.cambios_json,
        created_at: auditoriaInfracciones.created_at,
      })
      .from(auditoriaInfracciones)
      .innerJoin(
        usuarios,
        eq(usuarios.id, auditoriaInfracciones.administrador_id),
      )
      .where(eq(auditoriaInfracciones.infraccion_id, infraccionId))
      .orderBy(desc(auditoriaInfracciones.created_at));

    return {
      infraccion_id: infraccionId,
      items: filas.map((fila) => ({
        id: fila.id,
        infraccion_id: fila.infraccion_id,
        administrador_id: fila.administrador_id,
        administrador_placa: fila.administrador_placa,
        cambios_json: fila.cambios_json as
          | CambiosAuditoriaJson
          | Record<string, unknown>,
        created_at: fila.created_at,
      })),
    };
  }

  /**
   * HU010 — Estadísticas agregadas de infracciones para el panel administrativo.
   * Todos los KPIs respetan el rango de fechas cuando se proporciona.
   */
  public async obtenerEstadisticas(
    query: unknown,
  ): Promise<EstadisticasResult> {
    const parsed = estadisticasQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'Parámetros de estadísticas inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const { fecha_inicio: fechaInicioRaw, fecha_fin: fechaFinRaw } = parsed.data;

    const fechaInicio = fechaInicioRaw
      ? this.parseFechaParam(fechaInicioRaw, 'inicio')
      : undefined;
    const fechaFin = fechaFinRaw
      ? this.parseFechaParam(fechaFinRaw, 'fin')
      : undefined;

    if (fechaInicio && fechaFin && fechaInicio.getTime() > fechaFin.getTime()) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'La fecha de inicio no puede ser posterior a la fecha fin.',
        { fecha_inicio: fechaInicioRaw, fecha_fin: fechaFinRaw },
      );
    }

    const whereClause = this.construirWhereBusqueda({
      fechaInicio,
      fechaFin,
    });

    const filas = await this.db
      .select({
        estatus: infracciones.estatus,
        motivo: infracciones.motivo,
        direccion_formateada: infracciones.direccion_formateada,
        edad_conductor: infracciones.edad_conductor,
        created_at: infracciones.created_at,
      })
      .from(infracciones)
      .where(whereClause);

    const filters: EstadisticasFiltrosAplicados = {};
    if (fechaInicioRaw) {
      filters.fecha_inicio = fechaInicioRaw;
    }
    if (fechaFinRaw) {
      filters.fecha_fin = fechaFinRaw;
    }

    return calcularEstadisticasInfracciones(filas, filters);
  }

  private normalizarDatosModificacion(
    datos: ModificarInfraccionInput,
  ): ModificarInfraccionInput {
    if (datos.placa_vehiculo === undefined) {
      return datos;
    }

    const placaNormalizada = this.normalizarPlacaVehiculo(datos.placa_vehiculo);
    if (!PLACA_VEHICULO_REGEX.test(placaNormalizada)) {
      throw new AdminError(
        'VALIDATION_ERROR',
        'El formato de la placa vehicular no es válido.',
        { placa_vehiculo: datos.placa_vehiculo },
      );
    }

    return {
      ...datos,
      placa_vehiculo: placaNormalizada,
    };
  }

  private normalizarPlacaVehiculo(placa: string): string {
    return placa.replace(/[\s-]/g, '').toUpperCase();
  }

  private validarCorreccionPlaca(
    placaActual: string,
    placaNueva?: string,
  ): void {
    if (placaNueva === undefined || placaNueva === placaActual) {
      return;
    }

    const diferencia = distanciaLevenshtein(placaActual, placaNueva);
    if (diferencia > MAX_CORRECCION_PLACA) {
      throw new AdminError(
        'PLACA_CORRECCION_EXCESIVA',
        `Solo se permiten correcciones menores de placa (máximo ${MAX_CORRECCION_PLACA} caracteres). Diferencia detectada: ${diferencia}.`,
        {
          placa_actual: placaActual,
          placa_propuesta: placaNueva,
          diferencia,
        },
      );
    }
  }

  private validarAnulacion(
    actual: Infraccion,
    datos: ModificarInfraccionInput,
  ): void {
    if (datos.estatus !== 'anulada' || actual.estatus === 'anulada') {
      return;
    }

    if (datos.autorizacion_anulacion !== true) {
      throw new AdminError(
        'ANULACION_REQUIERE_AUTORIZACION',
        'La anulación requiere autorización explícita del administrador.',
      );
    }

    if (!datos.motivo_anulacion || datos.motivo_anulacion.trim().length < 10) {
      throw new AdminError(
        'ANULACION_REQUIERE_AUTORIZACION',
        'La anulación requiere un motivo de al menos 10 caracteres.',
      );
    }
  }

  private construirCambiosAuditoria(
    actual: Infraccion,
    datos: ModificarInfraccionInput,
  ): CambiosAuditoriaJson {
    const antes: Partial<Record<CampoAuditable, ValorAuditable>> = {};
    const despues: Partial<Record<CampoAuditable, ValorAuditable>> = {};
    const camposModificados: CampoAuditable[] = [];

    for (const campo of CAMPOS_AUDITABLES) {
      const valorNuevo =
        campo === 'edad_conductor'
          ? datos.edad_conductor
          : datos[campo as 'placa_vehiculo' | 'motivo' | 'estatus'];

      if (valorNuevo === undefined) {
        continue;
      }

      const valorActual = actual[campo];
      if (valorActual !== valorNuevo) {
        antes[campo] = valorActual;
        despues[campo] = valorNuevo;
        camposModificados.push(campo);
      }
    }

    const cambios: CambiosAuditoriaJson = {
      antes,
      despues,
      campos_modificados: camposModificados,
    };

    if (datos.estatus === 'anulada' && actual.estatus !== 'anulada') {
      cambios.motivo_anulacion = datos.motivo_anulacion;
      cambios.autorizacion_anulacion = datos.autorizacion_anulacion;
    }

    return cambios;
  }
}

export const adminService = new AdminService();
