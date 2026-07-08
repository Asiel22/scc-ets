import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { Queja } from '../../db/schema.js';
import {
  QuejasError,
  QuejasService,
  normalizarReferenciaInfraccion,
} from '../quejas.service.js';
import { construirFolioCorto } from '../../utils/evidencias-zip-reports.js';

const MOTIVO_VALIDO =
  'Me retiraron pertenencias del vehículo durante el proceso de revisión.';

const RESPUESTA_ADMIN_VALIDA =
  'Se revisó el caso y se determinó que el procedimiento fue correcto.';

function buildQueja(overrides: Partial<Queja> = {}): Queja {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const infraccionId =
    overrides.infraccion_id ??
    (overrides.tipo === 'general' ? null : randomUUID());

  return {
    id: randomUUID(),
    tipo: overrides.tipo ?? 'infraccion',
    infraccion_id: infraccionId,
    placa_vehiculo: overrides.placa_vehiculo ?? null,
    motivo_queja: MOTIVO_VALIDO,
    respuesta_admin: overrides.respuesta_admin ?? null,
    estatus: 'recibida',
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

interface DbMockOptions {
  selectSteps?: unknown[][];
  insertRows?: Queja[];
  updateRows?: Queja[];
  countTotal?: number;
  listRows?: Array<{ queja: Queja; infraccion_placa: string | null }>;
}

function createDbMock(options: DbMockOptions = {}) {
  let selectStep = 0;
  let updateStep = 0;

  const select = vi.fn(() => {
    const resolveRows = () => {
      if (options.listRows) {
        return options.listRows;
      }
      const rows = options.selectSteps?.[selectStep] ?? [];
      selectStep += 1;
      return rows;
    };

    const buildWhereResult = () => {
      const rows = resolveRows();
      return {
        limit: vi.fn().mockResolvedValue(rows),
        then(
          onFulfilled: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) {
          return Promise.resolve(rows).then(onFulfilled, onRejected);
        },
      };
    };

    const where = vi.fn(() => buildWhereResult());
    const leftJoin = vi.fn(() => ({
      where: vi.fn(() => ({
        orderBy: vi.fn(() => ({
          limit: vi.fn(() => ({
            offset: vi.fn().mockResolvedValue(options.listRows ?? []),
          })),
        })),
        limit: vi.fn().mockResolvedValue(resolveRows()),
      })),
    }));
    const from = vi.fn(() => ({ where, leftJoin }));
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
      return Promise.resolve(options.updateRows as Queja[]);
    }

    const rows = (options.updateRows as unknown as Queja[][])[updateStep] ?? [];
    updateStep += 1;
    return Promise.resolve(rows);
  });
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const insertReturning = vi.fn().mockResolvedValue(options.insertRows ?? []);
  const values = vi.fn(() => ({ returning: insertReturning }));
  const insert = vi.fn(() => ({ values }));

  const db = {
    select: selectWithCount,
    insert,
    update,
  } as unknown as DB;

  return { db };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('normalizarReferenciaInfraccion', () => {
  it('normaliza folio corto con y sin #', () => {
    expect(normalizarReferenciaInfraccion('#173AC5FB')).toBe('173AC5FB');
    expect(normalizarReferenciaInfraccion('173ac5fb')).toBe('173AC5FB');
  });

  it('preserva UUID en minúsculas', () => {
    const uuid = '173ac5fb-1234-5678-9abc-def012345678';
    expect(normalizarReferenciaInfraccion(uuid)).toBe(uuid);
  });
});

describe('QuejasService.crearQueja', () => {
  it('1. crea queja vinculada con UUID completo', async () => {
    const infraccionId = '173ac5fb-1234-5678-9abc-def012345678';
    const queja = buildQueja({ infraccion_id: infraccionId, tipo: 'infraccion' });
    const { db } = createDbMock({
      selectSteps: [[{ id: infraccionId, placa_vehiculo: 'ASEL22' }]],
      insertRows: [queja],
    });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'infraccion',
      referencia_infraccion: infraccionId,
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.tipo).toBe('infraccion');
    expect(result.infraccion_id).toBe(infraccionId);
    expect(result.folio_infraccion).toBe(construirFolioCorto(infraccionId));
    expect(result.estatus).toBe('recibida');
    expect(result.placa_vehiculo).toBe('ASEL22');
  });

  it('2. crea queja vinculada con folio corto sin #', async () => {
    const infraccionId = '173ac5fb-aaaa-bbbb-cccc-dddddddddddd';
    const queja = buildQueja({ infraccion_id: infraccionId, tipo: 'infraccion' });
    const { db } = createDbMock({
      selectSteps: [[{ id: infraccionId, placa_vehiculo: 'ASEL22' }]],
      insertRows: [queja],
    });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'infraccion',
      referencia_infraccion: '173AC5FB',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.folio_infraccion).toBe('173AC5FB');
    expect(result.infraccion_id).toBe(infraccionId);
  });

  it('3. crea queja vinculada con folio corto con #', async () => {
    const infraccionId = '173ac5fb-aaaa-bbbb-cccc-dddddddddddd';
    const queja = buildQueja({ infraccion_id: infraccionId, tipo: 'infraccion' });
    const { db } = createDbMock({
      selectSteps: [[{ id: infraccionId, placa_vehiculo: 'ASEL22' }]],
      insertRows: [queja],
    });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'infraccion',
      referencia_infraccion: '#173AC5FB',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.folio_infraccion).toBe('173AC5FB');
  });

  it('4. normaliza placa al validar contra infracción', async () => {
    const infraccionId = randomUUID();
    const queja = buildQueja({ infraccion_id: infraccionId, tipo: 'infraccion' });
    const { db } = createDbMock({
      selectSteps: [[{ id: infraccionId, placa_vehiculo: 'ASEL22' }]],
      insertRows: [queja],
    });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'infraccion',
      referencia_infraccion: infraccionId,
      placa_vehiculo: 'as-el 22',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.placa_vehiculo).toBe('ASEL22');
  });

  it('5. rechaza placa que no coincide con la infracción', async () => {
    const infraccionId = randomUUID();
    const { db } = createDbMock({
      selectSteps: [[{ id: infraccionId, placa_vehiculo: 'ASEL22' }]],
    });
    const service = new QuejasService({ db });

    const error = await service
      .crearQueja({
        tipo: 'infraccion',
        referencia_infraccion: infraccionId,
        placa_vehiculo: 'XYZ9999',
        motivo_queja: MOTIVO_VALIDO,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('PLACA_NO_COINCIDE');
  });

  it('6. crea queja general sin infraccion_id', async () => {
    const queja = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      placa_vehiculo: null,
    });
    const { db } = createDbMock({ insertRows: [queja] });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'general',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.tipo).toBe('general');
    expect(result.infraccion_id).toBeNull();
    expect(result.folio_infraccion).toBeNull();
    expect(result.placa_vehiculo).toBeNull();
  });

  it('7. crea queja general con placa opcional normalizada', async () => {
    const queja = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      placa_vehiculo: 'ASEL22',
    });
    const { db } = createDbMock({ insertRows: [queja] });
    const service = new QuejasService({ db });

    const result = await service.crearQueja({
      tipo: 'general',
      placa_vehiculo: 'as el-22',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.tipo).toBe('general');
    expect(result.placa_vehiculo).toBe('ASEL22');
  });

  it('8. rechaza motivo corto', async () => {
    const { db } = createDbMock();
    const service = new QuejasService({ db });

    const error = await service
      .crearQueja({
        tipo: 'general',
        motivo_queja: 'motivo muy corto',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza infracción inexistente', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new QuejasService({ db });

    const error = await service
      .crearQueja({
        tipo: 'infraccion',
        referencia_infraccion: randomUUID(),
        motivo_queja: MOTIVO_VALIDO,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('INFRACCION_NOT_FOUND');
  });

  it('rechaza folio ambiguo sin placa', async () => {
    const { db } = createDbMock({
      selectSteps: [
        [
          { id: randomUUID(), placa_vehiculo: 'ASEL22' },
          { id: randomUUID(), placa_vehiculo: 'XYZ9999' },
        ],
      ],
    });
    const service = new QuejasService({ db });

    const error = await service
      .crearQueja({
        tipo: 'infraccion',
        referencia_infraccion: '173AC5FB',
        motivo_queja: MOTIVO_VALIDO,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('FOLIO_AMBIGUO');
  });
});

describe('QuejasService.obtenerQueja', () => {
  it('9. GET público devuelve tipo y folio_infraccion', async () => {
    const infraccionId = '173ac5fb-1234-5678-9abc-def012345678';
    const queja = buildQueja({ infraccion_id: infraccionId, tipo: 'infraccion' });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: 'ASEL22' }]],
    });
    const service = new QuejasService({ db });

    const result = await service.obtenerQueja(queja.id);

    expect(result.tipo).toBe('infraccion');
    expect(result.folio_infraccion).toBe('173AC5FB');
    expect(result.placa_vehiculo).toBe('ASEL22');
  });

  it('devuelve queja general sin folio', async () => {
    const queja = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      placa_vehiculo: 'ASEL22',
    });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: null }]],
    });
    const service = new QuejasService({ db });

    const result = await service.obtenerQueja(queja.id);

    expect(result.tipo).toBe('general');
    expect(result.folio_infraccion).toBeNull();
    expect(result.placa_vehiculo).toBe('ASEL22');
  });

  it('retorna not found con id inválido', async () => {
    const { db } = createDbMock();
    const service = new QuejasService({ db });

    const error = await service
      .obtenerQueja('no-es-uuid')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('QUEJA_NOT_FOUND');
  });

  it('3. GET público devuelve respuesta_admin cuando existe', async () => {
    const queja = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      estatus: 'resuelta',
      respuesta_admin: RESPUESTA_ADMIN_VALIDA,
    });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: null }]],
    });
    const service = new QuejasService({ db });

    const result = await service.obtenerQueja(queja.id);

    expect(result.respuesta_admin).toBe(RESPUESTA_ADMIN_VALIDA);
    expect(result.estatus).toBe('resuelta');
  });
});

