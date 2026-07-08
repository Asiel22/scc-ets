import { and, count, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infraccionStatusEnum,
  infracciones,
  lineasCaptura,
  type InfraccionStatus,
  type LineaCaptura,
  type LineaCapturaStatus,
} from '../db/schema.js';
import {
  FinanzasError,
  FinanzasService,
  generarReferenciaPagoPortalDemo,
} from './finanzas.service.js';
import { QuejasError, QuejasService } from './quejas.service.js';
import {
  NotificacionesCiudadanasError,
  NotificacionesCiudadanasService,
  type ListarNotificacionesCiudadanoResult,
  type MarcarNotificacionesVistasResult,
} from './notificaciones-ciudadanas.service.js';
import {
  condicionPlacaNormalizada,
  construirFolioCiudadano,
  normalizarFolioCiudadano,
  resolverInfraccionPorPlacaYFolio,
} from '../utils/folio-ciudadano.js';
import { normalizarPlacaVehiculo } from '../utils/semovi-infraccion.js';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const MONTO_DEFAULT_LINEA = 1500;
const DIAS_VIGENCIA_DEFAULT = 10;

const listarInfraccionesQuerySchema = z.object({
  estatus: z.enum(infraccionStatusEnum.enumValues).optional(),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

const generarLineaCiudadanoSchema = z.object({
  folio_ciudadano: z
    .string()
    .trim()
    .min(1, 'El folio ciudadano es requerido.'),
  monto: z.coerce
    .number()
    .int()
    .min(1)
    .max(999_999)
    .optional()
    .default(MONTO_DEFAULT_LINEA),
  dias_vigencia: z.coerce
    .number()
    .int()
    .min(1)
    .max(60)
    .optional()
    .default(DIAS_VIGENCIA_DEFAULT),
});

const motivoQuejaSchema = z
  .string()
  .trim()
  .min(20, 'El motivo de la queja debe tener al menos 20 caracteres.')
  .max(2000, 'El motivo de la queja excede la longitud máxima (2000).');

const crearQuejaCiudadanoGeneralSchema = z.object({
  tipo: z.literal('general'),
  motivo_queja: motivoQuejaSchema,
});

const crearQuejaCiudadanoInfraccionSchema = z.object({
  tipo: z.literal('infraccion'),
  folio_ciudadano: z
    .string()
    .trim()
    .min(1, 'El folio ciudadano es requerido para quejas vinculadas.'),
  motivo_queja: motivoQuejaSchema,
});

const crearQuejaCiudadanoSchema = z.discriminatedUnion('tipo', [
  crearQuejaCiudadanoGeneralSchema,
  crearQuejaCiudadanoInfraccionSchema,
]);

const pagoDemoCiudadanoSchema = z.object({
  referencia_pago: z.string().trim().min(1).max(100).optional(),
});

export type CiudadanoErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'LINEA_NOT_FOUND'
  | 'INVALID_STATUS'
  | 'PLACA_NO_COINCIDE'
  | 'INTERNAL_ERROR';

export type CiudadanoErrorDetails = Record<string, unknown>;

export class CiudadanoError extends Error {
  public readonly code: CiudadanoErrorCode;
  public readonly details?: CiudadanoErrorDetails;

  constructor(
    code: CiudadanoErrorCode,
    message: string,
    details?: CiudadanoErrorDetails,
  ) {
    super(message);
    this.name = 'CiudadanoError';
    this.code = code;
    this.details = details;
  }
}

export interface PagoCiudadanoResumen {
  linea_captura: string;
  monto: number;
  estatus: LineaCapturaStatus;
  fecha_vencimiento: Date;
}

export interface InfraccionCiudadanoItem {
  folio_ciudadano: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  estatus: InfraccionStatus;
  direccion_formateada: string | null;
  created_at: Date;
  pago: PagoCiudadanoResumen | null;
  nueva?: boolean;
}

export interface ListarInfraccionesCiudadanoResult {
  placa_vehiculo: string;
  notificaciones: {
    total_no_vistas: number;
  };
  items: InfraccionCiudadanoItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface LineaCapturaCiudadanoResumen {
  folio_ciudadano: string;
  placa_vehiculo: string;
  linea_captura: string;
  monto: number;
  estatus: LineaCapturaStatus;
  fecha_vencimiento: Date;
}

export interface GenerarLineaCiudadanoResult {
  linea: LineaCapturaCiudadanoResumen;
  idempotente: boolean;
}

export interface QuejaCiudadanoResumen {
  id: string;
  tipo: 'general' | 'infraccion';
  folio_infraccion: string | null;
  placa_vehiculo: string;
  estatus: string;
  created_at: Date;
}

export interface LineaPagoDemoCiudadanoResumen {
  linea_captura: string;
  estatus: LineaCapturaStatus;
  pagada_at: Date | null;
  referencia_pago: string | null;
  monto: number;
}

export interface PagoDemoCiudadanoResult {
  linea: LineaPagoDemoCiudadanoResumen;
  idempotente: boolean;
}

export interface CiudadanoServiceOptions {
  db?: DB;
  finanzasService?: FinanzasService;
  quejasService?: QuejasService;
  notificacionesService?: NotificacionesCiudadanasService;
}

export class CiudadanoService {
  private readonly db: DB;
  private readonly finanzas: FinanzasService;
  private readonly quejas: QuejasService;
  private readonly notificaciones: NotificacionesCiudadanasService;

  constructor(options: CiudadanoServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
    this.finanzas =
      options.finanzasService ?? new FinanzasService({ db: this.db });
    this.quejas = options.quejasService ?? new QuejasService({ db: this.db });
    this.notificaciones =
      options.notificacionesService ??
      new NotificacionesCiudadanasService({ db: this.db });
  }

  public async listarInfraccionesPorPlaca(
    placa: string,
    query: unknown,
  ): Promise<ListarInfraccionesCiudadanoResult> {
    const placaNormalizada = this.normalizarPlacaPath(placa);
    const parsed = listarInfraccionesQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new CiudadanoError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const { estatus, page, limit } = parsed.data;
    const offset = (page - 1) * limit;
    const condiciones: SQL[] = [condicionPlacaNormalizada(placaNormalizada)];

    if (estatus) {
      condiciones.push(eq(infracciones.estatus, estatus));
    }

    const whereClause = and(...condiciones);

    const [filas, totalRows] = await Promise.all([
      this.db
        .select({
          id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
          motivo: infracciones.motivo,
          edad_conductor: infracciones.edad_conductor,
          estatus: infracciones.estatus,
          direccion_formateada: infracciones.direccion_formateada,
          created_at: infracciones.created_at,
        })
        .from(infracciones)
        .where(whereClause)
        .orderBy(desc(infracciones.created_at))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ total: count() })
        .from(infracciones)
        .where(whereClause),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);
    const infraccionIds = filas.map((fila) => fila.id);
    const [lineasPorInfraccion, totalNoVistas, infraccionesConNotificacionNueva] =
      await Promise.all([
        this.cargarLineasPorInfracciones(infraccionIds),
        this.notificaciones.contarNoVistasPorPlaca(placaNormalizada),
        this.notificaciones.obtenerInfraccionIdsConNotificacionNoVista(
          placaNormalizada,
          infraccionIds,
        ),
      ]);

    return {
      placa_vehiculo: placaNormalizada,
      notificaciones: {
        total_no_vistas: totalNoVistas,
      },
      items: filas.map((fila) =>
        this.mapearInfraccionCiudadano(
          fila,
          lineasPorInfraccion.get(fila.id) ?? [],
          infraccionesConNotificacionNueva.has(fila.id),
        ),
      ),
      pagination: {
        page,
        limit,
        total,
        total_pages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  public async listarNotificacionesPorPlaca(
    placa: string,
    query: unknown,
  ): Promise<ListarNotificacionesCiudadanoResult> {
    try {
      return await this.notificaciones.listarNotificacionesPorPlaca(
        placa,
        query,
      );
    } catch (error) {
      throw this.mapearErrorNotificaciones(error);
    }
  }

  public async marcarNotificacionesVistas(
    placa: string,
    body: unknown,
  ): Promise<MarcarNotificacionesVistasResult> {
    try {
      return await this.notificaciones.marcarNotificacionesVistas(placa, body);
    } catch (error) {
      throw this.mapearErrorNotificaciones(error);
    }
  }

  public async generarLineaCapturaPorPlaca(
    placa: string,
    body: unknown,
  ): Promise<GenerarLineaCiudadanoResult> {
    const placaNormalizada = this.normalizarPlacaPath(placa);
    const parsed = generarLineaCiudadanoSchema.safeParse(body);
    if (!parsed.success) {
      throw new CiudadanoError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const infraccion = await resolverInfraccionPorPlacaYFolio(
      this.db,
      placaNormalizada,
      parsed.data.folio_ciudadano,
    );

    if (!infraccion) {
      throw new CiudadanoError(
        'INFRACCION_NOT_FOUND',
        'No se encontró una infracción con esa placa y folio.',
      );
    }

    if (
      normalizarPlacaVehiculo(infraccion.placa_vehiculo) !== placaNormalizada
    ) {
      throw new CiudadanoError(
        'PLACA_NO_COINCIDE',
        'La placa no coincide con la infracción indicada.',
      );
    }

    try {
      const resultado = await this.finanzas.generarLineaCapturaPorInfraccion(
        infraccion.id,
        {
          monto: parsed.data.monto,
          dias_vigencia: parsed.data.dias_vigencia,
        },
      );

      return {
        linea: this.mapearLineaCiudadano(resultado.linea),
        idempotente: resultado.idempotente,
      };
    } catch (error) {
      throw this.mapearErrorExterno(error);
    }
  }

  public async crearQuejaPorPlaca(
    placa: string,
    body: unknown,
  ): Promise<QuejaCiudadanoResumen> {
    const placaNormalizada = this.normalizarPlacaPath(placa);
    const parsed = crearQuejaCiudadanoSchema.safeParse(body);
    if (!parsed.success) {
      throw new CiudadanoError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    try {
      if (parsed.data.tipo === 'general') {
        const queja = await this.quejas.crearQueja({
          tipo: 'general',
          placa_vehiculo: placaNormalizada,
          motivo_queja: parsed.data.motivo_queja,
        });

        return this.mapearQuejaCiudadano(queja, placaNormalizada);
      }

      const infraccion = await resolverInfraccionPorPlacaYFolio(
        this.db,
        placaNormalizada,
        parsed.data.folio_ciudadano,
      );

      if (!infraccion) {
        throw new CiudadanoError(
          'INFRACCION_NOT_FOUND',
          'No se encontró una infracción con esa placa y folio.',
        );
      }

      const queja = await this.quejas.crearQueja({
        tipo: 'infraccion',
        referencia_infraccion: normalizarFolioCiudadano(
          parsed.data.folio_ciudadano,
        ),
        placa_vehiculo: placaNormalizada,
        motivo_queja: parsed.data.motivo_queja,
      });

      return this.mapearQuejaCiudadano(queja, placaNormalizada);
    } catch (error) {
      throw this.mapearErrorExterno(error);
    }
  }

  public async registrarPagoDemo(
    codigoLinea: string,
    body: unknown,
  ): Promise<PagoDemoCiudadanoResult> {
    const parsed = pagoDemoCiudadanoSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new CiudadanoError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    try {
      const resultado = await this.finanzas.registrarPagoLineaCaptura(
        codigoLinea,
        {
          referencia_pago: parsed.data.referencia_pago,
          generarReferenciaPorDefecto: generarReferenciaPagoPortalDemo,
        },
      );

      return {
        linea: {
          linea_captura: resultado.linea.linea_captura,
          estatus: resultado.linea.estatus,
          pagada_at: resultado.linea.pagada_at,
          referencia_pago: resultado.linea.referencia_pago,
          monto: resultado.linea.monto,
        },
        idempotente: resultado.idempotente,
      };
    } catch (error) {
      throw this.mapearErrorExterno(error);
    }
  }

  private normalizarPlacaPath(placa: string): string {
    const normalizada = normalizarPlacaVehiculo(placa);
    if (normalizada.length === 0) {
      throw new CiudadanoError(
        'VALIDATION_ERROR',
        'La placa del vehículo es inválida.',
      );
    }
    return normalizada;
  }

  private async cargarLineasPorInfracciones(
    infraccionIds: string[],
  ): Promise<Map<string, LineaCaptura[]>> {
    if (infraccionIds.length === 0) {
      return new Map();
    }

    const lineas = await this.db
      .select()
      .from(lineasCaptura)
      .where(inArray(lineasCaptura.infraccion_id, infraccionIds))
      .orderBy(desc(lineasCaptura.created_at));

    const mapa = new Map<string, LineaCaptura[]>();
    for (const linea of lineas) {
      const actuales = mapa.get(linea.infraccion_id) ?? [];
      actuales.push(linea);
      mapa.set(linea.infraccion_id, actuales);
    }

    return mapa;
  }

  private seleccionarLineaPublica(
    lineas: LineaCaptura[],
  ): LineaCaptura | null {
    const ahora = new Date();

    const pendienteVigente = lineas.find(
      (linea) =>
        linea.estatus === 'pendiente' && linea.fecha_vencimiento > ahora,
    );
    if (pendienteVigente) {
      return pendienteVigente;
    }

    const pagada = lineas.find((linea) => linea.estatus === 'pagada');
    return pagada ?? null;
  }

  private mapearPagoCiudadano(
    linea: LineaCaptura | null,
  ): PagoCiudadanoResumen | null {
    if (!linea) {
      return null;
    }

    return {
      linea_captura: linea.linea_captura,
      monto: linea.monto,
      estatus: linea.estatus,
      fecha_vencimiento: linea.fecha_vencimiento,
    };
  }

  private mapearInfraccionCiudadano(
    infraccion: {
      id: string;
      placa_vehiculo: string;
      motivo: string;
      edad_conductor: number | null;
      estatus: InfraccionStatus;
      direccion_formateada: string | null;
      created_at: Date;
    },
    lineas: LineaCaptura[],
    esNueva = false,
  ): InfraccionCiudadanoItem {
    const lineaPublica = this.seleccionarLineaPublica(lineas);

    const item: InfraccionCiudadanoItem = {
      folio_ciudadano: construirFolioCiudadano(infraccion.id),
      placa_vehiculo: normalizarPlacaVehiculo(infraccion.placa_vehiculo),
      motivo: infraccion.motivo,
      edad_conductor: infraccion.edad_conductor,
      estatus: infraccion.estatus,
      direccion_formateada: infraccion.direccion_formateada,
      created_at: infraccion.created_at,
      pago: this.mapearPagoCiudadano(lineaPublica),
    };

    if (esNueva) {
      item.nueva = true;
    }

    return item;
  }

  private mapearLineaCiudadano(linea: {
    folio_infraccion: string;
    placa_vehiculo: string;
    linea_captura: string;
    monto: number;
    estatus: LineaCapturaStatus;
    fecha_vencimiento: Date;
  }): LineaCapturaCiudadanoResumen {
    return {
      folio_ciudadano: linea.folio_infraccion,
      placa_vehiculo: normalizarPlacaVehiculo(linea.placa_vehiculo),
      linea_captura: linea.linea_captura,
      monto: linea.monto,
      estatus: linea.estatus,
      fecha_vencimiento: linea.fecha_vencimiento,
    };
  }

  private mapearQuejaCiudadano(
    queja: {
      id: string;
      tipo: 'general' | 'infraccion';
      folio_infraccion: string | null;
      placa_vehiculo: string | null;
      estatus: string;
      created_at: Date;
    },
    placaNormalizada: string,
  ): QuejaCiudadanoResumen {
    return {
      id: queja.id,
      tipo: queja.tipo,
      folio_infraccion: queja.folio_infraccion,
      placa_vehiculo: queja.placa_vehiculo ?? placaNormalizada,
      estatus: queja.estatus,
      created_at: queja.created_at,
    };
  }

  private mapearErrorNotificaciones(error: unknown): CiudadanoError {
    if (error instanceof NotificacionesCiudadanasError) {
      return new CiudadanoError(error.code, error.message, error.details);
    }

    return new CiudadanoError(
      'INTERNAL_ERROR',
      'Error interno al procesar la solicitud.',
    );
  }

  private mapearErrorExterno(error: unknown): CiudadanoError {
    if (error instanceof CiudadanoError) {
      return error;
    }

    if (error instanceof FinanzasError) {
      const codigo = this.mapearCodigoFinanzas(error.code);
      return new CiudadanoError(codigo, error.message, error.details);
    }

    if (error instanceof QuejasError) {
      const codigo = this.mapearCodigoQuejas(error.code);
      return new CiudadanoError(codigo, error.message, error.details);
    }

    return new CiudadanoError(
      'INTERNAL_ERROR',
      'Error interno al procesar la solicitud.',
    );
  }

  private mapearCodigoFinanzas(
    code: FinanzasError['code'],
  ): CiudadanoErrorCode {
    switch (code) {
      case 'VALIDATION_ERROR':
      case 'INFRACCION_NOT_FOUND':
      case 'LINEA_NOT_FOUND':
      case 'INVALID_STATUS':
        return code;
      default:
        return 'INTERNAL_ERROR';
    }
  }

  private mapearCodigoQuejas(code: QuejasError['code']): CiudadanoErrorCode {
    switch (code) {
      case 'VALIDATION_ERROR':
      case 'INFRACCION_NOT_FOUND':
      case 'INVALID_STATUS':
      case 'PLACA_NO_COINCIDE':
        return code;
      case 'FOLIO_AMBIGUO':
        return 'INFRACCION_NOT_FOUND';
      default:
        return 'INTERNAL_ERROR';
    }
  }
}

export const ciudadanoService = new CiudadanoService();
