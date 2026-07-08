import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  infracciones,
  solicitudesGrua,
  type GruaStatus,
  type Infraccion,
  type Role,
  type SolicitudGrua,
} from '../db/schema.js';

/**
 * SLA de negocio (HU003): si la grúa no llega en <= 15 min se debe notificar
 * el retraso y, en su caso, ofrecer el temporizador (HU004).
 */
const SLA_GRUA_MINUTOS = 15;

const DEFAULT_MINUTOS_ESPERA_RECORDATORIO = 15;
const DEFAULT_DURACION_RECORDATORIO_MINUTOS = 120;

function parseEnvPositiveInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

/**
 * HU003 punto 7: se fuerza un 20% de probabilidad de que NO se asigne grúa
 * (tiempo de llegada > SLA) para detonar la regla del temporizador.
 */
const PROBABILIDAD_NO_ASIGNACION = 0.2;

const idSchema = z.uuid();

/** Coordenada aceptada como string ("19.4326") o number (19.4326). */
const coordenadaSchema = z.union([
  z.string().trim().min(1, 'La coordenada es requerida.'),
  z.number(),
]);

/** Contrato de entrada (snake_case) del endpoint POST /api/gruas/solicitar. */
const crearSolicitudGruaSchema = z.object({
  infraccion_id: z.uuid(),
  latitud: coordenadaSchema,
  longitud: coordenadaSchema,
  tipo_infraccion: z
    .string()
    .trim()
    .min(1, 'tipo_infraccion es requerido.')
    .max(255, 'tipo_infraccion excede la longitud máxima (255).'),
});

/** Contrato opcional de POST /api/gruas/:id/recordatorio (HU004). */
const activarRecordatorioGruaSchema = z.object({
  duracion_minutos: z
    .number()
    .int('duracion_minutos debe ser un entero.')
    .positive('duracion_minutos debe ser mayor a 0.')
    .optional(),
});

/**
 * Catálogo de prioridades de la HU003: primero por tipo de infracción y,
 * como criterio secundario, por cercanía geográfica. El orden del arreglo
 * representa la precedencia (menor `nivel` = mayor prioridad).
 */
interface CategoriaPrioridad {
  nivel: number;
  etiqueta: string;
  keywords: string[];
}

const PRIORIDADES_INFRACCION: readonly CategoriaPrioridad[] = [
  {
    nivel: 1,
    etiqueta: 'P1 - Parquímetros',
    keywords: ['parquimetro', 'parquimetros'],
  },
  {
    nivel: 2,
    etiqueta: 'P2 - Cajones de servicios especiales',
    keywords: ['servicio especial', 'servicios especiales', 'cajon especial'],
  },
  {
    nivel: 3,
    etiqueta: 'P3 - Cajones para residentes con permiso',
    keywords: ['residente', 'residentes', 'permiso de residente'],
  },
];

const PRIORIDAD_POR_DEFECTO: CategoriaPrioridad = {
  nivel: 4,
  etiqueta: 'P4 - Cercanía geográfica',
  keywords: [],
};

/**
 * HU003 (persistencia de la cola): las infracciones de parquímetros, servicios
 * especiales y residentes son prioridad ALTA; el resto NORMAL.
 */
export type PrioridadGrua = 'ALTA' | 'NORMAL';

/**
 * Mapeo a `solicitudes_grua.prioridad` (entero). Un valor MENOR indica mayor
 * urgencia, de modo que la cola se ordena por prioridad ASC y, ante empate, por
 * `created_at` ASC (FIFO).
 */
const NIVEL_PRIORIDAD: Record<PrioridadGrua, number> = {
  ALTA: 1,
  NORMAL: 2,
};

const KEYWORDS_PRIORIDAD_ALTA: readonly string[] = [
  'parquimetro',
  'parquimetros',
  'servicio especial',
  'servicios especiales',
  'cajon especial',
  'residente',
  'residentes',
];

/**
 * Estatus que hacen que una solicitud de grúa se considere "activa": mientras
 * exista una en cualquiera de estos estados, no se permite crear otra para la
 * misma infracción (previene duplicados). 'completada' NO cuenta como activa.
 */
