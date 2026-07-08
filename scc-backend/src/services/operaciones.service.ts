import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  notExists,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  auditoriaInfracciones,
  corralones,
  ingresosDeposito,
  infracciones,
  solicitudesGrua,
  usuarios,
  type Corralon,
  type GruaStatus,
  type Infraccion,
  type InfraccionStatus,
  type IngresoDeposito,
  type Role,
} from '../db/schema.js';
import {
  checklistVehiculoSchema,
  iniciarTrasladoBodySchema,
  listarIngresosQuerySchema,
  registrarEgresoDepositoBodySchema,
  registrarIngresoDepositoBodySchema,
  type ChecklistVehiculo,
} from '../utils/checklist-vehiculo.js';
import { construirFolioCorto } from '../utils/evidencias-zip-reports.js';
import { calcularDistanciaKm } from '../utils/distancia.js';
import { corralonTieneCoordenadasValidas } from '../utils/corralon-validation.js';
import {
  coordenadaLatitudSchema,
  coordenadaLongitudSchema,
} from '../utils/semovi-infraccion.js';

const idSchema = z.uuid();

const listarCorralonesQuerySchema = z
  .object({
    latitud: coordenadaLatitudSchema.optional(),
    longitud: coordenadaLongitudSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const tieneLat = data.latitud !== undefined;
    const tieneLng = data.longitud !== undefined;
    if (tieneLat !== tieneLng) {
      ctx.addIssue({
        code: 'custom',
        message: 'latitud y longitud deben enviarse juntas.',
        path: tieneLat ? ['longitud'] : ['latitud'],
      });
    }
  });

const ESTATUS_SOLICITUD_PENDIENTE = [
  'pendiente',
  'retrasada',
  'asignada',
  'en_camino',
] as const;

const ESTATUS_SOLICITUD_TRASLADO_ACTIVO: readonly GruaStatus[] = [
  'en_camino',
  'completada',
];

export interface AuthActor {
  id: string;
  rol: Role;
}

export type OperacionesErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'SOLICITUD_NOT_FOUND'
  | 'INVALID_STATUS'
  | 'OPERADOR_GRUA_OCUPADO'
  | 'CORRALON_NOT_FOUND'
  | 'CORRALON_SIN_CAPACIDAD'
  | 'INGRESO_DUPLICADO'
  | 'INGRESO_NOT_FOUND'
  | 'EGRESO_YA_REGISTRADO';

export type OperacionesErrorDetails = Record<string, unknown>;

export class OperacionesError extends Error {
  public readonly code: OperacionesErrorCode;
  public readonly details?: OperacionesErrorDetails;

  constructor(
    code: OperacionesErrorCode,
    message: string,
    details?: OperacionesErrorDetails,
  ) {
    super(message);
    this.name = 'OperacionesError';
    this.code = code;
    this.details = details;
  }
}

export interface CorralonRecomendado {
  id: string;
  nombre: string;
  capacidad_disponible: number;
  distancia_km: number;
}

export interface PendienteGruaItem {
  solicitud_id: string;
  infraccion_id: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  estatus_infraccion: InfraccionStatus;
  estatus_solicitud: (typeof ESTATUS_SOLICITUD_PENDIENTE)[number];
  prioridad: number;
  created_at: Date;
  corralon_recomendado: CorralonRecomendado | null;
}

export interface GruaActivaItem {
  solicitud_id: string;
  infraccion_id: string;
  folio_corto: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  estatus_infraccion: InfraccionStatus;
  estatus_solicitud: GruaStatus;
  prioridad: number;
  operador_placa: string | null;
  created_at: Date;
  updated_at: Date;
  corralon_recomendado: CorralonRecomendado | null;
}

export interface CorralonCapacidadItem {
  id: string;
  nombre: string;
  latitud: string | null;
  longitud: string | null;
  direccion: string | null;
  zona: string | null;
  activo: boolean;
  capacidad_maxima: number;
  ocupacion_actual: number;
  capacidad_disponible: number;
  porcentaje_ocupacion: number;
  distancia_km?: number;
  sugerido?: boolean;
}

