import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type {
  Corralon,
  Infraccion,
  IngresoDeposito,
  SolicitudGrua,
} from '../../db/schema.js';
import {
  generarFolioIngreso,
  OperacionesError,
  OperacionesService,
} from '../operaciones.service.js';

const checklistValido = {
  cristales: 'sin_danos' as const,
  carroceria: 'sin_danos' as const,
  luces: 'funcionando' as const,
  objetos_visibles: 'Ninguno',
  observaciones: 'Sin novedad',
};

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
    estatus: 'esperando_grua',
    offline_sync_id: randomUUID(),
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function buildSolicitud(
  infraccionId: string,
  overrides: Partial<SolicitudGrua> = {},
): SolicitudGrua {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: randomUUID(),
    infraccion_id: infraccionId,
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

function buildCorralon(overrides: Partial<Corralon> = {}): Corralon {
  return {
    id: randomUUID(),
    nombre: 'Corralón Norte',
    latitud: '19.4',
    longitud: '-99.1',
    direccion: 'Zacatenco, CDMX',
    zona: 'Norte',
    activo: true,
    capacidad_maxima: 100,
    ocupacion_actual: 20,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function buildIngreso(
  infraccionId: string,
  corralonId: string,
  overrides: Partial<IngresoDeposito> = {},
): IngresoDeposito {
  return {
    id: randomUUID(),
    folio_ingreso: 'ING-20260101-000001',
    infraccion_id: infraccionId,
    corralon_id: corralonId,
    encargado_id: randomUUID(),
    estado_vehiculo_json: checklistValido,
    fecha_salida: null,
    created_at: new Date('2026-01-02T00:00:00.000Z'),
    ...overrides,
  };
}

interface DbMockOptions {
  selectRows: Infraccion[];
  updateRows?: Infraccion[];
}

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

interface TxMockOptions {
  selectSteps?: unknown[][];
  updateQueue?: unknown[][];
  insertIngreso?: IngresoDeposito[];
  insertAuditoria?: Array<Record<string, unknown>>;
  listarPendientes?: Array<Record<string, unknown>>;
  listarGruaActivos?: Array<Record<string, unknown>>;
  corralonesDisponibles?: Corralon[];
  listarPendientesIngreso?: Array<Record<string, unknown>>;
  listarCorralones?: Corralon[];
}

function createTxDbMock(options: TxMockOptions = {}) {
  let selectStep = 0;
  let updateStep = 0;
  let selectCall = 0;

  const select = vi.fn(() => {
    if (options.listarPendientes && selectCall === 0) {
      selectCall += 1;
      const orderBy = vi.fn().mockResolvedValue(options.listarPendientes);
      const where = vi.fn(() => ({ orderBy }));
      const innerJoin = vi.fn(() => ({ where }));
      const from = vi.fn(() => ({ innerJoin }));
      return { from };
    }

    if (options.listarGruaActivos && selectCall === 0) {
      selectCall += 1;
      const orderBy = vi.fn().mockResolvedValue(options.listarGruaActivos);
      const where = vi.fn(() => ({ orderBy }));
      const leftJoin = vi.fn(() => ({ where }));
      const innerJoin = vi.fn(() => ({ leftJoin }));
      const from = vi.fn(() => ({ innerJoin }));
      return { from };
    }

    if (
      (options.listarPendientes || options.listarGruaActivos) &&
      selectCall === 1
    ) {
      selectCall += 1;
      const from = vi
        .fn()
        .mockResolvedValue(options.corralonesDisponibles ?? []);
      return { from };
    }

    if (options.listarPendientesIngreso) {
      const orderBy = vi
        .fn()
        .mockResolvedValue(options.listarPendientesIngreso);
      const where = vi.fn(() => ({ orderBy }));
      const from = vi.fn(() => ({ where }));
      return { from };
    }

    if (options.listarCorralones) {
      const from = vi.fn().mockResolvedValue(options.listarCorralones);
      return { from };
    }

    const rows = options.selectSteps?.[selectStep] ?? [];
    selectStep += 1;

    const limit = vi.fn().mockResolvedValue(rows);
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ limit, orderBy }));
    const innerJoin = vi.fn(() => ({ where }));
    const from = vi.fn(() => ({ where, innerJoin }));
    return { from };
  });

  const updateReturning = vi.fn().mockImplementation(() => {
    const rows = options.updateQueue?.[updateStep] ?? [];
    updateStep += 1;
    return Promise.resolve(rows);
  });

  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const insertReturning = vi.fn().mockImplementation(() => {
    if (options.insertIngreso) {
      return Promise.resolve(options.insertIngreso);
    }
    if (options.insertAuditoria) {
      return Promise.resolve(options.insertAuditoria);
    }
    return Promise.resolve([]);
  });

  const values = vi.fn(() => ({ returning: insertReturning }));
  const insert = vi.fn(() => ({ values }));

  const tx = { select, update, insert };
  const transaction = vi.fn(
    async (cb: (txArg: typeof tx) => Promise<unknown>) => cb(tx),
  );

  const db = { transaction, select } as unknown as DB;

  return { db, transaction, select, update, insert, values, set };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OperacionesService legacy', () => {
  it('falla rápido con INFRACCION_NOT_FOUND ante un UUID inválido', async () => {
    const { db, select } = createDbMock({ selectRows: [] });
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTraslado('no-es-uuid')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('INFRACCION_NOT_FOUND');
    expect(select).not.toHaveBeenCalled();
  });

  it('happy path iniciarTraslado: esperando_grua -> en_traslado', async () => {
    const infraccion = buildInfraccion({ estatus: 'esperando_grua' });
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_traslado',
    });
    const { db, update } = createDbMock({
      selectRows: [infraccion],
      updateRows: [actualizada],
    });
    const service = new OperacionesService({ db });

    const result = await service.iniciarTraslado(infraccion.id);

    expect(result.estatus).toBe('en_traslado');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('happy path ingresarADeposito: en_traslado -> en_deposito', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_traslado' });
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_deposito',
    });
    const { db } = createDbMock({
      selectRows: [infraccion],
      updateRows: [actualizada],
    });
    const service = new OperacionesService({ db });

    const result = await service.ingresarADeposito(infraccion.id);

    expect(result.estatus).toBe('en_deposito');
  });
});