const ESTATUS_SOLICITUD_ACTIVOS: GruaStatus[] = [
  'pendiente',
  'asignada',
  'en_camino',
  'retrasada',
];

export type GruasErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'SOLICITUD_NOT_FOUND'
  | 'FORBIDDEN'
  | 'SOLICITUD_DUPLICADA'
  | 'INVALID_STATUS'
  | 'RECORDATORIO_NO_DISPONIBLE'
  | 'ALGORITHM_ERROR';

export type GruasErrorDetails = Record<string, unknown>;

export class GruasError extends Error {
  public readonly code: GruasErrorCode;
  public readonly details?: GruasErrorDetails;

  constructor(
    code: GruasErrorCode,
    message: string,
    details?: GruasErrorDetails,
  ) {
    super(message);
    this.name = 'GruasError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Payload de logística devuelto por el algoritmo de asignación.
 * Forma exacta requerida por HU003.
 */
export interface AsignacionGruaPayload {
  asignada: boolean;
  grua_id?: string;
  tiempo_llegada_mins?: number;
  prioridad_aplicada: string;
}

export interface SolicitarGruaResult {
  infraccion: Infraccion;
  logistica: AsignacionGruaPayload;
  /**
   * `true` cuando no se asignó grúa dentro del SLA. Señal para que la capa
   * superior detone la notificación de retraso y la opción de temporizador.
   */
  requiere_temporizador: boolean;
}

/**
 * Resultado de registrar una solicitud de grúa (HU003). Las llaves están en
 * snake_case porque este objeto se serializa tal cual dentro de `data`.
 * `posicion_en_cola` = 1 significa que es la siguiente a atender.
 */
export interface SolicitudGruaResult {
  solicitud: SolicitudGrua;
  prioridad_label: PrioridadGrua;
  posicion_en_cola: number;
  total_en_cola: number;
  requiere_recordatorio: boolean;
}

export interface EstadoSolicitudGruaResult {
  solicitud: Pick<
    SolicitudGrua,
    | 'id'
    | 'infraccion_id'
    | 'estatus'
    | 'prioridad'
    | 'recordatorio_activo'
    | 'created_at'
    | 'updated_at'
  >;
  infraccion: Pick<
    Infraccion,
    | 'id'
    | 'placa_vehiculo'
    | 'motivo'
    | 'latitud'
    | 'longitud'
    | 'direccion_formateada'
  >;
  seguimiento: {
    estatus_operativo: GruaStatus;
    minutos_transcurridos: number;
    umbral_recordatorio_minutos: number;
  };
  recordatorio: {
    activo: boolean;
    disponible: boolean;
    disponible_en_minutos: number;
    inicio_at: Date | null;
    fin_at: Date | null;
    vencido: boolean;
  };
}

export interface ActivarRecordatorioGruaResult {
  solicitud_id: string;
  recordatorio_activo: boolean;
  recordatorio_inicio_at: Date;
  recordatorio_fin_at: Date;
  duracion_minutos: number;
  notificacion: {
    tipo: 'web';
    mensaje: string;
  };
}

export interface GruasServiceOptions {
  db?: DB;
  /** Reloj inyectable para pruebas (HU004). */
  now?: () => Date;
  minutosEsperaRecordatorio?: number;
  duracionRecordatorioMinutos?: number;
}

export class GruasService {
  private readonly db: DB;
  private readonly nowFn: () => Date;
  private readonly minutosEsperaRecordatorio: number;
  private readonly duracionRecordatorioMinutos: number;

  constructor(options: GruasServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
    this.nowFn = options.now ?? (() => new Date());
    this.minutosEsperaRecordatorio =
      options.minutosEsperaRecordatorio ??
      parseEnvPositiveInt(
        'HU004_MINUTOS_ESPERA_RECORDATORIO',
        DEFAULT_MINUTOS_ESPERA_RECORDATORIO,
      );
    this.duracionRecordatorioMinutos =
      options.duracionRecordatorioMinutos ??
      parseEnvPositiveInt(
        'HU004_DURACION_RECORDATORIO_MINUTOS',
        DEFAULT_DURACION_RECORDATORIO_MINUTOS,
      );
  }

  /**
   * Solicita una grúa para una infracción propia del oficial.
   *
   * Flujo:
   * 1. Valida la propiedad de la infracción (IDOR: id AND oficial_id).
   * 2. Exige que el estatus actual sea 'registrada'.
   * 3. Ejecuta el algoritmo de asignación (mock priorizado).
   * 4. Si se asigna, transiciona el estatus a 'esperando_grua'.
   *    Si no, la infracción permanece 'registrada' y se marca el retraso.
   */
  public async solicitarGrua(
    infraccionId: string,
    oficialId: string,
  ): Promise<SolicitarGruaResult> {
    // Validamos formato UUID antes de tocar la BD: un id malformado nunca
    // pertenece a nadie, así que se trata como "no encontrado" (sin filtrar
    // información y evitando un error de casteo en Postgres).
    const idsValidos =
      idSchema.safeParse(infraccionId).success &&
      idSchema.safeParse(oficialId).success;

    if (!idsValidos) {
      throw new GruasError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe o no pertenece al oficial.',
        { infraccion_id: infraccionId },
      );
    }

    const [infraccion] = await this.db
      .select()
      .from(infracciones)
      .where(
        and(
          eq(infracciones.id, infraccionId),
          eq(infracciones.oficial_id, oficialId),
        ),
      )
      .limit(1);

    if (!infraccion) {
      throw new GruasError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe o no pertenece al oficial.',
        { infraccion_id: infraccionId },
      );
    }

    if (infraccion.estatus !== 'registrada') {
      throw new GruasError(
        'INVALID_STATUS',
        `Solo se puede solicitar grúa para infracciones en estatus 'registrada'. Estatus actual: '${infraccion.estatus}'.`,
        { estatus_actual: infraccion.estatus },
      );
    }

    const logistica = this.ejecutarAlgoritmoAsignacion(infraccion.motivo);

    // Sin asignación: no se altera la BD. La infracción sigue 'registrada'
    // para permitir reintento y el retraso detona la lógica del temporizador.
    if (!logistica.asignada) {
      return {
        infraccion,
        logistica,
        requiere_temporizador: true,
      };
    }

    const [actualizada] = await this.db
      .update(infracciones)
      .set({
        estatus: 'esperando_grua',
        updated_at: new Date(),
      })
      .where(eq(infracciones.id, infraccion.id))
      .returning();

    if (!actualizada) {
      throw new GruasError(
        'INFRACCION_NOT_FOUND',
        'La infracción dejó de existir antes de poder actualizarse.',
        { infraccion_id: infraccionId },
      );
    }

    return {
      infraccion: actualizada,
      logistica,
      requiere_temporizador: false,
    };
  }

