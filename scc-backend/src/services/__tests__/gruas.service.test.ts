import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

// El servicio importa `../db/index.js`, cuyo módulo lanza al cargar si no hay
// DATABASE_URL y, además, instancia un Pool de Postgres. Lo reemplazamos por un
// stub: en las pruebas inyectamos un `db` falso por constructor, así que el
// `db` exportado por defecto nunca se usa.
vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { Infraccion, SolicitudGrua } from '../../db/schema.js';
import { GruasError, GruasService } from '../gruas.service.js';

function buildInfraccion(overrides: Partial<Infraccion> = {}): Infraccion {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: randomUUID(),
    placa_vehiculo: 'ABC123',
    motivo: 'Estacionado en parquímetro sin pago',
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion_formateada: null,
    edad_conductor: null,
    oficial_id: randomUUID(),
    estatus: 'registrada',
    offline_sync_id: randomUUID(),
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function buildSolicitud(overrides: Partial<SolicitudGrua> = {}): SolicitudGrua {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: randomUUID(),
    infraccion_id: randomUUID(),
    operador_id: null,
    estatus: 'pendiente',
    prioridad: 1,
    recordatorio_activo: false,
    recordatorio_inicio_at: null,
    recordatorio_fin_at: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

interface DbMockOptions {
  selectRows: Infraccion[];
  updateRows?: Infraccion[];
}

/**
 * Construye un doble de Drizzle que imita únicamente las cadenas usadas por el
 * servicio: `select().from().where().limit()` y `update().set().where().returning()`.
 * Devuelve además los spies relevantes para hacer aserciones de interacción.
 */
function createDbMock({ selectRows, updateRows = [] }: DbMockOptions) {
  const limit = vi.fn().mockResolvedValue(selectRows);
  const selectWhere = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ where: selectWhere }));
  const select = vi.fn(() => ({ from }));

  const returning = vi.fn().mockResolvedValue(updateRows);
  const updateWhere = vi.fn(() => ({ returning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const db = { select, update } as unknown as DB;

  return { db, select, update, set };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GruasService.solicitarGrua', () => {
  it('lanza INFRACCION_NOT_FOUND cuando el id no es un UUID válido (sin tocar la BD)', async () => {
    const { db, select } = createDbMock({ selectRows: [] });
    const service = new GruasService({ db });

    const error = await service
      .solicitarGrua('no-es-uuid', randomUUID())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('INFRACCION_NOT_FOUND');
    expect(select).not.toHaveBeenCalled();
  });

  it('lanza INFRACCION_NOT_FOUND cuando la infracción no pertenece al oficial', async () => {
    const { db } = createDbMock({ selectRows: [] });
    const service = new GruasService({ db });

    const error = await service
      .solicitarGrua(randomUUID(), randomUUID())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('INFRACCION_NOT_FOUND');
  });

  it("lanza INVALID_STATUS cuando el estatus no es 'registrada'", async () => {
    const infraccion = buildInfraccion({ estatus: 'esperando_grua' });
    const { db, update } = createDbMock({ selectRows: [infraccion] });
    const service = new GruasService({ db });

    const error = await service
      .solicitarGrua(infraccion.id, infraccion.oficial_id)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('INVALID_STATUS');
    expect((error as GruasError).details).toMatchObject({
      estatus_actual: 'esperando_grua',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('happy path: asigna grúa, prioriza por tipo y transiciona a esperando_grua', async () => {
    // Math.random fijo en 0.5: seAsigna (0.5 >= 0.2) -> true;
    // tiempo = floor(0.5*15)+1 = 8; folio = floor(0.5*9000)+1000 = 5500.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    const infraccion = buildInfraccion({
      estatus: 'registrada',
      motivo: 'Vehículo en parquímetro sin pago',
    });
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'esperando_grua',
    });
    const { db, update, set } = createDbMock({
      selectRows: [infraccion],
      updateRows: [actualizada],
    });
    const service = new GruasService({ db });

    const result = await service.solicitarGrua(
      infraccion.id,
      infraccion.oficial_id,
    );

    expect(result.logistica).toEqual({
      asignada: true,
      grua_id: 'GRU-5500',
      tiempo_llegada_mins: 8,
      prioridad_aplicada: 'P1 - Parquímetros',
    });
    expect(result.requiere_temporizador).toBe(false);
    expect(result.infraccion.estatus).toBe('esperando_grua');

    expect(update).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ estatus: 'esperando_grua' }),
    );
  });

  it('retraso: no asigna grúa (>15 min), no actualiza la BD y exige temporizador', async () => {
    // Math.random fijo en 0.1: seAsigna (0.1 >= 0.2) -> false;
    // tiempo = 15 + 1 + floor(0.1*45) = 20 (> SLA).
    vi.spyOn(Math, 'random').mockReturnValue(0.1);

    const infraccion = buildInfraccion({
      estatus: 'registrada',
      motivo: 'Cajón para residentes con permiso',
    });
    const { db, update } = createDbMock({ selectRows: [infraccion] });
    const service = new GruasService({ db });

    const result = await service.solicitarGrua(
      infraccion.id,
      infraccion.oficial_id,
    );

    expect(result.logistica.asignada).toBe(false);
    expect(result.logistica.grua_id).toBeUndefined();
    expect(result.logistica.tiempo_llegada_mins).toBeGreaterThan(15);
    expect(result.logistica.prioridad_aplicada).toBe(
      'P3 - Cajones para residentes con permiso',
    );
    expect(result.requiere_temporizador).toBe(true);
    expect(result.infraccion.estatus).toBe('registrada');
    expect(update).not.toHaveBeenCalled();
  });
});