describe('QuejasService.listarQuejas', () => {
  it('10. admin lista quejas generales y vinculadas', async () => {
    const infraccionId = '173ac5fb-1234-5678-9abc-def012345678';
    const quejaInfraccion = buildQueja({
      infraccion_id: infraccionId,
      tipo: 'infraccion',
    });
    const quejaGeneral = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      placa_vehiculo: 'ASEL22',
    });
    const { db } = createDbMock({
      listRows: [
        { queja: quejaInfraccion, infraccion_placa: 'ASEL22' },
        { queja: quejaGeneral, infraccion_placa: null },
      ],
      countTotal: 2,
    });
    const service = new QuejasService({ db });

    const result = await service.listarQuejas(
      { id: randomUUID(), rol: 'admin_scc' },
      { page: 1, limit: 10 },
    );

    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.tipo).toBe('infraccion');
    expect(result.items[0]?.folio_infraccion).toBe('173AC5FB');
    expect(result.items[1]?.tipo).toBe('general');
    expect(result.items[1]?.folio_infraccion).toBeNull();
    expect(result.pagination.total).toBe(2);
  });

  it('rechaza listado para rol no admin', async () => {
    const { db } = createDbMock();
    const service = new QuejasService({ db });

    const error = await service
      .listarQuejas({ id: randomUUID(), rol: 'transito' }, {})
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('FORBIDDEN');
  });

  it('4. admin lista respuesta_admin', async () => {
    const queja = buildQueja({
      tipo: 'general',
      infraccion_id: null,
      estatus: 'resuelta',
      respuesta_admin: RESPUESTA_ADMIN_VALIDA,
    });
    const { db } = createDbMock({
      listRows: [{ queja, infraccion_placa: null }],
      countTotal: 1,
    });
    const service = new QuejasService({ db });

    const result = await service.listarQuejas(
      { id: randomUUID(), rol: 'admin_scc' },
      { page: 1, limit: 10 },
    );

    expect(result.items[0]?.respuesta_admin).toBe(RESPUESTA_ADMIN_VALIDA);
  });
});