  /**
   * HU003 (flujo principal) — Registra una solicitud de grúa en
   * `solicitudes_grua` (estatus 'pendiente') priorizada y transiciona la
   * infracción a 'esperando_grua', todo de forma atómica.
   *
   * A diferencia de `solicitarGrua` (que simula una asignación inmediata sin
   * persistir la cola), este flujo persiste la petición y calcula su lugar en la
   * cola. `latitud`/`longitud` se reciben para el contrato y el futuro desempate
   * por cercanía; por ahora la priorización usa tipo de infracción + FIFO.
   *
   * Seguridad (IDOR): un oficial de tránsito solo puede solicitar grúa para sus
   * propias infracciones; `admin_scc` puede para cualquiera.
   */
  public async crearSolicitudGrua(
    data: unknown,
    usuario: { id: string; rol: Role },
  ): Promise<SolicitudGruaResult> {
    const parsed = crearSolicitudGruaSchema.safeParse(data);
    if (!parsed.success) {
      throw new GruasError(
        'VALIDATION_ERROR',
        'Datos de la solicitud de grúa inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const datos = parsed.data;

    // Insert de la solicitud + transición de la infracción en una transacción:
    // si algo falla, no queda una solicitud huérfana ni un estatus inconsistente.
    return this.db.transaction(async (tx) => {
      const [infraccion] = await tx
        .select({
          id: infracciones.id,
          oficial_id: infracciones.oficial_id,
        })
        .from(infracciones)
        .where(eq(infracciones.id, datos.infraccion_id))
        .limit(1);

      if (!infraccion) {
        throw new GruasError(
          'INFRACCION_NOT_FOUND',
          'La infracción especificada no existe.',
          { infraccion_id: datos.infraccion_id },
        );
      }

      // IDOR: el oficial de tránsito solo opera sobre sus propias infracciones.
      if (usuario.rol === 'transito' && infraccion.oficial_id !== usuario.id) {
        throw new GruasError(
          'FORBIDDEN',
          'No puedes solicitar una grúa para una infracción que no te pertenece.',
          { infraccion_id: datos.infraccion_id },
        );
      }

      // Anti-duplicado: no puede haber dos solicitudes activas por infracción.
      const [duplicada] = await tx
        .select({ id: solicitudesGrua.id })
        .from(solicitudesGrua)
        .where(
          and(
            eq(solicitudesGrua.infraccion_id, infraccion.id),
            inArray(solicitudesGrua.estatus, ESTATUS_SOLICITUD_ACTIVOS),
          ),
        )
        .limit(1);

      if (duplicada) {
        throw new GruasError(
          'SOLICITUD_DUPLICADA',
          'Ya existe una solicitud de grúa activa para esta infracción.',
          { infraccion_id: infraccion.id },
        );
      }

      const prioridadLabel = this.evaluarPrioridad(datos.tipo_infraccion);

      const [solicitud] = await tx
        .insert(solicitudesGrua)
        .values({
          infraccion_id: infraccion.id,
          estatus: 'pendiente',
          prioridad: NIVEL_PRIORIDAD[prioridadLabel],
          recordatorio_activo: false,
        })
        .returning();

      if (!solicitud) {
        // Anomalía interna: cae al 500 por defecto del controlador.
        throw new Error('No se pudo registrar la solicitud de grúa.');
      }

      await tx
        .update(infracciones)
        .set({ estatus: 'esperando_grua', updated_at: new Date() })
        .where(eq(infracciones.id, infraccion.id));

      // Cola priorizada (incluye la recién creada). El orden se calcula en
      // memoria para que la regla ALTA-antes-que-NORMAL + FIFO sea determinista.
      const pendientes = await tx
        .select()
        .from(solicitudesGrua)
        .where(eq(solicitudesGrua.estatus, 'pendiente'));

      const cola = this.ordenarCola(pendientes);
      const posicion = cola.findIndex((s) => s.id === solicitud.id) + 1;

      return {
        solicitud,
        prioridad_label: prioridadLabel,
        posicion_en_cola: posicion > 0 ? posicion : cola.length,
        total_en_cola: cola.length,
        // El recordatorio/temporizador (HU004) aún no está implementado.
        requiere_recordatorio: false,
      };
    });
  }

  /**
   * HU004 — Consulta el estado operativo de una solicitud de grúa y, si aplica,
   * transiciona de 'pendiente' a 'retrasada' cuando supera el umbral de espera.
   */
  public async obtenerEstadoSolicitudGrua(
    solicitudId: string,
    usuario: { id: string; rol: string },
  ): Promise<EstadoSolicitudGruaResult> {
    if (!idSchema.safeParse(solicitudId).success) {
      throw new GruasError(
        'VALIDATION_ERROR',
        'El identificador de la solicitud no es un UUID válido.',
        { solicitud_id: solicitudId },
      );
    }

    const { solicitud, infraccion } = await this.obtenerSolicitudConInfraccion(
      solicitudId,
    );
    this.validarAccesoSolicitudGrua(infraccion, usuario);

    const now = this.nowFn();
    const minutosTranscurridos = this.calcularMinutosTranscurridos(
      solicitud.created_at,
      now,
    );

    let solicitudActual = solicitud;
    if (
      solicitud.estatus === 'pendiente' &&
      minutosTranscurridos >= this.minutosEsperaRecordatorio
    ) {
      const [actualizada] = await this.db
        .update(solicitudesGrua)
        .set({ estatus: 'retrasada', updated_at: now })
        .where(eq(solicitudesGrua.id, solicitudId))
        .returning();

      if (actualizada) {
        solicitudActual = actualizada;
      }
    }

    return this.construirEstadoSolicitudGrua(
      solicitudActual,
      infraccion,
      minutosTranscurridos,
      now,
    );
  }

  /**
   * HU004 — Activa el recordatorio de seguimiento de grúa (idempotente si ya
   * estaba activo). La disponibilidad depende del estatus y del tiempo transcurrido.
   */
  public async activarRecordatorioGrua(
    solicitudId: string,
    usuario: { id: string; rol: string },
    data?: unknown,
  ): Promise<ActivarRecordatorioGruaResult> {
    if (!idSchema.safeParse(solicitudId).success) {
      throw new GruasError(
        'VALIDATION_ERROR',
        'El identificador de la solicitud no es un UUID válido.',
        { solicitud_id: solicitudId },
      );
    }

    const parsed = activarRecordatorioGruaSchema.safeParse(data ?? {});
    if (!parsed.success) {
      throw new GruasError(
        'VALIDATION_ERROR',
        'Datos del recordatorio inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const { solicitud, infraccion } = await this.obtenerSolicitudConInfraccion(
      solicitudId,
    );
    this.validarAccesoSolicitudGrua(infraccion, usuario);

    const now = this.nowFn();
    const minutosTranscurridos = this.calcularMinutosTranscurridos(
      solicitud.created_at,
      now,
    );

    if (solicitud.recordatorio_activo) {
      return this.construirActivacionRecordatorioExistente(solicitud);
    }

    const solicitudParaDisponibilidad =
      solicitud.estatus === 'pendiente' &&
      minutosTranscurridos >= this.minutosEsperaRecordatorio
        ? { ...solicitud, estatus: 'retrasada' as GruaStatus }
        : solicitud;

    if (
      !this.esRecordatorioDisponible(
        solicitudParaDisponibilidad,
        minutosTranscurridos,
      )
    ) {
      throw new GruasError(
        'RECORDATORIO_NO_DISPONIBLE',
        'El recordatorio aún no está disponible para esta solicitud.',
        {
          disponible_en_minutos: this.calcularDisponibleEnMinutos(
            solicitudParaDisponibilidad,
            minutosTranscurridos,
          ),
        },
      );
    }

    const duracionMinutos =
      parsed.data.duracion_minutos ?? this.duracionRecordatorioMinutos;
    const inicioAt = now;
    const finAt = new Date(now.getTime() + duracionMinutos * 60_000);

    const [actualizada] = await this.db
      .update(solicitudesGrua)
      .set({
        estatus:
          solicitud.estatus === 'pendiente' ? 'retrasada' : solicitud.estatus,
        recordatorio_activo: true,
        recordatorio_inicio_at: inicioAt,
        recordatorio_fin_at: finAt,
        updated_at: now,
      })
      .where(eq(solicitudesGrua.id, solicitudId))
      .returning();

    if (!actualizada) {
      throw new GruasError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de grúa especificada no existe.',
        { solicitud_id: solicitudId },
      );
    }

    return {
      solicitud_id: actualizada.id,
      recordatorio_activo: true,
      recordatorio_inicio_at: inicioAt,
      recordatorio_fin_at: finAt,
      duracion_minutos: duracionMinutos,
      notificacion: {
        tipo: 'web',
        mensaje:
          'Recordatorio activado. Al finalizar, revisa la infracción y vuelve a solicitar grúa si es necesario.',
      },
    };
  }

  private async obtenerSolicitudConInfraccion(solicitudId: string): Promise<{
    solicitud: SolicitudGrua;
    infraccion: Infraccion;
  }> {
    const [solicitud] = await this.db
      .select()
      .from(solicitudesGrua)
      .where(eq(solicitudesGrua.id, solicitudId))
      .limit(1);

    if (!solicitud) {
      throw new GruasError(
        'SOLICITUD_NOT_FOUND',
        'La solicitud de grúa especificada no existe.',
        { solicitud_id: solicitudId },
      );
    }

    const [infraccion] = await this.db
      .select()
      .from(infracciones)
      .where(eq(infracciones.id, solicitud.infraccion_id))
      .limit(1);

    if (!infraccion) {
      throw new GruasError(
        'INFRACCION_NOT_FOUND',
        'La infracción asociada a la solicitud no existe.',
        { infraccion_id: solicitud.infraccion_id },
      );
    }

    return { solicitud, infraccion };
  }

  private validarAccesoSolicitudGrua(
    infraccion: Pick<Infraccion, 'oficial_id'>,
    usuario: { id: string; rol: string },
  ): void {
    if (usuario.rol === 'transito' && infraccion.oficial_id !== usuario.id) {
      throw new GruasError(
        'FORBIDDEN',
        'No puedes consultar ni activar recordatorios de solicitudes que no te pertenecen.',
        { oficial_id: infraccion.oficial_id },
      );
    }

    if (usuario.rol !== 'transito' && usuario.rol !== 'admin_scc') {
      throw new GruasError(
        'FORBIDDEN',
        'No tienes permiso para consultar ni activar recordatorios de grúa.',
        { rol: usuario.rol },
      );
    }
  }

  private calcularMinutosTranscurridos(createdAt: Date, now: Date): number {
    return Math.floor((now.getTime() - createdAt.getTime()) / 60_000);
  }

  private esEstatusRecordatorioElegible(estatus: GruaStatus): boolean {
    return estatus === 'pendiente' || estatus === 'retrasada';
  }

  private esRecordatorioDisponible(
    solicitud: Pick<SolicitudGrua, 'estatus'>,
    minutosTranscurridos: number,
  ): boolean {
    if (!this.esEstatusRecordatorioElegible(solicitud.estatus)) {
      return false;
    }

    return (
      solicitud.estatus === 'retrasada' ||
      minutosTranscurridos >= this.minutosEsperaRecordatorio
    );
  }

  private calcularDisponibleEnMinutos(
    solicitud: Pick<SolicitudGrua, 'estatus'>,
    minutosTranscurridos: number,
  ): number {
    if (this.esRecordatorioDisponible(solicitud, minutosTranscurridos)) {
      return 0;
    }

    return Math.max(
      1,
      Math.ceil(this.minutosEsperaRecordatorio - minutosTranscurridos),
    );
  }

  private construirEstadoSolicitudGrua(
    solicitud: SolicitudGrua,
    infraccion: Infraccion,
    minutosTranscurridos: number,
    now: Date,
  ): EstadoSolicitudGruaResult {
    const disponible = this.esRecordatorioDisponible(
      solicitud,
      minutosTranscurridos,
    );
    const vencido =
      solicitud.recordatorio_activo &&
      solicitud.recordatorio_fin_at !== null &&
      solicitud.recordatorio_fin_at.getTime() <= now.getTime();

    return {
      solicitud: {
        id: solicitud.id,
        infraccion_id: solicitud.infraccion_id,
        estatus: solicitud.estatus,
        prioridad: solicitud.prioridad,
        recordatorio_activo: solicitud.recordatorio_activo,
        created_at: solicitud.created_at,
        updated_at: solicitud.updated_at,
      },
      infraccion: {
        id: infraccion.id,
        placa_vehiculo: infraccion.placa_vehiculo,
        motivo: infraccion.motivo,
        latitud: infraccion.latitud,
        longitud: infraccion.longitud,
        direccion_formateada: infraccion.direccion_formateada,
      },
      seguimiento: {
        estatus_operativo: solicitud.estatus,
        minutos_transcurridos: minutosTranscurridos,
        umbral_recordatorio_minutos: this.minutosEsperaRecordatorio,
      },
      recordatorio: {
        activo: solicitud.recordatorio_activo,
        disponible,
        disponible_en_minutos: this.calcularDisponibleEnMinutos(
          solicitud,
          minutosTranscurridos,
        ),
        inicio_at: solicitud.recordatorio_inicio_at,
        fin_at: solicitud.recordatorio_fin_at,
        vencido,
      },
    };
  }

  private construirActivacionRecordatorioExistente(
    solicitud: SolicitudGrua,
  ): ActivarRecordatorioGruaResult {
    const inicioAt =
      solicitud.recordatorio_inicio_at ?? solicitud.updated_at;
    const finAt =
      solicitud.recordatorio_fin_at ??
      new Date(
        inicioAt.getTime() + this.duracionRecordatorioMinutos * 60_000,
      );
    const duracionMinutos = Math.max(
      1,
      Math.round((finAt.getTime() - inicioAt.getTime()) / 60_000),
    );

    return {
      solicitud_id: solicitud.id,
      recordatorio_activo: true,
      recordatorio_inicio_at: inicioAt,
      recordatorio_fin_at: finAt,
      duracion_minutos: duracionMinutos,
      notificacion: {
        tipo: 'web',
        mensaje:
          'Recordatorio activado. Al finalizar, revisa la infracción y vuelve a solicitar grúa si es necesario.',
      },
    };
  }

  /**
   * Prioriza por tipo de infracción (HU003): ALTA para parquímetros, servicios
   * especiales y residentes; NORMAL para el resto. Ignora mayúsculas y acentos.
   */
  private evaluarPrioridad(tipoInfraccion: string): PrioridadGrua {
    const normalizado = this.normalizar(tipoInfraccion);
    const esAlta = KEYWORDS_PRIORIDAD_ALTA.some((kw) =>
      normalizado.includes(kw),
    );
    return esAlta ? 'ALTA' : 'NORMAL';
  }

  /**
   * Ordena la cola por prioridad (ASC = más urgente primero) y, ante empate de
   * prioridad, por antigüedad (created_at ASC = FIFO).
   */
  private ordenarCola(solicitudes: SolicitudGrua[]): SolicitudGrua[] {
    return [...solicitudes].sort((a, b) => {
      if (a.prioridad !== b.prioridad) {
        return a.prioridad - b.prioridad;
      }
      return a.created_at.getTime() - b.created_at.getTime();
    });
  }

  /**
   * Aísla la ejecución del algoritmo mock para mapear cualquier fallo
   * inesperado a un error tipado de dominio (`ALGORITHM_ERROR`).
   */
  private ejecutarAlgoritmoAsignacion(motivo: string): AsignacionGruaPayload {
    try {
      return this.simularAsignacionGrua(motivo);
    } catch (error) {
      throw new GruasError(
        'ALGORITHM_ERROR',
        'No fue posible ejecutar el algoritmo de asignación de grúas.',
        { causa: error instanceof Error ? error.message : 'desconocida' },
      );
    }
  }

  /**
   * Algoritmo mock de asignación. Prioriza por tipo de infracción
   * (parquímetros > cajones especiales > residentes > resto) y, de forma
   * implícita, por cercanía. Fuerza ~20% de no asignación (tiempo > SLA)
   * para ejercitar la regla del temporizador de HU003.
   */
  private simularAsignacionGrua(motivo: string): AsignacionGruaPayload {
    const prioridad = this.resolverPrioridad(motivo);
    const seAsigna = Math.random() >= PROBABILIDAD_NO_ASIGNACION;

    if (!seAsigna) {
      // Retraso: tiempo estrictamente mayor al SLA (16..60 min).
      const tiempoLlegada =
        SLA_GRUA_MINUTOS + 1 + Math.floor(Math.random() * 45);

      return {
        asignada: false,
        tiempo_llegada_mins: tiempoLlegada,
        prioridad_aplicada: prioridad.etiqueta,
      };
    }

    // Asignación dentro del SLA (1..15 min).
    const tiempoLlegada = Math.floor(Math.random() * SLA_GRUA_MINUTOS) + 1;
    const payload: AsignacionGruaPayload = {
      asignada: true,
      grua_id: this.generarFolioGrua(),
      tiempo_llegada_mins: tiempoLlegada,
      prioridad_aplicada: prioridad.etiqueta,
    };

    // Invariante defensiva: una asignación válida siempre tiene folio y un
    // tiempo dentro del SLA. Si no, el resultado es inconsistente.
    if (!payload.grua_id || tiempoLlegada > SLA_GRUA_MINUTOS) {
      throw new Error('Resultado de asignación inconsistente.');
    }

    return payload;
  }

  private resolverPrioridad(motivo: string): CategoriaPrioridad {
    const normalizado = this.normalizar(motivo);

    const categoria = PRIORIDADES_INFRACCION.find((cat) =>
      cat.keywords.some((kw) => normalizado.includes(kw)),
    );

    return categoria ?? PRIORIDAD_POR_DEFECTO;
  }

  private generarFolioGrua(): string {
    const numero = Math.floor(Math.random() * 9000) + 1000;
    return `GRU-${numero}`;
  }

  private normalizar(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }
}

export const gruasService = new GruasService();