interface TxDbMockOptions {
  infraccionRows: Array<Pick<Infraccion, 'id' | 'oficial_id'>> | Infraccion[];
  duplicadoRows?: Array<{ id: string }>;
  insertRows?: SolicitudGrua[];
  pendientesRows?: SolicitudGrua[];
}

/**
 * Doble de Drizzle para `crearSolicitudGrua`, que corre dentro de `transaction`.
 * El `tx` imita, EN ORDEN de uso por el servicio:
 *  1. select().from().where().limit()  -> infracción
 *  2. select().from().where().limit()  -> chequeo de duplicado
 *  3. insert().values().returning()    -> solicitud creada
 *  4. update().set().where()           -> transición de la infracción
 *  5. select().from().where()          -> pendientes de la cola (await directo)
 */
function createTxDbMock({
  infraccionRows,
  duplicadoRows = [],
  insertRows = [],
  pendientesRows = [],
}: TxDbMockOptions) {
  // `where()` de los selects: 1) infracción (limit), 2) duplicado (limit),
  // 3) pendientes (await directo, devuelve el arreglo tal cual).
  const whereReturns: unknown[] = [
    { limit: vi.fn().mockResolvedValue(infraccionRows) },
    { limit: vi.fn().mockResolvedValue(duplicadoRows) },
    pendientesRows,
  ];
  let whereCall = 0;
  const selectWhere = vi.fn(() => whereReturns[whereCall++]);
  const from = vi.fn(() => ({ where: selectWhere }));
  const select = vi.fn(() => ({ from }));

  const returning = vi.fn().mockResolvedValue(insertRows);
  const values = vi.fn(() => ({ returning }));
  const insert = vi.fn(() => ({ values }));

  const updateWhere = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const tx = { select, insert, update };
  const transaction = vi.fn(
    async (cb: (txArg: typeof tx) => Promise<unknown>) => cb(tx),
  );

  const db = { transaction } as unknown as DB;

  return { db, transaction, select, insert, values, update, set };
}