describe('QuejasService.actualizarEstatusQueja', () => {
  it('11. PATCH estatus sigue funcionando', async () => {
    const queja = buildQueja({ estatus: 'recibida', tipo: 'general', infraccion_id: null });
    const actualizada = buildQueja({
      ...queja,
      estatus: 'en_revision',
      updated_at: new Date('2026-01-02T00:00:00.000Z'),
    });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: null }]],
      updateRows: [actualizada],
    });
    const service = new QuejasService({ db });

    const result = await service.actualizarEstatusQueja(
      queja.id,
      { id: randomUUID(), rol: 'admin_scc' },
      { estatus: 'en_revision' },
    );

    expect(result.estatus).toBe('en_revision');
    expect(result.tipo).toBe('general');
  });

  it('1. resolver queja requiere respuesta_admin', async () => {
    const queja = buildQueja({ estatus: 'en_revision' });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: 'ASEL22' }]],
    });
    const service = new QuejasService({ db });

    const error = await service
      .actualizarEstatusQueja(
        queja.id,
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'resuelta' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('VALIDATION_ERROR');
    expect((error as QuejasError).message).toContain('respuesta administrativa');
  });

  it('2. resolver queja guarda respuesta_admin', async () => {
    const queja = buildQueja({ estatus: 'en_revision', tipo: 'general', infraccion_id: null });
    const actualizada = buildQueja({
      ...queja,
      estatus: 'resuelta',
      respuesta_admin: RESPUESTA_ADMIN_VALIDA,
      updated_at: new Date('2026-01-02T00:00:00.000Z'),
    });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: null }]],
      updateRows: [actualizada],
    });
    const service = new QuejasService({ db });

    const result = await service.actualizarEstatusQueja(
      queja.id,
      { id: randomUUID(), rol: 'admin_scc' },
      { estatus: 'resuelta', respuesta_admin: RESPUESTA_ADMIN_VALIDA },
    );

    expect(result.estatus).toBe('resuelta');
    expect(result.respuesta_admin).toBe(RESPUESTA_ADMIN_VALIDA);
  });

  it('5. en_revision puede no llevar respuesta_admin', async () => {
    const queja = buildQueja({ estatus: 'recibida' });
    const actualizada = buildQueja({
      ...queja,
      estatus: 'en_revision',
      updated_at: new Date('2026-01-02T00:00:00.000Z'),
    });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: 'ASEL22' }]],
      updateRows: [actualizada],
    });
    const service = new QuejasService({ db });

    const result = await service.actualizarEstatusQueja(
      queja.id,
      { id: randomUUID(), rol: 'admin_scc' },
      { estatus: 'en_revision' },
    );

    expect(result.estatus).toBe('en_revision');
    expect(result.respuesta_admin).toBeNull();
  });

  it('6. respuesta_admin menor a 20 caracteres rechaza VALIDATION_ERROR', async () => {
    const queja = buildQueja({ estatus: 'en_revision' });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: 'ASEL22' }]],
    });
    const service = new QuejasService({ db });

    const error = await service
      .actualizarEstatusQueja(
        queja.id,
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'resuelta', respuesta_admin: 'respuesta corta' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza transición inválida recibida -> resuelta', async () => {
    const queja = buildQueja({ estatus: 'recibida' });
    const { db } = createDbMock({
      selectSteps: [[{ queja, infraccion_placa: 'ASEL22' }]],
    });
    const service = new QuejasService({ db });

    const error = await service
      .actualizarEstatusQueja(
        queja.id,
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'resuelta' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('INVALID_STATUS');
  });

  it('retorna not found si la queja no existe', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new QuejasService({ db });

    const error = await service
      .actualizarEstatusQueja(
        randomUUID(),
        { id: randomUUID(), rol: 'admin_scc' },
        { estatus: 'en_revision' },
      )
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuejasError);
    expect((error as QuejasError).code).toBe('QUEJA_NOT_FOUND');
  });
});