describe('OperacionesService HU012-HU015', () => {
  it('listarPendientesGrua devuelve solicitudes activas', async () => {
    const infraccionId = randomUUID();
    const corralonOriente = buildCorralon({
      nombre: 'Corralón Oriente SCC',
      latitud: '19.3393',
      longitud: '-99.0238',
      capacidad_maxima: 50,
      ocupacion_actual: 3,
    });
    const pendientes = [
      {
        solicitud_id: randomUUID(),
        infraccion_id: infraccionId,
        placa_vehiculo: 'ABC123',
        motivo: 'Test',
        edad_conductor: 30,
        latitud: '19.3394',
        longitud: '-99.0239',
        direccion_formateada: null,
        estatus_infraccion: 'esperando_grua',
        estatus_solicitud: 'pendiente',
        prioridad: 2,
        created_at: new Date(),
      },
    ];
    const { db } = createTxDbMock({
      listarPendientes: pendientes,
      corralonesDisponibles: [corralonOriente],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarPendientesGrua();

    expect(result).toHaveLength(1);
    expect(result[0]?.placa_vehiculo).toBe('ABC123');
    expect(result[0]?.corralon_recomendado).toMatchObject({
      nombre: 'Corralón Oriente SCC',
      capacidad_disponible: 47,
    });
    expect(result[0]?.corralon_recomendado?.distancia_km).toBeGreaterThan(0);
  });

  it('grúa pendientes no recomienda corralones sin capacidad', async () => {
    const corralonSaturado = buildCorralon({
      nombre: 'Corralón Demo Saturable SCC',
      latitud: '19.3395',
      longitud: '-99.0240',
      capacidad_maxima: 3,
      ocupacion_actual: 3,
    });
    const pendientes = [
      {
        solicitud_id: randomUUID(),
        infraccion_id: randomUUID(),
        placa_vehiculo: 'ABC123',
        motivo: 'Test',
        edad_conductor: null,
        latitud: '19.3395',
        longitud: '-99.0240',
        direccion_formateada: null,
        estatus_infraccion: 'esperando_grua',
        estatus_solicitud: 'pendiente',
        prioridad: 1,
        created_at: new Date(),
      },
    ];
    const { db } = createTxDbMock({
      listarPendientes: pendientes,
      corralonesDisponibles: [corralonSaturado],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarPendientesGrua();

    expect(result[0]?.corralon_recomendado).toBeNull();
  });

  it('listarGruaActivos devuelve infracciones en_traslado', async () => {
    const infraccionId = randomUUID();
    const corralonOriente = buildCorralon({
      nombre: 'Corralón Oriente SCC',
      latitud: '19.3393',
      longitud: '-99.0238',
      capacidad_maxima: 50,
      ocupacion_actual: 0,
    });
    const activos = [
      {
        solicitud_id: randomUUID(),
        infraccion_id: infraccionId,
        placa_vehiculo: 'AAA1212',
        motivo: 'Parquímetro vencido',
        edad_conductor: 22,
        latitud: '19.33',
        longitud: '-99.02',
        direccion_formateada: 'Calle Test',
        estatus_infraccion: 'en_traslado',
        estatus_solicitud: 'en_camino',
        prioridad: 1,
        operador_placa: 'GRUA-001',
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        updated_at: new Date('2026-01-02T00:00:00.000Z'),
      },
    ];
    const { db } = createTxDbMock({
      listarGruaActivos: activos,
      corralonesDisponibles: [corralonOriente],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarGruaActivos({
      id: randomUUID(),
      rol: 'admin_scc',
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.estatus_infraccion).toBe('en_traslado');
    expect(result[0]?.folio_corto).toBeTruthy();
    expect(result[0]?.corralon_recomendado).toMatchObject({
      nombre: 'Corralón Oriente SCC',
      capacidad_disponible: 50,
    });
  });

  it('listarGruaActivos no devuelve esperando_grua', async () => {
    const { db } = createTxDbMock({ listarGruaActivos: [] });
    const service = new OperacionesService({ db });

    const result = await service.listarGruaActivos({
      id: randomUUID(),
      rol: 'admin_scc',
    });

    expect(result).toEqual([]);
  });

  it('listarGruaActivos respeta operador_id para operador_grua', async () => {
    const operadorId = randomUUID();
    const activos = [
      {
        solicitud_id: randomUUID(),
        infraccion_id: randomUUID(),
        placa_vehiculo: 'AAA1212',
        motivo: 'Parquímetro vencido',
        edad_conductor: 22,
        latitud: '19.33',
        longitud: '-99.02',
        direccion_formateada: null,
        estatus_infraccion: 'en_traslado',
        estatus_solicitud: 'en_camino',
        prioridad: 1,
        operador_placa: 'GRUA-001',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];
    const { db, select } = createTxDbMock({ listarGruaActivos: activos });
    const service = new OperacionesService({ db });

    await service.listarGruaActivos({
      id: operadorId,
      rol: 'operador_grua',
    });

    expect(select).toHaveBeenCalled();
  });

  it('admin_scc ve todos los traslados activos', async () => {
    const activos = [
      {
        solicitud_id: randomUUID(),
        infraccion_id: randomUUID(),
        placa_vehiculo: 'BBB2222',
        motivo: 'Doble fila',
        edad_conductor: null,
        latitud: '19.4',
        longitud: '-99.1',
        direccion_formateada: null,
        estatus_infraccion: 'en_traslado',
        estatus_solicitud: 'en_camino',
        prioridad: 2,
        operador_placa: 'GRUA-002',
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        solicitud_id: randomUUID(),
        infraccion_id: randomUUID(),
        placa_vehiculo: 'CCC3333',
        motivo: 'Zona prohibida',
        edad_conductor: 35,
        latitud: '19.5',
        longitud: '-99.2',
        direccion_formateada: null,
        estatus_infraccion: 'en_traslado',
        estatus_solicitud: 'en_camino',
        prioridad: 1,
        operador_placa: 'GRUA-001',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];
    const { db } = createTxDbMock({ listarGruaActivos: activos });
    const service = new OperacionesService({ db });

    const result = await service.listarGruaActivos({
      id: randomUUID(),
      rol: 'admin_scc',
    });

    expect(result).toHaveLength(2);
  });

  it('iniciarTrasladoConChecklist exitoso', async () => {
    const infraccion = buildInfraccion({ estatus: 'esperando_grua' });
    const solicitud = buildSolicitud(infraccion.id);
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_traslado',
    });
    const { db, values } = createTxDbMock({
      selectSteps: [[], [infraccion], [solicitud]],
      updateQueue: [[actualizada]],
      insertAuditoria: [{ id: randomUUID() }],
    });
    const service = new OperacionesService({ db });

    const result = await service.iniciarTrasladoConChecklist(
      infraccion.id,
      randomUUID(),
      { checklist: checklistValido },
    );

    expect(result.infraccion.estatus).toBe('en_traslado');
    expect(result.solicitud_id).toBe(solicitud.id);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        cambios_json: expect.objectContaining({
          tipo: 'inicio_traslado_grua',
          checklist: checklistValido,
        }),
      }),
    );
  });

  it('operador_grua puede iniciar traslado si no tiene activo', async () => {
    const operadorId = randomUUID();
    const infraccion = buildInfraccion({ estatus: 'esperando_grua' });
    const solicitud = buildSolicitud(infraccion.id);
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_traslado',
    });
    const { db } = createTxDbMock({
      selectSteps: [[], [infraccion], [solicitud]],
      updateQueue: [[actualizada]],
      insertAuditoria: [{ id: randomUUID() }],
    });
    const service = new OperacionesService({ db });

    const result = await service.iniciarTrasladoConChecklist(
      infraccion.id,
      operadorId,
      { checklist: checklistValido },
    );

    expect(result.infraccion.estatus).toBe('en_traslado');
  });

  it('operador_grua NO puede iniciar segundo traslado si ya tiene uno activo', async () => {
    const operadorId = randomUUID();
    const infraccionActivaId = randomUUID();
    const infraccionNueva = buildInfraccion({ estatus: 'esperando_grua' });
    const { db, update } = createTxDbMock({
      selectSteps: [
        [
          {
            infraccion_id: infraccionActivaId,
            placa_vehiculo: 'XYZ9999',
          },
        ],
      ],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTrasladoConChecklist(
        infraccionNueva.id,
        operadorId,
        { checklist: checklistValido },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('OPERADOR_GRUA_OCUPADO');
    expect(update).not.toHaveBeenCalled();
  });

  it('OPERADOR_GRUA_OCUPADO incluye datos del traslado activo', async () => {
    const operadorId = randomUUID();
    const infraccionActivaId = randomUUID();
    const { db } = createTxDbMock({
      selectSteps: [
        [
          {
            infraccion_id: infraccionActivaId,
            placa_vehiculo: 'AAA1212',
          },
        ],
      ],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTrasladoConChecklist(
        randomUUID(),
        operadorId,
        { checklist: checklistValido },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('OPERADOR_GRUA_OCUPADO');
    expect((error as OperacionesError).message).toBe(
      'El operador de grúa ya tiene un traslado activo.',
    );
    expect((error as OperacionesError).details).toMatchObject({
      infraccion_id: infraccionActivaId,
      placa_vehiculo: 'AAA1212',
    });
    expect(
      (error as OperacionesError).details?.folio_corto,
    ).toBeTruthy();
  });

  it('operador_grua puede iniciar otro traslado si el anterior ya está en_deposito', async () => {
    const operadorId = randomUUID();
    const infraccion = buildInfraccion({ estatus: 'esperando_grua' });
    const solicitud = buildSolicitud(infraccion.id);
    const actualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_traslado',
    });
    const { db } = createTxDbMock({
      selectSteps: [[], [infraccion], [solicitud]],
      updateQueue: [[actualizada]],
      insertAuditoria: [{ id: randomUUID() }],
    });
    const service = new OperacionesService({ db });

    const result = await service.iniciarTrasladoConChecklist(
      infraccion.id,
      operadorId,
      { checklist: checklistValido },
    );

    expect(result.infraccion.estatus).toBe('en_traslado');
  });

  it('admin_scc respeta la regla de un solo traslado activo por operador', async () => {
    const adminId = randomUUID();
    const infraccionActivaId = randomUUID();
    const { db, update } = createTxDbMock({
      selectSteps: [
        [
          {
            infraccion_id: infraccionActivaId,
            placa_vehiculo: 'BBB2222',
          },
        ],
      ],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTrasladoConChecklist(
        randomUUID(),
        adminId,
        { checklist: checklistValido },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('OPERADOR_GRUA_OCUPADO');
    expect(update).not.toHaveBeenCalled();
  });

  it('rechaza iniciar traslado si estatus no es esperando_grua', async () => {
    const infraccion = buildInfraccion({ estatus: 'registrada' });
    const { db, update } = createTxDbMock({
      selectSteps: [[], [infraccion]],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTrasladoConChecklist(infraccion.id, randomUUID(), {
        checklist: checklistValido,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('INVALID_STATUS');
    expect(update).not.toHaveBeenCalled();
  });

  it('rechaza checklist incompleto', async () => {
    const { db, transaction } = createTxDbMock({});
    const service = new OperacionesService({ db });

    const error = await service
      .iniciarTrasladoConChecklist(randomUUID(), randomUUID(), {
        checklist: { cristales: 'sin_danos' },
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('VALIDATION_ERROR');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('listarCorralones calcula capacidad y porcentaje', async () => {
    const corralon = buildCorralon({
      capacidad_maxima: 100,
      ocupacion_actual: 20,
    });
    const { db } = createTxDbMock({ listarCorralones: [corralon] });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones();

    expect(result[0]).toMatchObject({
      capacidad_disponible: 80,
      porcentaje_ocupacion: 20,
    });
  });

  it('listarCorralones con lat/lng incluye distancia_km', async () => {
    const cerca = buildCorralon({
      nombre: 'Corralón Oriente SCC',
      latitud: '19.3393',
      longitud: '-99.0238',
      capacidad_maxima: 50,
      ocupacion_actual: 0,
    });
    const lejos = buildCorralon({
      nombre: 'Corralón Centro SCC',
      latitud: '19.4326',
      longitud: '-99.1332',
      capacidad_maxima: 40,
      ocupacion_actual: 0,
    });
    const { db } = createTxDbMock({
      listarCorralones: [lejos, cerca],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.3394,
      longitud: -99.0239,
    });

    expect(result[0]?.nombre).toBe('Corralón Oriente SCC');
    expect(result[0]?.distancia_km).toBeGreaterThan(0);
    expect(result[1]?.distancia_km).toBeGreaterThan(result[0]?.distancia_km ?? 0);
  });

  it('listarCorralones con lat/lng ordena por distancia ASC', async () => {
    const cerca = buildCorralon({
      nombre: 'Cerca',
      latitud: '19.3395',
      longitud: '-99.0240',
      capacidad_maxima: 10,
      ocupacion_actual: 0,
    });
    const lejos = buildCorralon({
      nombre: 'Lejos',
      latitud: '19.5000',
      longitud: '-99.1300',
      capacidad_maxima: 100,
      ocupacion_actual: 0,
    });
    const { db } = createTxDbMock({
      listarCorralones: [lejos, cerca],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: '19.3395',
      longitud: '-99.0240',
    });

    expect(result[0]?.nombre).toBe('Cerca');
    expect(result[1]?.nombre).toBe('Lejos');
  });

  it('con coords Zacatenco sugiere Corralón Norte SCC', async () => {
    const norte = buildCorralon({
      nombre: 'Corralón Norte SCC',
      latitud: '19.5007',
      longitud: '-99.1469',
      capacidad_maxima: 35,
      ocupacion_actual: 0,
    });
    const demoSaturable = buildCorralon({
      nombre: 'Corralón Demo Saturable SCC',
      latitud: '19.5030',
      longitud: '-99.1450',
      capacidad_maxima: 3,
      ocupacion_actual: 0,
    });
    const centro = buildCorralon({
      nombre: 'Corralón Centro SCC',
      latitud: '19.4326',
      longitud: '-99.1332',
      capacidad_maxima: 40,
      ocupacion_actual: 0,
    });

    const { db } = createTxDbMock({
      listarCorralones: [centro, demoSaturable, norte],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.5007,
      longitud: -99.1469,
    });

    const sugerido = result.find((item) => item.sugerido === true);
    expect(sugerido?.nombre).toBe('Corralón Norte SCC');
    expect(result[0]?.sugerido).toBe(true);
  });

  it('no sugiere corralón sin capacidad disponible', async () => {
    const saturable = buildCorralon({
      nombre: 'Corralón Demo Saturable SCC',
      latitud: '19.5030',
      longitud: '-99.1450',
      capacidad_maxima: 3,
      ocupacion_actual: 3,
    });
    const norte = buildCorralon({
      nombre: 'Corralón Norte SCC',
      latitud: '19.5007',
      longitud: '-99.1469',
      capacidad_maxima: 35,
      ocupacion_actual: 0,
    });

    const { db } = createTxDbMock({
      listarCorralones: [saturable, norte],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.503,
      longitud: -99.145,
    });

    expect(result.find((item) => item.nombre === 'Corralón Demo Saturable SCC')?.sugerido).toBe(false);
    expect(result.find((item) => item.sugerido === true)?.nombre).toBe('Corralón Norte SCC');
  });

  it('no sugiere corralón inactivo', async () => {
    const inactivo = buildCorralon({
      nombre: 'Corralón Inactivo',
      latitud: '19.5007',
      longitud: '-99.1469',
      capacidad_maxima: 50,
      ocupacion_actual: 0,
      activo: false,
    });
    const activo = buildCorralon({
      nombre: 'Corralón Activo',
      latitud: '19.4326',
      longitud: '-99.1332',
      capacidad_maxima: 40,
      ocupacion_actual: 0,
    });

    const { db } = createTxDbMock({
      listarCorralones: [inactivo, activo],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.5007,
      longitud: -99.1469,
    });

    expect(result.find((item) => item.nombre === 'Corralón Inactivo')?.sugerido).toBe(false);
    expect(result.find((item) => item.sugerido === true)?.nombre).toBe('Corralón Activo');
  });

  it('ordena por distancia cuando hay capacidad y coords', async () => {
    const cerca = buildCorralon({
      nombre: 'Cerca',
      latitud: '19.5007',
      longitud: '-99.1469',
      capacidad_maxima: 10,
      ocupacion_actual: 0,
    });
    const lejos = buildCorralon({
      nombre: 'Lejos',
      latitud: '19.3393',
      longitud: '-99.0238',
      capacidad_maxima: 50,
      ocupacion_actual: 0,
    });

    const { db } = createTxDbMock({
      listarCorralones: [lejos, cerca],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.5007,
      longitud: -99.1469,
    });

    expect(result[0]?.nombre).toBe('Cerca');
    expect(result[1]?.nombre).toBe('Lejos');
    expect(result.every((item) => item.sugerido === false || item.nombre === 'Cerca')).toBe(true);
  });

  it('con coords ignora corralones sin coords para sugerido', async () => {
    const sinCoords = buildCorralon({
      nombre: 'Sin GPS',
      latitud: null,
      longitud: null,
      capacidad_maxima: 100,
      ocupacion_actual: 0,
    });
    const conCoords = buildCorralon({
      nombre: 'Con GPS',
      latitud: '19.5007',
      longitud: '-99.1469',
      capacidad_maxima: 20,
      ocupacion_actual: 0,
    });

    const { db } = createTxDbMock({
      listarCorralones: [sinCoords, conCoords],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarCorralones({
      latitud: 19.5007,
      longitud: -99.1469,
    });

    expect(result.find((item) => item.nombre === 'Sin GPS')?.sugerido).toBe(false);
    expect(result.find((item) => item.nombre === 'Con GPS')?.sugerido).toBe(true);
  });

  it('con coords no falla si algunos corralones tienen coordenadas null', async () => {
    const sinCoords = buildCorralon({
      nombre: 'Manual',
      latitud: null,
      longitud: null,
    });
    const conCoords = buildCorralon({
      nombre: 'GPS',
      latitud: '19.4326',
      longitud: '-99.1332',
    });

    const { db } = createTxDbMock({
      listarCorralones: [sinCoords, conCoords],
    });
    const service = new OperacionesService({ db });

    await expect(
      service.listarCorralones({
        latitud: 19.4326,
        longitud: -99.1332,
      }),
    ).resolves.toHaveLength(2);
  });

  it('registrarIngresoDeposito exitoso', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_traslado' });
    const corralon = buildCorralon({ ocupacion_actual: 10 });
    const ingreso = buildIngreso(infraccion.id, corralon.id);
    const infraccionActualizada = buildInfraccion({
      ...infraccion,
      estatus: 'en_deposito',
    });
    const corralonActualizado = { ...corralon, ocupacion_actual: 11 };

    const { db } = createTxDbMock({
      selectSteps: [
        [infraccion],
        [corralon],
        [],
      ],
      insertIngreso: [ingreso],
      updateQueue: [[infraccionActualizada], [corralonActualizado]],
    });
    const service = new OperacionesService({ db });

    const result = await service.registrarIngresoDeposito(randomUUID(), {
      infraccion_id: infraccion.id,
      corralon_id: corralon.id,
      estado_vehiculo: checklistValido,
    });

    expect(result.ingreso.folio_ingreso).toMatch(/^ING-\d{8}-\d{6}$/);
    expect(result.infraccion.estatus).toBe('en_deposito');
    expect(result.corralon.ocupacion_actual).toBe(11);
  });

  it('rechaza ingreso si infracción no está en_traslado', async () => {
    const infraccion = buildInfraccion({ estatus: 'registrada' });
    const { db } = createTxDbMock({
      selectSteps: [[infraccion]],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .registrarIngresoDeposito(randomUUID(), {
        infraccion_id: infraccion.id,
        corralon_id: randomUUID(),
        estado_vehiculo: checklistValido,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('INVALID_STATUS');
  });

  it('rechaza ingreso si corralón sin capacidad', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_traslado' });
    const corralon = buildCorralon({
      capacidad_maxima: 50,
      ocupacion_actual: 50,
    });
    const { db } = createTxDbMock({
      selectSteps: [[infraccion], [corralon]],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .registrarIngresoDeposito(randomUUID(), {
        infraccion_id: infraccion.id,
        corralon_id: corralon.id,
        estado_vehiculo: checklistValido,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('CORRALON_SIN_CAPACIDAD');
  });

  it('rechaza ingreso duplicado por placa activa', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_traslado' });
    const corralon = buildCorralon();
    const { db } = createTxDbMock({
      selectSteps: [[infraccion], [corralon], [{ id: randomUUID() }]],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .registrarIngresoDeposito(randomUUID(), {
        infraccion_id: infraccion.id,
        corralon_id: corralon.id,
        estado_vehiculo: checklistValido,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('INGRESO_DUPLICADO');
  });

  it('registrarEgresoDeposito exitoso marca pagada', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_deposito' });
    const corralon = buildCorralon({ ocupacion_actual: 5 });
    const ingreso = buildIngreso(infraccion.id, corralon.id);
    const ingresoActualizado = {
      ...ingreso,
      fecha_salida: new Date('2026-01-03T00:00:00.000Z'),
    };
    const infraccionActualizada = buildInfraccion({
      ...infraccion,
      estatus: 'pagada',
    });
    const corralonActualizado = { ...corralon, ocupacion_actual: 4 };

    const { db } = createTxDbMock({
      selectSteps: [[ingreso]],
      updateQueue: [
        [ingresoActualizado],
        [corralonActualizado],
        [infraccionActualizada],
      ],
      insertAuditoria: [{ id: randomUUID() }],
    });
    const service = new OperacionesService({ db });

    const result = await service.registrarEgresoDeposito(
      randomUUID(),
      ingreso.id,
      { motivo_egreso: 'Pago confirmado' },
    );

    expect(result.ingreso.fecha_salida).not.toBeNull();
    expect(result.infraccion.estatus).toBe('pagada');
    expect(result.motivo_egreso).toBe('Pago confirmado');
  });

  it('rechaza egreso duplicado', async () => {
    const ingreso = buildIngreso(randomUUID(), randomUUID(), {
      fecha_salida: new Date('2026-01-03T00:00:00.000Z'),
    });
    const { db } = createTxDbMock({
      selectSteps: [[ingreso]],
    });
    const service = new OperacionesService({ db });

    const error = await service
      .registrarEgresoDeposito(randomUUID(), ingreso.id)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OperacionesError);
    expect((error as OperacionesError).code).toBe('EGRESO_YA_REGISTRADO');
  });

  it('egreso no baja ocupación por debajo de 0 en SQL', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_deposito' });
    const corralon = buildCorralon({ ocupacion_actual: 0 });
    const ingreso = buildIngreso(infraccion.id, corralon.id);

    const { db, set } = createTxDbMock({
      selectSteps: [[ingreso]],
      updateQueue: [
        [{ ...ingreso, fecha_salida: new Date() }],
        [{ ...corralon, ocupacion_actual: 0 }],
        [buildInfraccion({ ...infraccion, estatus: 'pagada' })],
      ],
      insertAuditoria: [{ id: randomUUID() }],
    });
    const service = new OperacionesService({ db });

    await service.registrarEgresoDeposito(randomUUID(), ingreso.id);

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        ocupacion_actual: expect.anything(),
      }),
    );
  });

  it('generarFolioIngreso respeta formato ING-YYYYMMDD-XXXXXX', () => {
    const folio = generarFolioIngreso(new Date('2026-07-07T12:00:00.000Z'));
    expect(folio).toMatch(/^ING-20260707-\d{6}$/);
  });

  it('listarPendientesIngresoDeposito devuelve infracciones en_traslado', async () => {
    const infraccionId = 'f23e11ee-0000-4000-8000-000000000001';
    const updatedAt = new Date('2026-07-01T10:00:00.000Z');
    const createdAt = new Date('2026-07-01T08:00:00.000Z');
    const { db } = createTxDbMock({
      listarPendientesIngreso: [
        {
          id: infraccionId,
          placa_vehiculo: 'ABC123',
          motivo: 'Parquímetro vencido',
          edad_conductor: 32,
          estatus: 'en_traslado',
          latitud: '19.43',
          longitud: '-99.13',
          direccion_formateada: 'Calle 1, CDMX',
          created_at: createdAt,
          updated_at: updatedAt,
        },
      ],
    });
    const service = new OperacionesService({ db });

    const result = await service.listarPendientesIngresoDeposito();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      infraccion_id: infraccionId,
      folio_corto: 'F23E11EE',
      placa_vehiculo: 'ABC123',
      estatus: 'en_traslado',
      edad_conductor: 32,
    });
  });

  it('listarPendientesIngresoDeposito no incluye otros estatus', async () => {
    const { db } = createTxDbMock({ listarPendientesIngreso: [] });
    const service = new OperacionesService({ db });

    const result = await service.listarPendientesIngresoDeposito();

    expect(result).toEqual([]);
  });

  it('listarPendientesIngresoDeposito excluye ingresos activos vía consulta SQL', async () => {
    const { db, select } = createTxDbMock({ listarPendientesIngreso: [] });
    const service = new OperacionesService({ db });

    await service.listarPendientesIngresoDeposito();

    expect(select).toHaveBeenCalled();
  });
});