describe('GruasService.crearSolicitudGrua', () => {
  it('crea solicitud con prioridad ALTA para parquímetro y la deja de primera en la cola', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      prioridad: 1,
    });
    const { db, values } = createTxDbMock({
      infraccionRows: [infraccion],
      insertRows: [solicitud],
      pendientesRows: [solicitud],
    });
    const service = new GruasService({ db });

    const result = await service.crearSolicitudGrua(
      {
        infraccion_id: infraccion.id,
        latitud: '19.4326',
        longitud: '-99.1332',
        tipo_infraccion: 'Parquímetro vencido',
      },
      { id: oficialId, rol: 'transito' },
    );

    expect(result.prioridad_label).toBe('ALTA');
    expect(result.posicion_en_cola).toBe(1);
    expect(result.total_en_cola).toBe(1);
    expect(result.requiere_recordatorio).toBe(false);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        infraccion_id: infraccion.id,
        estatus: 'pendiente',
        prioridad: 1,
        recordatorio_activo: false,
      }),
    );
  });

  it('crea solicitud con prioridad NORMAL para un motivo ordinario', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      prioridad: 2,
    });
    const { db, values } = createTxDbMock({
      infraccionRows: [infraccion],
      insertRows: [solicitud],
      pendientesRows: [solicitud],
    });
    const service = new GruasService({ db });

    const result = await service.crearSolicitudGrua(
      {
        infraccion_id: infraccion.id,
        latitud: 19.4326,
        longitud: -99.1332,
        tipo_infraccion: 'Vehículo obstruyendo cochera',
      },
      { id: oficialId, rol: 'transito' },
    );

    expect(result.prioridad_label).toBe('NORMAL');
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ prioridad: 2 }),
    );
  });

  it('respeta FIFO: ante misma prioridad, la más antigua va primero', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });

    const antigua = buildSolicitud({
      prioridad: 1,
      created_at: new Date('2026-01-01T10:00:00.000Z'),
    });
    const media = buildSolicitud({
      prioridad: 1,
      created_at: new Date('2026-01-01T10:05:00.000Z'),
    });
    const nueva = buildSolicitud({
      infraccion_id: infraccion.id,
      prioridad: 1,
      created_at: new Date('2026-01-01T10:10:00.000Z'),
    });

    const { db } = createTxDbMock({
      infraccionRows: [infraccion],
      insertRows: [nueva],
      // Devueltas sin ordenar: el servicio debe ordenarlas por created_at.
      pendientesRows: [nueva, antigua, media],
    });
    const service = new GruasService({ db });

    const result = await service.crearSolicitudGrua(
      {
        infraccion_id: infraccion.id,
        latitud: '19.4',
        longitud: '-99.1',
        tipo_infraccion: 'Parquímetro',
      },
      { id: oficialId, rol: 'transito' },
    );

    expect(result.total_en_cola).toBe(3);
    // La nueva es la más reciente entre las de prioridad 1 -> última (posición 3).
    expect(result.posicion_en_cola).toBe(3);
  });

  it('bloquea con SOLICITUD_DUPLICADA si ya hay una solicitud activa', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const { db, insert } = createTxDbMock({
      infraccionRows: [infraccion],
      duplicadoRows: [{ id: randomUUID() }],
    });
    const service = new GruasService({ db });

    const error = await service
      .crearSolicitudGrua(
        {
          infraccion_id: infraccion.id,
          latitud: '19.4',
          longitud: '-99.1',
          tipo_infraccion: 'Parquímetro',
        },
        { id: oficialId, rol: 'transito' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('SOLICITUD_DUPLICADA');
    expect(insert).not.toHaveBeenCalled();
  });

  it('bloquea IDOR: un oficial de tránsito no puede solicitar para infracción ajena', async () => {
    const infraccionAjena = buildInfraccion({ oficial_id: randomUUID() });
    const { db, insert } = createTxDbMock({
      infraccionRows: [infraccionAjena],
    });
    const service = new GruasService({ db });

    const error = await service
      .crearSolicitudGrua(
        {
          infraccion_id: infraccionAjena.id,
          latitud: '19.4',
          longitud: '-99.1',
          tipo_infraccion: 'Parquímetro',
        },
        { id: randomUUID(), rol: 'transito' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('FORBIDDEN');
    expect(insert).not.toHaveBeenCalled();
  });

  it('permite a admin_scc solicitar aunque no sea el dueño de la infracción', async () => {
    const infraccion = buildInfraccion({ oficial_id: randomUUID() });
    const solicitud = buildSolicitud({ infraccion_id: infraccion.id });
    const { db, insert } = createTxDbMock({
      infraccionRows: [infraccion],
      insertRows: [solicitud],
      pendientesRows: [solicitud],
    });
    const service = new GruasService({ db });

    const result = await service.crearSolicitudGrua(
      {
        infraccion_id: infraccion.id,
        latitud: '19.4',
        longitud: '-99.1',
        tipo_infraccion: 'Vehículo mal estacionado',
      },
      { id: randomUUID(), rol: 'admin_scc' },
    );

    expect(result.solicitud).toBe(solicitud);
    expect(result.prioridad_label).toBe('NORMAL');
    expect(insert).toHaveBeenCalledTimes(1);
  });
});

interface Hu004DbMockOptions {
  solicitudRows: SolicitudGrua[];
  infraccionRows: Infraccion[];
  updateRows?: SolicitudGrua[];
}

/**
 * Doble de Drizzle para HU004: dos selects encadenados (solicitud, infracción)
 * y un update opcional con returning.
 */
function createHu004DbMock({
  solicitudRows,
  infraccionRows,
  updateRows = [],
}: Hu004DbMockOptions) {
  const whereReturns: unknown[] = [
    { limit: vi.fn().mockResolvedValue(solicitudRows) },
    { limit: vi.fn().mockResolvedValue(infraccionRows) },
  ];
  let whereCall = 0;
  const selectWhere = vi.fn(() => whereReturns[whereCall++]);
  const from = vi.fn(() => ({ where: selectWhere }));
  const select = vi.fn(() => ({ from }));

  const returning = vi.fn().mockResolvedValue(updateRows);
  const updateWhere = vi.fn(() => ({ returning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const db = { select, update } as unknown as DB;

  return { db, select, update, set, returning };
}

describe('GruasService.obtenerEstadoSolicitudGrua (HU004)', () => {
  const baseCreatedAt = new Date('2026-01-01T00:00:00.000Z');

  it('antes de 15 min: recordatorio no disponible y estatus pendiente', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const { db, update } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T00:07:00.000Z'),
      minutosEsperaRecordatorio: 15,
    });

    const result = await service.obtenerEstadoSolicitudGrua(solicitud.id, {
      id: oficialId,
      rol: 'transito',
    });

    expect(result.seguimiento.estatus_operativo).toBe('pendiente');
    expect(result.seguimiento.minutos_transcurridos).toBe(7);
    expect(result.recordatorio.disponible).toBe(false);
    expect(result.recordatorio.disponible_en_minutos).toBeGreaterThan(0);
    expect(result.recordatorio.vencido).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('después de 15 min: transiciona a retrasada y recordatorio disponible', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const retrasada = buildSolicitud({
      ...solicitud,
      estatus: 'retrasada',
      updated_at: new Date('2026-01-01T00:16:00.000Z'),
    });
    const { db, update, set } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
      updateRows: [retrasada],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T00:16:00.000Z'),
      minutosEsperaRecordatorio: 15,
    });

    const result = await service.obtenerEstadoSolicitudGrua(solicitud.id, {
      id: oficialId,
      rol: 'transito',
    });

    expect(result.seguimiento.estatus_operativo).toBe('retrasada');
    expect(result.seguimiento.minutos_transcurridos).toBe(16);
    expect(result.recordatorio.disponible).toBe(true);
    expect(result.solicitud.estatus).toBe('retrasada');
    expect(update).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ estatus: 'retrasada' }),
    );
  });

  it('con recordatorio vencido: marca vencido=true', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const inicio = new Date('2026-01-01T00:00:00.000Z');
    const fin = new Date('2026-01-01T02:00:00.000Z');
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      estatus: 'retrasada',
      recordatorio_activo: true,
      recordatorio_inicio_at: inicio,
      recordatorio_fin_at: fin,
      created_at: baseCreatedAt,
    });
    const { db } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T03:00:00.000Z'),
    });

    const result = await service.obtenerEstadoSolicitudGrua(solicitud.id, {
      id: oficialId,
      rol: 'transito',
    });

    expect(result.recordatorio.activo).toBe(true);
    expect(result.recordatorio.vencido).toBe(true);
  });

  it('bloquea IDOR: tránsito no puede consultar solicitud ajena', async () => {
    const infraccion = buildInfraccion({ oficial_id: randomUUID() });
    const solicitud = buildSolicitud({ infraccion_id: infraccion.id });
    const { db } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({ db });

    const error = await service
      .obtenerEstadoSolicitudGrua(solicitud.id, {
        id: randomUUID(),
        rol: 'transito',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('FORBIDDEN');
  });

  it('permite a admin_scc consultar aunque no sea dueño', async () => {
    const infraccion = buildInfraccion({ oficial_id: randomUUID() });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const { db } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T00:05:00.000Z'),
    });

    const result = await service.obtenerEstadoSolicitudGrua(solicitud.id, {
      id: randomUUID(),
      rol: 'admin_scc',
    });

    expect(result.solicitud.id).toBe(solicitud.id);
    expect(result.infraccion.id).toBe(infraccion.id);
  });
});

