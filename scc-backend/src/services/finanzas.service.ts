import {
  and,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  lte,
  type SQL,
} from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infracciones,
  lineaCapturaStatusEnum,
  lineasCaptura,
  type InfraccionStatus,
  type LineaCaptura,
  type LineaCapturaStatus,
  type Role,
} from '../db/schema.js';
import { construirFolioCorto } from '../utils/evidencias-zip-reports.js';
import { normalizarPlacaVehiculo } from '../utils/semovi-infraccion.js';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const DEFAULT_DIAS_VIGENCIA = 10;

const generarLineaCapturaSchema = z.object({
  infraccion_id: z.uuid(),
  monto: z.coerce.number().int().min(1).max(999_999),
  dias_vigencia: z.coerce
    .number()
    .int()
    .min(1)
    .max(60)
    .default(DEFAULT_DIAS_VIGENCIA),
});

const listarPagosQuerySchema = z.object({
  estatus: z.enum(lineaCapturaStatusEnum.enumValues).optional(),
  placa_vehiculo: z.string().trim().min(1).max(20).optional(),
  fecha_inicio: z.coerce.date().optional(),
  fecha_fin: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

const listarHistorialQuerySchema = z.object({
  placa_vehiculo: z.string().trim().min(1).max(20).optional(),
  infraccion_id: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

const simularPagoSchema = z.object({
  referencia_pago: z.string().trim().min(1).max(100).optional(),
});

export type FinanzasErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'LINEA_NOT_FOUND'
  | 'INVALID_STATUS'
  | 'FORBIDDEN'
  | 'INTERNAL_ERROR';

export type FinanzasErrorDetails = Record<string, unknown>;

export class FinanzasError extends Error {
  public readonly code: FinanzasErrorCode;
  public readonly details?: FinanzasErrorDetails;

  constructor(
    code: FinanzasErrorCode,
    message: string,
    details?: FinanzasErrorDetails,
  ) {
    super(message);
    this.name = 'FinanzasError';
    this.code = code;
    this.details = details;
  }
}

export interface AuthActor {
  id: string;
  rol: Role;
}

export interface LineaCapturaDetalle {
  id: string;
  infraccion_id: string;
  folio_infraccion: string;
  placa_vehiculo: string;
  linea_captura: string;
  monto: number;
  estatus: LineaCapturaStatus;
  fecha_vencimiento: Date;
  pagada_at: Date | null;
  referencia_pago: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface InfraccionResumenPublica {
  id: string;
  folio_infraccion: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: InfraccionStatus;
}

export interface GenerarLineaCapturaResult {
  linea: LineaCapturaDetalle;
  idempotente: boolean;
}

export interface ConsultarLineaCapturaResult {
  linea: LineaCapturaDetalle;
  infraccion: InfraccionResumenPublica;
}

export interface SimularPagoResult {
  linea: LineaCapturaDetalle;
  idempotente: boolean;
}

export interface ListadoLineasResult {
  items: LineaCapturaDetalle[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface FinanzasServiceOptions {
  db?: DB;
}

interface InfraccionBasica {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: InfraccionStatus;
}

interface LineaConInfraccion {
  linea: LineaCaptura;
  infraccion: InfraccionBasica;
}

export function generarCodigoLineaCaptura(fecha = new Date()): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  const sufijo = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  return `SCC-${anio}${mes}${dia}-${sufijo}`;
}

export function generarReferenciaPagoDemo(): string {
  const sufijo = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  return `DEMO-PAGO-${sufijo}`;
}

export function generarReferenciaPagoPortalDemo(): string {
  const sufijo = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  return `PORTAL-DEMO-${sufijo}`;
}

export interface RegistrarPagoLineaCapturaOptions {
  referencia_pago?: string;
  generarReferenciaPorDefecto?: () => string;
}

export class FinanzasService {
  private readonly db: DB;

  constructor(options: FinanzasServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  public async generarLineaCaptura(
    actor: AuthActor,
    body: unknown,
  ): Promise<GenerarLineaCapturaResult> {
    this.exigirAdmin(actor);

    const parsed = generarLineaCapturaSchema.safeParse(body);
    if (!parsed.success) {
      throw new FinanzasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    return this.generarLineaCapturaPorInfraccion(parsed.data.infraccion_id, {
      monto: parsed.data.monto,
      dias_vigencia: parsed.data.dias_vigencia,
    });
  }

  public async generarLineaCapturaPorInfraccion(
    infraccionId: string,
    params: { monto: number; dias_vigencia: number },
  ): Promise<GenerarLineaCapturaResult> {
    const [infraccion] = await this.db
      .select({
        id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
        motivo: infracciones.motivo,
        estatus: infracciones.estatus,
      })
      .from(infracciones)
      .where(eq(infracciones.id, infraccionId))
      .limit(1);

    if (!infraccion) {
      throw new FinanzasError(
        'INFRACCION_NOT_FOUND',
        'La infracción indicada no existe.',
      );
    }

    if (infraccion.estatus === 'anulada') {
      throw new FinanzasError(
        'INVALID_STATUS',
        'No se puede generar línea de captura para una infracción anulada.',
        { estatus_infraccion: infraccion.estatus },
      );
    }

    const lineaVigente = await this.buscarLineaPendienteVigente(infraccionId);

    if (lineaVigente) {
      const lineaActualizada = await this.aplicarVencimientoSiCorresponde(
        lineaVigente.linea,
      );

      if (
        lineaActualizada.estatus === 'pendiente' &&
        lineaActualizada.fecha_vencimiento > new Date()
      ) {
        return {
          linea: this.mapearLineaDetalle(lineaActualizada, infraccion),
          idempotente: true,
        };
      }
    }

    const ahora = new Date();
    const fechaVencimiento = new Date(ahora);
    fechaVencimiento.setUTCDate(
      fechaVencimiento.getUTCDate() + params.dias_vigencia,
    );

    const [insertada] = await this.db
      .insert(lineasCaptura)
      .values({
        infraccion_id: infraccionId,
        linea_captura: generarCodigoLineaCaptura(ahora),
        monto: params.monto,
        estatus: 'pendiente',
        fecha_vencimiento: fechaVencimiento,
      })
      .returning();

    if (!insertada) {
      throw new FinanzasError(
        'INTERNAL_ERROR',
        'No se pudo generar la línea de captura.',
      );
    }

    return {
      linea: this.mapearLineaDetalle(insertada, infraccion),
      idempotente: false,
    };
  }

  public async consultarLineaCaptura(
    codigoLinea: string,
  ): Promise<ConsultarLineaCapturaResult> {
    const fila = await this.cargarLineaPorCodigo(codigoLinea);
    if (!fila) {
      throw new FinanzasError(
        'LINEA_NOT_FOUND',
        'La línea de captura no existe.',
      );
    }

    const lineaActualizada = await this.aplicarVencimientoSiCorresponde(
      fila.linea,
    );

    return {
      linea: this.mapearLineaDetalle(lineaActualizada, fila.infraccion),
      infraccion: this.mapearInfraccionPublica(fila.infraccion),
    };
  }

  public async listarPagos(
    actor: AuthActor,
    query: unknown,
  ): Promise<ListadoLineasResult> {
    this.exigirAdmin(actor);

    const parsed = listarPagosQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new FinanzasError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    return this.listarLineas(parsed.data, {
      estatus: parsed.data.estatus,
      placaVehiculo: parsed.data.placa_vehiculo,
      fechaInicio: parsed.data.fecha_inicio,
      fechaFin: parsed.data.fecha_fin,
      infraccionId: undefined,
    });
  }

  public async simularPago(
    actor: AuthActor,
    codigoLinea: string,
    body: unknown,
  ): Promise<SimularPagoResult> {
    this.exigirAdmin(actor);

    const parsed = simularPagoSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new FinanzasError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    return this.registrarPagoLineaCaptura(codigoLinea, {
      referencia_pago: parsed.data.referencia_pago,
    });
  }

  public async registrarPagoLineaCaptura(
    codigoLinea: string,
    options: RegistrarPagoLineaCapturaOptions = {},
  ): Promise<SimularPagoResult> {
    const generarReferencia =
      options.generarReferenciaPorDefecto ?? generarReferenciaPagoDemo;

    return this.db.transaction(async (tx) => {
      const [fila] = await tx
        .select({
          linea: lineasCaptura,
          infraccion: {
            id: infracciones.id,
            placa_vehiculo: infracciones.placa_vehiculo,
            motivo: infracciones.motivo,
            estatus: infracciones.estatus,
          },
        })
        .from(lineasCaptura)
        .innerJoin(
          infracciones,
          eq(lineasCaptura.infraccion_id, infracciones.id),
        )
        .where(eq(lineasCaptura.linea_captura, codigoLinea.trim()))
        .limit(1);

      if (!fila) {
        throw new FinanzasError(
          'LINEA_NOT_FOUND',
          'La línea de captura no existe.',
        );
      }

      let lineaActual = fila.linea;

      if (
        lineaActual.estatus === 'pendiente' &&
        lineaActual.fecha_vencimiento <= new Date()
      ) {
        const [vencida] = await tx
          .update(lineasCaptura)
          .set({ estatus: 'vencida', updated_at: new Date() })
          .where(eq(lineasCaptura.id, lineaActual.id))
          .returning();

        if (vencida) {
          lineaActual = vencida;
        }
      }

      if (lineaActual.estatus === 'pagada') {
        return {
          linea: this.mapearLineaDetalle(lineaActual, fila.infraccion),
          idempotente: true,
        };
      }

      if (
        lineaActual.estatus === 'vencida' ||
        lineaActual.estatus === 'cancelada'
      ) {
        throw new FinanzasError(
          'INVALID_STATUS',
          `No se puede registrar el pago de una línea con estatus '${lineaActual.estatus}'.`,
          { estatus: lineaActual.estatus },
        );
      }

      const ahora = new Date();
      const referenciaPago =
        options.referencia_pago ?? generarReferencia();

      const [lineaPagada] = await tx
        .update(lineasCaptura)
        .set({
          estatus: 'pagada',
          pagada_at: ahora,
          referencia_pago: referenciaPago,
          updated_at: ahora,
        })
        .where(eq(lineasCaptura.id, lineaActual.id))
        .returning();

      if (!lineaPagada) {
        throw new FinanzasError(
          'INTERNAL_ERROR',
          'No se pudo registrar el pago.',
        );
      }

      await tx
        .update(infracciones)
        .set({ estatus: 'pagada', updated_at: ahora })
        .where(eq(infracciones.id, fila.infraccion.id));

      return {
        linea: this.mapearLineaDetalle(lineaPagada, fila.infraccion),
        idempotente: false,
      };
    });
  }

  public async listarHistorial(
    actor: AuthActor,
    query: unknown,
  ): Promise<ListadoLineasResult> {
    this.exigirAdmin(actor);

    const parsed = listarHistorialQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new FinanzasError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    return this.listarLineas(parsed.data, {
      placaVehiculo: parsed.data.placa_vehiculo,
      infraccionId: parsed.data.infraccion_id,
    });
  }

  private async listarLineas(
    paginacion: { page: number; limit: number },
    filtros: {
      estatus?: LineaCapturaStatus;
      placaVehiculo?: string;
      fechaInicio?: Date;
      fechaFin?: Date;
      infraccionId?: string;
    },
  ): Promise<ListadoLineasResult> {
    const { page, limit } = paginacion;
    const offset = (page - 1) * limit;
    const condiciones: SQL[] = [];

    if (filtros.estatus) {
      condiciones.push(eq(lineasCaptura.estatus, filtros.estatus));
    }
    if (filtros.infraccionId) {
      condiciones.push(eq(lineasCaptura.infraccion_id, filtros.infraccionId));
    }
    if (filtros.placaVehiculo) {
      const placaNormalizada = normalizarPlacaVehiculo(filtros.placaVehiculo);
      condiciones.push(
        ilike(infracciones.placa_vehiculo, `%${placaNormalizada}%`),
      );
    }
    if (filtros.fechaInicio) {
      condiciones.push(gte(lineasCaptura.created_at, filtros.fechaInicio));
    }
    if (filtros.fechaFin) {
      condiciones.push(lte(lineasCaptura.created_at, filtros.fechaFin));
    }

    const whereClause =
      condiciones.length > 0 ? and(...condiciones) : undefined;

    const [filas, totalRows] = await Promise.all([
      this.db
        .select({
          linea: lineasCaptura,
          infraccion: {
            id: infracciones.id,
            placa_vehiculo: infracciones.placa_vehiculo,
            motivo: infracciones.motivo,
            estatus: infracciones.estatus,
          },
        })
        .from(lineasCaptura)
        .innerJoin(
          infracciones,
          eq(lineasCaptura.infraccion_id, infracciones.id),
        )
        .where(whereClause)
        .orderBy(desc(lineasCaptura.created_at))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(lineasCaptura)
        .innerJoin(
          infracciones,
          eq(lineasCaptura.infraccion_id, infracciones.id),
        )
        .where(whereClause),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      items: filas.map((fila) =>
        this.mapearLineaDetalle(fila.linea, fila.infraccion),
      ),
      pagination: {
        page,
        limit,
        total,
        total_pages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  private async buscarLineaPendienteVigente(
    infraccionId: string,
  ): Promise<LineaConInfraccion | undefined> {
    const [fila] = await this.db
      .select({
        linea: lineasCaptura,
        infraccion: {
          id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
          motivo: infracciones.motivo,
          estatus: infracciones.estatus,
        },
      })
      .from(lineasCaptura)
      .innerJoin(
        infracciones,
        eq(lineasCaptura.infraccion_id, infracciones.id),
      )
      .where(
        and(
          eq(lineasCaptura.infraccion_id, infraccionId),
          eq(lineasCaptura.estatus, 'pendiente'),
          gt(lineasCaptura.fecha_vencimiento, new Date()),
        ),
      )
      .orderBy(desc(lineasCaptura.created_at))
      .limit(1);

    return fila;
  }

  private async cargarLineaPorCodigo(
    codigoLinea: string,
  ): Promise<LineaConInfraccion | undefined> {
    const [fila] = await this.db
      .select({
        linea: lineasCaptura,
        infraccion: {
          id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
          motivo: infracciones.motivo,
          estatus: infracciones.estatus,
        },
      })
      .from(lineasCaptura)
      .innerJoin(
        infracciones,
        eq(lineasCaptura.infraccion_id, infracciones.id),
      )
      .where(eq(lineasCaptura.linea_captura, codigoLinea.trim()))
      .limit(1);

    return fila;
  }

  private async aplicarVencimientoSiCorresponde(
    linea: LineaCaptura,
  ): Promise<LineaCaptura> {
    if (
      linea.estatus !== 'pendiente' ||
      linea.fecha_vencimiento > new Date()
    ) {
      return linea;
    }

    const [actualizada] = await this.db
      .update(lineasCaptura)
      .set({ estatus: 'vencida', updated_at: new Date() })
      .where(eq(lineasCaptura.id, linea.id))
      .returning();

    return actualizada ?? linea;
  }

  private exigirAdmin(actor: AuthActor): void {
    if (actor.rol !== 'admin_scc') {
      throw new FinanzasError(
        'FORBIDDEN',
        'Solo administradores pueden realizar esta operación.',
      );
    }
  }

  private mapearInfraccionPublica(
    infraccion: InfraccionBasica,
  ): InfraccionResumenPublica {
    return {
      id: infraccion.id,
      folio_infraccion: construirFolioCorto(infraccion.id),
      placa_vehiculo: infraccion.placa_vehiculo,
      motivo: infraccion.motivo,
      estatus: infraccion.estatus,
    };
  }

  private mapearLineaDetalle(
    linea: LineaCaptura,
    infraccion: InfraccionBasica,
  ): LineaCapturaDetalle {
    return {
      id: linea.id,
      infraccion_id: linea.infraccion_id,
      folio_infraccion: construirFolioCorto(infraccion.id),
      placa_vehiculo: infraccion.placa_vehiculo,
      linea_captura: linea.linea_captura,
      monto: linea.monto,
      estatus: linea.estatus,
      fecha_vencimiento: linea.fecha_vencimiento,
      pagada_at: linea.pagada_at,
      referencia_pago: linea.referencia_pago,
      created_at: linea.created_at,
      updated_at: linea.updated_at,
    };
  }
}

export const finanzasService = new FinanzasService();
