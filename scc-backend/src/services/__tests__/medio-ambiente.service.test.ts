import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { SolicitudApoyo } from '../../db/schema.js';
import {
  MedioAmbienteError,
  MedioAmbienteService,
} from '../medio-ambiente.service.js';

function buildSolicitud(
  overrides: Partial<SolicitudApoyo> = {},
): SolicitudApoyo {
  return {
    id: randomUUID(),
    oficial_solicitante_id: randomUUID(),
    oficial_asignado_id: null,
    latitud: '19.4326',
    longitud: '-99.1332',
    estatus: 'pendiente',
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

interface DbMockOptions {
  selectSteps?: unknown[][];
  insertRows?: SolicitudApoyo[];
  updateRows?: SolicitudApoyo[];
  countTotal?: number;
  listRows?: Array<Record<string, unknown>>;
}

function createDbMock(options: DbMockOptions = {}) {
  let selectStep = 0;
  let updateStep = 0;

  const select = vi.fn(() => {
    if (options.listRows) {
      const offset = vi.fn().mockResolvedValue(options.listRows);
      const limit = vi.fn(() => ({ offset }));
      const orderBy = vi.fn(() => ({ limit }));
      const where = vi.fn(() => ({ orderBy }));
      const leftJoin = vi.fn(() => ({ leftJoin, where }));
      const from = vi.fn(() => ({ leftJoin, where }));
      return { from };
    }

    const rows = options.selectSteps?.[selectStep] ?? [];
    selectStep += 1;

    const limit = vi.fn().mockResolvedValue(rows);
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    return { from };
  });

  const countWhere = vi
    .fn()
    .mockResolvedValue([{ total: options.countTotal ?? 0 }]);
  const countFrom = vi.fn(() => ({ where: countWhere }));

  const originalSelect = select;
  const selectWithCount = vi.fn((arg?: unknown) => {
    if (arg && typeof arg === 'object' && 'total' in (arg as object)) {
      return { from: countFrom };
    }
    return originalSelect();
  });

  const updateReturning = vi.fn().mockImplementation(() => {
    if (!options.updateRows || options.updateRows.length === 0) {
      return Promise.resolve([]);
    }

    const first = options.updateRows[0];
    if (first && typeof first === 'object' && 'id' in first) {
      return Promise.resolve(options.updateRows as SolicitudApoyo[]);
    }

    const rows = (options.updateRows as unknown as SolicitudApoyo[][])[updateStep] ?? [];
    updateStep += 1;
    return Promise.resolve(rows);
  });
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const insertReturning = vi
    .fn()
    .mockResolvedValue(options.insertRows ?? []);
  const values = vi.fn(() => ({ returning: insertReturning }));
  const insert = vi.fn(() => ({ values }));

  const db = {
    select: selectWithCount,
    insert,
    update,
  } as unknown as DB;

  return { db, select: selectWithCount, insert, update, set, values };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MedioAmbienteService.crearSolicitudApoyo', () => {
  it('crea solicitud válida para oficial de medio ambiente', async () => {
    const solicitanteId = randomUUID();
    const insertada = buildSolicitud({
      oficial_solicitante_id: solicitanteId,
    });
    const { db } = createDbMock({ insertRows: [insertada] });
    const service = new MedioAmbienteService({ db });

    const result = await service.crearSolicitudApoyo(
      { id: solicitanteId, rol: 'medio_ambiente' },
      { latitud: 19.4326, longitud: -99.1332 },
    );

    expect(result.solicitud.estatus).toBe('pendiente');
    expect(result.mensaje_confirmacion).toContain('espera de asignación');
  });

  it('rechaza payload inválido', async () => {
    const { db } = createDbMock();
    const service = new MedioAmbienteService({ db });

    const error = await service
      .crearSolicitudApoyo(
        { id: randomUUID(), rol: 'medio_ambiente' },
        { latitud: 120, longitud: -99.1332 },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza rol distinto a medio_ambiente', async () => {
    const { db } = createDbMock();
    const service = new MedioAmbienteService({ db });

    const error = await service
      .crearSolicitudApoyo(
        { id: randomUUID(), rol: 'transito' },
        { latitud: 19.4, longitud: -99.1 },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('FORBIDDEN');
  });
});

describe('MedioAmbienteService.listarSolicitudesApoyo', () => {
  it('lista solicitudes pendientes para tránsito', async () => {
    const fila = {
      id: randomUUID(),
      oficial_solicitante_id: randomUUID(),
      oficial_solicitante_placa: 'AMB-001',
      oficial_asignado_id: null,
      oficial_asignado_placa: null,
      latitud: '19.4326',
      longitud: '-99.1332',
      estatus: 'pendiente',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    };
    const { db } = createDbMock({
      listRows: [fila],
      countTotal: 1,
    });
    const service = new MedioAmbienteService({ db });

    const result = await service.listarSolicitudesApoyo(
      { id: randomUUID(), rol: 'transito' },
      { estatus: 'pendiente', page: 1, limit: 10 },
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.estatus).toBe('pendiente');
    expect(result.pagination.total).toBe(1);
  });

  it('rechaza query inválida', async () => {
    const { db } = createDbMock();
    const service = new MedioAmbienteService({ db });

    const error = await service
      .listarSolicitudesApoyo(
        { id: randomUUID(), rol: 'admin_scc' },
        { page: 0 },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('VALIDATION_ERROR');
  });

  it('medio_ambiente lista sus solicitudes completadas', async () => {
    const medioId = randomUUID();
    const fila = {
      id: randomUUID(),
      oficial_solicitante_id: medioId,
      oficial_solicitante_placa: 'AMB-001',
      oficial_asignado_id: randomUUID(),
      oficial_asignado_placa: 'TRANS-001',
      latitud: '19.4326',
      longitud: '-99.1332',
      estatus: 'completada',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    };
    const { db } = createDbMock({
      listRows: [fila],
      countTotal: 1,
    });
    const service = new MedioAmbienteService({ db });

    const result = await service.listarSolicitudesApoyo(
      { id: medioId, rol: 'medio_ambiente' },
      { estatus: 'completada', page: 1, limit: 10 },
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.estatus).toBe('completada');
  });

  it('transito puede listar en_camino si query estatus=en_camino', async () => {
    const fila = {
      id: randomUUID(),
      oficial_solicitante_id: randomUUID(),
      oficial_solicitante_placa: 'AMB-001',
      oficial_asignado_id: randomUUID(),
      oficial_asignado_placa: 'TRANS-001',
      latitud: '19.4326',
      longitud: '-99.1332',
      estatus: 'en_camino',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    };
    const { db } = createDbMock({
      listRows: [fila],
      countTotal: 1,
    });
    const service = new MedioAmbienteService({ db });

    const result = await service.listarSolicitudesApoyo(
      { id: randomUUID(), rol: 'transito' },
      { estatus: 'en_camino', page: 1, limit: 10 },
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.estatus).toBe('en_camino');
  });
});

describe('MedioAmbienteService.atenderSolicitudApoyo', () => {
  it('atender solicitud pendiente con rol transito', async () => {
    const transitoId = randomUUID();
    const solicitud = buildSolicitud({ estatus: 'pendiente' });
    const actualizada = buildSolicitud({
      ...solicitud,
      estatus: 'en_camino',
      oficial_asignado_id: transitoId,
    });

    const { db } = createDbMock({
      selectSteps: [
        [solicitud],
        [{ placa_empleado: 'AMB-001' }],
      ],
      updateRows: [actualizada],
    });
    const service = new MedioAmbienteService({ db });

    const result = await service.atenderSolicitudApoyo(solicitud.id, {
      id: transitoId,
      rol: 'transito',
    });

    expect(result.solicitud.estatus).toBe('en_camino');
    expect(result.ruta.destino_latitud).toBe('19.4326');
    expect(result.notificacion.tipo).toBe('web');
  });

  it('rechaza atender solicitud no pendiente', async () => {
    const solicitud = buildSolicitud({ estatus: 'en_camino' });
    const { db } = createDbMock({ selectSteps: [[solicitud]] });
    const service = new MedioAmbienteService({ db });

    const error = await service
      .atenderSolicitudApoyo(solicitud.id, {
        id: randomUUID(),
        rol: 'transito',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('INVALID_STATUS');
  });

  it('retorna not found con id inválido', async () => {
    const { db } = createDbMock();
    const service = new MedioAmbienteService({ db });

    const error = await service
      .atenderSolicitudApoyo('no-es-uuid', {
        id: randomUUID(),
        rol: 'transito',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('SOLICITUD_NOT_FOUND');
  });
});

describe('MedioAmbienteService.actualizarEstatusSolicitudApoyo', () => {
  it('permite transición válida en_camino -> completada', async () => {
    const medioId = randomUUID();
    const transitoId = randomUUID();
    const solicitud = buildSolicitud({
      oficial_solicitante_id: medioId,
      oficial_asignado_id: transitoId,
      estatus: 'en_camino',
    });
    const actualizada = buildSolicitud({
      ...solicitud,
      estatus: 'completada',
    });

    const { db } = createDbMock({
      selectSteps: [
        [solicitud],
        [{ placa_empleado: 'AMB-001' }],
        [{ placa_empleado: 'TRANS-001' }],
      ],
      updateRows: [actualizada],
    });
    const service = new MedioAmbienteService({ db });

    const result = await service.actualizarEstatusSolicitudApoyo(
      solicitud.id,
      { id: transitoId, rol: 'transito' },
      { estatus: 'completada' },
    );

    expect(result.solicitud.estatus).toBe('completada');
  });

  it('rechaza transición inválida pendiente -> completada', async () => {
    const solicitud = buildSolicitud({ estatus: 'pendiente' });
    const { db } = createDbMock({ selectSteps: [[solicitud]] });
    const service = new MedioAmbienteService({ db });

    const error = await service
      .actualizarEstatusSolicitudApoyo(
        solicitud.id,
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'completada' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('INVALID_STATUS');
  });

  it('rechaza solicitud inexistente', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new MedioAmbienteService({ db });

    const error = await service
      .actualizarEstatusSolicitudApoyo(
        randomUUID(),
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'en_camino' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MedioAmbienteError);
    expect((error as MedioAmbienteError).code).toBe('SOLICITUD_NOT_FOUND');
  });
});