export interface IngresoDepositoListItem {
  id: string;
  folio_ingreso: string;
  fecha_salida: Date | null;
  created_at: Date;
  deposito_estado: 'activo' | 'egresado';
  activo: boolean;
  infraccion: {
    id: string;
    placa_vehiculo: string;
    motivo: string;
    estatus: InfraccionStatus;
  };
  corralon: {
    id: string;
    nombre: string;
  };
}

export interface PendienteIngresoDepositoItem {
  infraccion_id: string;
  folio_corto: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  estatus: InfraccionStatus;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface IniciarTrasladoResult {
  infraccion: Infraccion;
  solicitud_id: string;
  checklist: ChecklistVehiculo;
}

export interface RegistrarIngresoResult {
  ingreso: IngresoDeposito;
  infraccion: Infraccion;
  corralon: Corralon;
}

export interface RegistrarEgresoResult {
  ingreso: IngresoDeposito;
  infraccion: Infraccion;
  corralon: Corralon;
  motivo_egreso?: string;
}

export interface OperacionesServiceOptions {
  db?: DB;
}

function redondearPorcentaje(valor: number): number {
  return Math.round(valor * 100) / 100;
}

export function generarFolioIngreso(fecha = new Date()): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  const sufijo = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  return `ING-${anio}${mes}${dia}-${sufijo}`;
}

export class OperacionesService {
  private readonly db: DB;

  constructor(options: OperacionesServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
  }

  /**
   * HU012 — Lista solicitudes de grúa listas para iniciar traslado.
   */
  public async listarPendientesGrua(): Promise<PendienteGruaItem[]> {
    const filas = await this.db
        .select({
          solicitud_id: solicitudesGrua.id,
          infraccion_id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
          motivo: infracciones.motivo,
          edad_conductor: infracciones.edad_conductor,
          latitud: infracciones.latitud,
          longitud: infracciones.longitud,
          direccion_formateada: infracciones.direccion_formateada,
          estatus_infraccion: infracciones.estatus,
          estatus_solicitud: solicitudesGrua.estatus,
          prioridad: solicitudesGrua.prioridad,
          created_at: solicitudesGrua.created_at,
        })
        .from(solicitudesGrua)
        .innerJoin(
          infracciones,
          eq(infracciones.id, solicitudesGrua.infraccion_id),
        )
        .where(
          and(
            eq(infracciones.estatus, 'esperando_grua'),
            inArray(solicitudesGrua.estatus, [...ESTATUS_SOLICITUD_PENDIENTE]),
          ),
        )
        .orderBy(
          desc(solicitudesGrua.prioridad),
          desc(solicitudesGrua.created_at),
        );

    const corralonesCapacidad = await this.obtenerCorralonesCapacidad();

    return filas.map((fila) => ({
      ...fila,
      estatus_solicitud:
        fila.estatus_solicitud as PendienteGruaItem['estatus_solicitud'],
      corralon_recomendado: this.recomendarCorralon(
        fila.latitud,
        fila.longitud,
        corralonesCapacidad,
      ),
    }));
  }

  /**
   * HU012 — Lista traslados activos (infracción en_traslado con solicitud en_camino).
   */
  public async listarGruaActivos(actor: AuthActor): Promise<GruaActivaItem[]> {
    if (actor.rol !== 'operador_grua' && actor.rol !== 'admin_scc') {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'No cuentas con permisos para consultar traslados activos.',
      );
    }

    const condiciones: SQL[] = [
      eq(infracciones.estatus, 'en_traslado'),
      inArray(solicitudesGrua.estatus, [...ESTATUS_SOLICITUD_TRASLADO_ACTIVO]),
    ];

    if (actor.rol === 'operador_grua') {
      condiciones.push(eq(solicitudesGrua.operador_id, actor.id));
    }

    const operador = alias(usuarios, 'operador');