describe('GruasService.activarRecordatorioGrua (HU004)', () => {
  const baseCreatedAt = new Date('2026-01-01T00:00:00.000Z');
  const nowAfter15 = new Date('2026-01-01T00:16:00.000Z');

  it('antes de 15 min: lanza RECORDATORIO_NO_DISPONIBLE', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const { db, update } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T00:07:00.000Z'),
      minutosEsperaRecordatorio: 15,
    });

    const error = await service
      .activarRecordatorioGrua(
        solicitud.id,
        { id: oficialId, rol: 'transito' },
        {},
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('RECORDATORIO_NO_DISPONIBLE');
    expect((error as GruasError).details).toMatchObject({
      disponible_en_minutos: expect.any(Number),
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('después de 15 min: activa recordatorio con duración de 120 min', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const activada = buildSolicitud({
      ...solicitud,
      estatus: 'retrasada',
      recordatorio_activo: true,
      recordatorio_inicio_at: nowAfter15,
      recordatorio_fin_at: new Date('2026-01-01T02:16:00.000Z'),
    });
    const { db, set } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
      updateRows: [activada],
    });
    const service = new GruasService({
      db,
      now: () => nowAfter15,
      minutosEsperaRecordatorio: 15,
      duracionRecordatorioMinutos: 120,
    });

    const result = await service.activarRecordatorioGrua(
      solicitud.id,
      { id: oficialId, rol: 'transito' },
      {},
    );

    expect(result.recordatorio_activo).toBe(true);
    expect(result.recordatorio_inicio_at).toEqual(nowAfter15);
    expect(result.recordatorio_fin_at).toEqual(
      new Date('2026-01-01T02:16:00.000Z'),
    );
    expect(result.duracion_minutos).toBe(120);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        recordatorio_activo: true,
        estatus: 'retrasada',
      }),
    );
  });

  it('si ya está activo: devuelve éxito idempotente sin actualizar', async () => {
    const oficialId = randomUUID();
    const infraccion = buildInfraccion({ oficial_id: oficialId });
    const inicio = new Date('2026-01-01T00:16:00.000Z');
    const fin = new Date('2026-01-01T02:16:00.000Z');
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      estatus: 'retrasada',
      recordatorio_activo: true,
      recordatorio_inicio_at: inicio,
      recordatorio_fin_at: fin,
      created_at: baseCreatedAt,
    });
    const { db, update } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => new Date('2026-01-01T01:00:00.000Z'),
    });

    const result = await service.activarRecordatorioGrua(
      solicitud.id,
      { id: oficialId, rol: 'transito' },
    );

    expect(result.recordatorio_activo).toBe(true);
    expect(result.recordatorio_inicio_at).toEqual(inicio);
    expect(result.recordatorio_fin_at).toEqual(fin);
    expect(update).not.toHaveBeenCalled();
  });

  it('bloquea IDOR: tránsito no puede activar recordatorio ajeno', async () => {
    const infraccion = buildInfraccion({ oficial_id: randomUUID() });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      estatus: 'retrasada',
      created_at: baseCreatedAt,
    });
    const { db, update } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
    });
    const service = new GruasService({
      db,
      now: () => nowAfter15,
    });

    const error = await service
      .activarRecordatorioGrua(solicitud.id, {
        id: randomUUID(),
        rol: 'transito',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GruasError);
    expect((error as GruasError).code).toBe('FORBIDDEN');
    expect(update).not.toHaveBeenCalled();
  });

  it('permite a admin_scc activar aunque no sea dueño', async () => {
    const infraccion = buildInfraccion({ oficial_id: randomUUID() });
    const solicitud = buildSolicitud({
      infraccion_id: infraccion.id,
      created_at: baseCreatedAt,
    });
    const activada = buildSolicitud({
      ...solicitud,
      estatus: 'retrasada',
      recordatorio_activo: true,
      recordatorio_inicio_at: nowAfter15,
      recordatorio_fin_at: new Date('2026-01-01T02:16:00.000Z'),
    });
    const { db, update } = createHu004DbMock({
      solicitudRows: [solicitud],
      infraccionRows: [infraccion],
      updateRows: [activada],
    });
    const service = new GruasService({
      db,
      now: () => nowAfter15,
      duracionRecordatorioMinutos: 120,
    });

    const result = await service.activarRecordatorioGrua(solicitud.id, {
      id: randomUUID(),
      rol: 'admin_scc',
    });

    expect(result.recordatorio_activo).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