    const [filas, corralonesCapacidad] = await (async () => {
      const filasActivas = await this.db
        .select({
          solicitud_id: solicitudesGrua.id,
          infraccion_id: infracciones.id,
          placa_vehiculo: infracciones.placa_vehiculo,
          motivo: infracciones.motivo,
          edad_conductor: infracciones.edad_conductor,
          latitud: infracciones.latitud,
          longitud: infracciones.longitud,
          direccion_formateada: infracciones.direccion_formateada,
          estatus_infraccion: infracciones.estatus,
          estatus_solicitud: solicitudesGrua.estatus,
          prioridad: solicitudesGrua.prioridad,
          operador_placa: operador.placa_empleado,
          created_at: solicitudesGrua.created_at,
          updated_at: solicitudesGrua.updated_at,
        })
        .from(solicitudesGrua)
        .innerJoin(
          infracciones,
          eq(infracciones.id, solicitudesGrua.infraccion_id),
        )
        .leftJoin(operador, eq(solicitudesGrua.operador_id, operador.id))
        .where(and(...condiciones))
        .orderBy(desc(solicitudesGrua.updated_at));

      const corralonesCap = await this.obtenerCorralonesCapacidad();

      return [filasActivas, corralonesCap] as const;
    })();

    return filas.map((fila) => ({
      solicitud_id: fila.solicitud_id,
      infraccion_id: fila.infraccion_id,
      folio_corto: construirFolioCorto(fila.infraccion_id),
      placa_vehiculo: fila.placa_vehiculo,
      motivo: fila.motivo,
      edad_conductor: fila.edad_conductor,
      latitud: fila.latitud,
      longitud: fila.longitud,
      direccion_formateada: fila.direccion_formateada,
      estatus_infraccion: fila.estatus_infraccion,
      estatus_solicitud: fila.estatus_solicitud,
      prioridad: fila.prioridad,
      operador_placa: fila.operador_placa,
      created_at: fila.created_at,
      updated_at: fila.updated_at,
      corralon_recomendado: this.recomendarCorralon(
        fila.latitud,
        fila.longitud,
        corralonesCapacidad,
      ),
    }));
  }

  /**
   * HU012 — Inicia traslado con checklist obligatorio, actualiza solicitud y
   * persiste el checklist en auditoría (sin nueva tabla; operador como autor).
   */
  public async iniciarTrasladoConChecklist(
    infraccionId: string,
    operadorId: string,
    body: unknown,
  ): Promise<IniciarTrasladoResult> {
    if (!idSchema.safeParse(infraccionId).success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'El identificador de la infracción no es un UUID válido.',
        { infraccion_id: infraccionId },
      );
    }

    const parsed = iniciarTrasladoBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'El checklist de arrastre es inválido o incompleto.',
        { issues: parsed.error.flatten() },
      );
    }

    return this.db.transaction(async (tx) => {
      await this.assertOperadorGruaDisponible(tx, operadorId);

      const [infraccion] = await tx
        .select()
        .from(infracciones)
        .where(eq(infracciones.id, infraccionId))
        .limit(1);

      if (!infraccion) {
        throw new OperacionesError(
          'INFRACCION_NOT_FOUND',
          'La infracción especificada no existe.',
          { infraccion_id: infraccionId },
        );
      }

      if (infraccion.estatus !== 'esperando_grua') {
        throw new OperacionesError(
          'INVALID_STATUS',
          `Transición inválida: se requiere estatus 'esperando_grua' pero la infracción está en '${infraccion.estatus}'.`,
          {
            estatus_actual: infraccion.estatus,
            estatus_requerido: 'esperando_grua',
          },
        );
      }

      const [solicitud] = await tx
        .select()
        .from(solicitudesGrua)
        .where(
          and(
            eq(solicitudesGrua.infraccion_id, infraccionId),
            inArray(solicitudesGrua.estatus, [...ESTATUS_SOLICITUD_PENDIENTE]),
          ),
        )
        .orderBy(desc(solicitudesGrua.created_at))
        .limit(1);

      if (!solicitud) {
        throw new OperacionesError(
          'SOLICITUD_NOT_FOUND',
          'No existe una solicitud de grúa activa para esta infracción.',
          { infraccion_id: infraccionId },
        );
      }

      const checklist = parsed.data.checklist;
      const ahora = new Date();

      const [infraccionActualizada] = await tx
        .update(infracciones)
        .set({ estatus: 'en_traslado', updated_at: ahora })
        .where(eq(infracciones.id, infraccionId))
        .returning();

      if (!infraccionActualizada) {
        throw new OperacionesError(
          'INFRACCION_NOT_FOUND',
          'No se pudo actualizar la infracción.',
          { infraccion_id: infraccionId },
        );
      }

      await tx
        .update(solicitudesGrua)
        .set({
          estatus: 'en_camino',
          operador_id: operadorId,
          updated_at: ahora,
        })
        .where(eq(solicitudesGrua.id, solicitud.id));

      await tx.insert(auditoriaInfracciones).values({
        infraccion_id: infraccionId,
        administrador_id: operadorId,
        cambios_json: {
          tipo: 'inicio_traslado_grua',
          checklist,
          campos_modificados: ['estatus'],
          antes: { estatus: 'esperando_grua' },
          despues: { estatus: 'en_traslado' },
          solicitud_id: solicitud.id,
        },
      });

      return {
        infraccion: infraccionActualizada,
        solicitud_id: solicitud.id,
        checklist,
      };
    });
  }

  /**
   * HU013 — Capacidad disponible de corralones. Con latitud/longitud opcionales
   * incluye distancia_km y ordena por cercanía.
   */
  public async listarCorralones(
    query?: unknown,
  ): Promise<CorralonCapacidadItem[]> {
    const parsed = listarCorralonesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const items = await this.obtenerCorralonesCapacidad();
    const { latitud, longitud } = parsed.data;

    if (latitud === undefined || longitud === undefined) {
      return items.sort((a, b) => b.capacidad_disponible - a.capacidad_disponible);
    }

    const conDistancia = items.map((item) => {
      if (!corralonTieneCoordenadasValidas(item.latitud, item.longitud)) {
        return item;
      }

      const distancia = calcularDistanciaKm(
        latitud,
        longitud,
        item.latitud!,
        item.longitud!,
      );

      return distancia !== null ? { ...item, distancia_km: distancia } : item;
    });

    const elegibles = conDistancia.filter(
      (item) =>
        item.activo &&
        item.capacidad_disponible > 0 &&
        corralonTieneCoordenadasValidas(item.latitud, item.longitud) &&
        item.distancia_km !== undefined,
    );

    let idSugerido: string | null = null;

    if (elegibles.length > 0) {
      let mejor = elegibles[0]!;

      for (const candidato of elegibles.slice(1)) {
        const distanciaCandidato = candidato.distancia_km ?? Number.POSITIVE_INFINITY;
        const distanciaMejor = mejor.distancia_km ?? Number.POSITIVE_INFINITY;

        if (
          distanciaCandidato < distanciaMejor ||
          (distanciaCandidato === distanciaMejor &&
            candidato.capacidad_disponible > mejor.capacidad_disponible)
        ) {
          mejor = candidato;
        }
      }

      idSugerido = mejor.id;
    }

    return conDistancia
      .map((item) => ({
        ...item,
        sugerido: idSugerido !== null && item.id === idSugerido,
      }))
      .sort((a, b) => {
        const sugeridoA = a.sugerido ? 1 : 0;
        const sugeridoB = b.sugerido ? 1 : 0;

        if (sugeridoA !== sugeridoB) {
          return sugeridoB - sugeridoA;
        }

        const distanciaA = a.distancia_km ?? Number.POSITIVE_INFINITY;
        const distanciaB = b.distancia_km ?? Number.POSITIVE_INFINITY;

        if (distanciaA !== distanciaB) {
          return distanciaA - distanciaB;
        }

        return b.capacidad_disponible - a.capacidad_disponible;
      });
  }

  /**
   * HU014 — Registra ingreso a depósito con folio único y control de capacidad.
   */
  public async registrarIngresoDeposito(
    encargadoId: string,
    body: unknown,
  ): Promise<RegistrarIngresoResult> {
    const parsed = registrarIngresoDepositoBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'Los datos de ingreso a depósito son inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const { infraccion_id: infraccionId, corralon_id: corralonId } =
      parsed.data;

    return this.db.transaction(async (tx) => {
      const [infraccion] = await tx
        .select()
        .from(infracciones)
        .where(eq(infracciones.id, infraccionId))
        .limit(1);

      if (!infraccion) {
        throw new OperacionesError(
          'INFRACCION_NOT_FOUND',
          'La infracción especificada no existe.',
          { infraccion_id: infraccionId },
        );
      }

      if (infraccion.estatus !== 'en_traslado') {
        throw new OperacionesError(
          'INVALID_STATUS',
          `Transición inválida: se requiere estatus 'en_traslado' pero la infracción está en '${infraccion.estatus}'.`,
          {
            estatus_actual: infraccion.estatus,
            estatus_requerido: 'en_traslado',
          },
        );
      }

      const [corralon] = await tx
        .select()
        .from(corralones)
        .where(eq(corralones.id, corralonId))
        .limit(1);

      if (!corralon) {
        throw new OperacionesError(
          'CORRALON_NOT_FOUND',
          'El corralón especificado no existe.',
          { corralon_id: corralonId },
        );
      }

      const capacidadDisponible =
        corralon.capacidad_maxima - corralon.ocupacion_actual;
      if (capacidadDisponible <= 0) {
        throw new OperacionesError(
          'CORRALON_SIN_CAPACIDAD',
          'El corralón seleccionado no tiene capacidad disponible.',
          {
            corralon_id: corralonId,
            capacidad_disponible: capacidadDisponible,
          },
        );
      }

      const [ingresoActivoMismaPlaca] = await tx
        .select({ id: ingresosDeposito.id })
        .from(ingresosDeposito)
        .innerJoin(
          infracciones,
          eq(infracciones.id, ingresosDeposito.infraccion_id),
        )
        .where(
          and(
            eq(infracciones.placa_vehiculo, infraccion.placa_vehiculo),
            isNull(ingresosDeposito.fecha_salida),
          ),
        )
        .limit(1);

      if (ingresoActivoMismaPlaca) {
        throw new OperacionesError(
          'INGRESO_DUPLICADO',
          'Ya existe un ingreso activo para un vehículo con la misma placa.',
          {
            placa_vehiculo: infraccion.placa_vehiculo,
            ingreso_activo_id: ingresoActivoMismaPlaca.id,
          },
        );
      }

      const folioIngreso = generarFolioIngreso();
      const ahora = new Date();

      const [ingreso] = await tx
        .insert(ingresosDeposito)
        .values({
          folio_ingreso: folioIngreso,
          infraccion_id: infraccionId,
          corralon_id: corralonId,
          encargado_id: encargadoId,
          estado_vehiculo_json: parsed.data.estado_vehiculo,
        })
        .returning();

      if (!ingreso) {
        throw new OperacionesError(
          'VALIDATION_ERROR',
          'No se pudo registrar el ingreso al depósito.',
        );
      }

      const [infraccionActualizada] = await tx
        .update(infracciones)
        .set({ estatus: 'en_deposito', updated_at: ahora })
        .where(eq(infracciones.id, infraccionId))
        .returning();

      if (!infraccionActualizada) {
        throw new OperacionesError(
          'INFRACCION_NOT_FOUND',
          'No se pudo actualizar la infracción tras el ingreso.',
          { infraccion_id: infraccionId },
        );
      }

      const [corralonActualizado] = await tx
        .update(corralones)
        .set({
          ocupacion_actual: sql`${corralones.ocupacion_actual} + 1`,
        })
        .where(eq(corralones.id, corralonId))
        .returning();

      if (!corralonActualizado) {
        throw new OperacionesError(
          'CORRALON_NOT_FOUND',
          'No se pudo actualizar la ocupación del corralón.',
          { corralon_id: corralonId },
        );
      }

      return {
        ingreso,
        infraccion: infraccionActualizada,
        corralon: corralonActualizado,
      };
    });
  }

  /**
   * HU015 — Registra egreso. El enum no tiene fuera_de_deposito; se usa pagada
   * como estado terminal más cercano tras liberar el vehículo del corralón.
   */
  public async registrarEgresoDeposito(
    encargadoId: string,
    ingresoId: string,
    body?: unknown,
  ): Promise<RegistrarEgresoResult> {
    if (!idSchema.safeParse(ingresoId).success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'El identificador del ingreso no es un UUID válido.',
        { ingreso_id: ingresoId },
      );
    }

    const parsed = registrarEgresoDepositoBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'Los datos de egreso son inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    void encargadoId;

    return this.db.transaction(async (tx) => {
      const [ingreso] = await tx
        .select()
        .from(ingresosDeposito)
        .where(eq(ingresosDeposito.id, ingresoId))
        .limit(1);

      if (!ingreso) {
        throw new OperacionesError(
          'INGRESO_NOT_FOUND',
          'El ingreso al depósito especificado no existe.',
          { ingreso_id: ingresoId },
        );
      }

      if (ingreso.fecha_salida !== null) {
        throw new OperacionesError(
          'EGRESO_YA_REGISTRADO',
          'El egreso de este ingreso ya fue registrado previamente.',
          {
            ingreso_id: ingresoId,
            fecha_salida: ingreso.fecha_salida,
          },
        );
      }

      const ahora = new Date();
      const motivoEgreso = parsed.data?.motivo_egreso;

      const [ingresoActualizado] = await tx
        .update(ingresosDeposito)
        .set({ fecha_salida: ahora })
        .where(eq(ingresosDeposito.id, ingresoId))
        .returning();

      if (!ingresoActualizado) {
        throw new OperacionesError(
          'INGRESO_NOT_FOUND',
          'No se pudo actualizar el ingreso.',
          { ingreso_id: ingresoId },
        );
      }

      const [corralonActualizado] = await tx
        .update(corralones)
        .set({
          ocupacion_actual: sql`GREATEST(0, ${corralones.ocupacion_actual} - 1)`,
        })
        .where(eq(corralones.id, ingreso.corralon_id))
        .returning();

      if (!corralonActualizado) {
        throw new OperacionesError(
          'CORRALON_NOT_FOUND',
          'No se pudo actualizar la ocupación del corralón.',
          { corralon_id: ingreso.corralon_id },
        );
      }

      const [infraccionActualizada] = await tx
        .update(infracciones)
        .set({ estatus: 'pagada', updated_at: ahora })
        .where(eq(infracciones.id, ingreso.infraccion_id))
        .returning();

      if (!infraccionActualizada) {
        throw new OperacionesError(
          'INFRACCION_NOT_FOUND',
          'No se pudo actualizar la infracción tras el egreso.',
          { infraccion_id: ingreso.infraccion_id },
        );
      }

      await tx.insert(auditoriaInfracciones).values({
        infraccion_id: ingreso.infraccion_id,
        administrador_id: encargadoId,
        cambios_json: {
          tipo: 'egreso_deposito',
          ingreso_id: ingresoId,
          motivo_egreso: motivoEgreso ?? null,
          campos_modificados: ['estatus'],
          antes: { estatus: 'en_deposito' },
          despues: { estatus: 'pagada' },
        },
      });

      return {
        ingreso: ingresoActualizado,
        infraccion: infraccionActualizada,
        corralon: corralonActualizado,
        ...(motivoEgreso ? { motivo_egreso: motivoEgreso } : {}),
      };
    });
  }

  /**
   * HU014 — Lista infracciones en traslado listas para ingreso a depósito,
   * excluyendo las que ya tienen un ingreso activo (fecha_salida IS NULL).
   */
  public async listarPendientesIngresoDeposito(): Promise<
    PendienteIngresoDepositoItem[]
  > {
    const filas = await this.db
      .select({
        id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
        motivo: infracciones.motivo,
        edad_conductor: infracciones.edad_conductor,
        estatus: infracciones.estatus,
        latitud: infracciones.latitud,
        longitud: infracciones.longitud,
        direccion_formateada: infracciones.direccion_formateada,
        created_at: infracciones.created_at,
        updated_at: infracciones.updated_at,
      })
      .from(infracciones)
      .where(
        and(
          eq(infracciones.estatus, 'en_traslado'),
          notExists(
            this.db
              .select({ id: ingresosDeposito.id })
              .from(ingresosDeposito)
              .where(
                and(
                  eq(ingresosDeposito.infraccion_id, infracciones.id),
                  isNull(ingresosDeposito.fecha_salida),
                ),
              ),
          ),
        ),
      )
      .orderBy(asc(infracciones.updated_at));

    return filas.map((fila) => ({
      infraccion_id: fila.id,
      folio_corto: construirFolioCorto(fila.id),
      placa_vehiculo: fila.placa_vehiculo,
      motivo: fila.motivo,
      edad_conductor: fila.edad_conductor,
      estatus: fila.estatus,
      latitud: fila.latitud,
      longitud: fila.longitud,
      direccion_formateada: fila.direccion_formateada,
      created_at: fila.created_at,
      updated_at: fila.updated_at,
    }));
  }

  /**
   * Lista ingresos a depósito con datos de infracción y corralón.
   */
  public async listarIngresosDeposito(
    query: unknown,
  ): Promise<IngresoDepositoListItem[]> {
    const parsed = listarIngresosQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new OperacionesError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const condiciones = [];
    if (parsed.data.activos === true) {
      condiciones.push(isNull(ingresosDeposito.fecha_salida));
    } else if (parsed.data.activos === false) {
      condiciones.push(sql`${ingresosDeposito.fecha_salida} IS NOT NULL`);
    }

    const filas = await this.db
      .select({
        id: ingresosDeposito.id,
        folio_ingreso: ingresosDeposito.folio_ingreso,
        fecha_salida: ingresosDeposito.fecha_salida,
        created_at: ingresosDeposito.created_at,
        infraccion_id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
        motivo: infracciones.motivo,
        estatus: infracciones.estatus,
        corralon_id: corralones.id,
        corralon_nombre: corralones.nombre,
      })
      .from(ingresosDeposito)
      .innerJoin(
        infracciones,
        eq(infracciones.id, ingresosDeposito.infraccion_id),
      )
      .innerJoin(corralones, eq(corralones.id, ingresosDeposito.corralon_id))
      .where(condiciones.length > 0 ? and(...condiciones) : undefined)
      .orderBy(desc(ingresosDeposito.created_at));

    return filas.map((fila) => ({
      id: fila.id,
      folio_ingreso: fila.folio_ingreso,
      fecha_salida: fila.fecha_salida,
      created_at: fila.created_at,
      deposito_estado: fila.fecha_salida === null ? 'activo' : 'egresado',
      activo: fila.fecha_salida === null,
      infraccion: {
        id: fila.infraccion_id,
        placa_vehiculo: fila.placa_vehiculo,
        motivo: fila.motivo,
        estatus: fila.estatus,
      },
      corralon: {
        id: fila.corralon_id,
        nombre: fila.corralon_nombre,
      },
    }));
  }

  /**
   * Legacy — Inicia traslado sin checklist (PATCH /api/infracciones/:id/iniciar-traslado).
   */
  public async iniciarTraslado(infraccionId: string): Promise<Infraccion> {
    return this.transicionarEstatus(
      infraccionId,
      'esperando_grua',
      'en_traslado',
    );
  }

  /**
   * Legacy — Ingreso simple sin folio ni corralón
   * (PATCH /api/infracciones/:id/ingresar-deposito).
   */
  public async ingresarADeposito(infraccionId: string): Promise<Infraccion> {
    return this.transicionarEstatus(infraccionId, 'en_traslado', 'en_deposito');
  }

  private async obtenerCorralonesCapacidad(): Promise<CorralonCapacidadItem[]> {
    const filas = await this.db.select().from(corralones);
    return filas.map((corralon) => this.mapearCorralonCapacidad(corralon));
  }

  private mapearCorralonCapacidad(corralon: Corralon): CorralonCapacidadItem {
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
      latitud: corralon.latitud,
      longitud: corralon.longitud,
      direccion: corralon.direccion,
      zona: corralon.zona,
      activo: corralon.activo,
      capacidad_maxima: corralon.capacidad_maxima,
      ocupacion_actual: corralon.ocupacion_actual,
      capacidad_disponible: capacidadDisponible,
      porcentaje_ocupacion: porcentaje,
    };
  }

  private recomendarCorralon(
    latitud: string,
    longitud: string,
    corralonesDisponibles: CorralonCapacidadItem[],
  ): CorralonRecomendado | null {
    const conCapacidad = corralonesDisponibles.filter(
      (corralon) =>
        corralon.activo &&
        corralon.capacidad_disponible > 0 &&
        corralonTieneCoordenadasValidas(corralon.latitud, corralon.longitud),
    );

    if (conCapacidad.length === 0) {
      return null;
    }

    let mejor: { corralon: CorralonCapacidadItem; distancia_km: number } | null =
      null;

    for (const corralon of conCapacidad) {
      const distancia = calcularDistanciaKm(
        latitud,
        longitud,
        corralon.latitud!,
        corralon.longitud!,
      );

      if (distancia === null) {
        continue;
      }

      if (
        !mejor ||
        distancia < mejor.distancia_km ||
        (distancia === mejor.distancia_km &&
          corralon.capacidad_disponible > mejor.corralon.capacidad_disponible)
      ) {
        mejor = { corralon, distancia_km: distancia };
      }
    }

    if (!mejor) {
      return null;
    }

    return {
      id: mejor.corralon.id,
      nombre: mejor.corralon.nombre,
      capacidad_disponible: mejor.corralon.capacidad_disponible,
      distancia_km: mejor.distancia_km,
    };
  }

  /**
   * HU012 — Un operador solo puede tener un traslado activo a la vez.
   */
  private async assertOperadorGruaDisponible(
    db: Pick<DB, 'select'>,
    operadorId: string,
  ): Promise<void> {
    const [trasladoActivo] = await db
      .select({
        infraccion_id: infracciones.id,
        placa_vehiculo: infracciones.placa_vehiculo,
      })
      .from(solicitudesGrua)
      .innerJoin(
        infracciones,
        eq(infracciones.id, solicitudesGrua.infraccion_id),
      )
      .where(
        and(
          eq(solicitudesGrua.operador_id, operadorId),
          eq(infracciones.estatus, 'en_traslado'),
          inArray(solicitudesGrua.estatus, [...ESTATUS_SOLICITUD_TRASLADO_ACTIVO]),
        ),
      )
      .limit(1);

    if (trasladoActivo) {
      throw new OperacionesError(
        'OPERADOR_GRUA_OCUPADO',
        'El operador de grúa ya tiene un traslado activo.',
        {
          infraccion_id: trasladoActivo.infraccion_id,
          placa_vehiculo: trasladoActivo.placa_vehiculo,
          folio_corto: construirFolioCorto(trasladoActivo.infraccion_id),
        },
      );
    }
  }

  private async transicionarEstatus(
    infraccionId: string,
    estatusRequerido: InfraccionStatus,
    nuevoEstatus: InfraccionStatus,
  ): Promise<Infraccion> {
    if (!idSchema.safeParse(infraccionId).success) {
      throw new OperacionesError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    const [infraccion] = await this.db
      .select()
      .from(infracciones)
      .where(eq(infracciones.id, infraccionId))
      .limit(1);

    if (!infraccion) {
      throw new OperacionesError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    if (infraccion.estatus !== estatusRequerido) {
      throw new OperacionesError(
        'INVALID_STATUS',
        `Transición inválida: se requiere estatus '${estatusRequerido}' pero la infracción está en '${infraccion.estatus}'.`,
        {
          estatus_actual: infraccion.estatus,
          estatus_requerido: estatusRequerido,
        },
      );
    }

    const [actualizada] = await this.db
      .update(infracciones)
      .set({
        estatus: nuevoEstatus,
        updated_at: new Date(),
      })
      .where(eq(infracciones.id, infraccion.id))
      .returning();

    if (!actualizada) {
      throw new OperacionesError(
        'INFRACCION_NOT_FOUND',
        'La infracción dejó de existir antes de poder actualizarse.',
        { infraccion_id: infraccionId },
      );
    }

    return actualizada;
  }
}

export const operacionesService = new OperacionesService();

// Re-export para tests y validación externa
export { checklistVehiculoSchema };
