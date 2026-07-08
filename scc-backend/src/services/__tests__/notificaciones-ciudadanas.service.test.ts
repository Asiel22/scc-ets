import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import {
  construirMensajeNuevaInfraccion,
  crearNotificacionNuevaInfraccion,
  NotificacionesCiudadanasError,
  NotificacionesCiudadanasService,
} from '../notificaciones-ciudadanas.service.js';
import { construirFolioCiudadano } from '../../utils/folio-ciudadano.js';

const PLACA = 'ABC123';
const INFRACCION_ID = '8ac1c654-1234-5678-9abc-def012345678';
const NOTIF_ID = randomUUID();

function buildNotificacionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: NOTIF_ID,
    tipo: 'nueva_infraccion' as const,
    mensaje: construirMensajeNuevaInfraccion(PLACA),
    vista: false,
    created_at: new Date('2026-07-08T10:00:00.000Z'),
    vista_at: null,
    infraccion_id: INFRACCION_ID,
    motivo: 'Exceso de velocidad',
    placa_infraccion: PLACA,
    estatus: 'registrada' as const,
    infraccion_created_at: new Date('2026-07-08T10:00:00.000Z'),
    ...overrides,
  };
}

interface NotificacionesDbMockOptions {
  selectSteps?: unknown[][];
  countNoVistas?: number;
  insertReturning?: Array<{ id: string }>;
  updateReturning?: Array<{ id: string }>;
}

function createNotificacionesDbMock(options: NotificacionesDbMockOptions = {}) {
  let selectStep = 0;

  const resolveRows = () => {
    const rows = options.selectSteps?.[selectStep] ?? [];
    selectStep += 1;
    return rows;
  };

  const buildJoinChain = (rows: unknown[]) => {
    const limit = vi.fn().mockResolvedValue(rows);
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy }));
    return { where, orderBy, limit };
  };

  const select = vi.fn((arg?: unknown) => {
    if (arg && typeof arg === 'object' && 'total' in (arg as object)) {
      const countWhere = vi
        .fn()
        .mockResolvedValue([{ total: options.countNoVistas ?? 0 }]);
      return { from: vi.fn(() => ({ where: countWhere })) };
    }

    const rows = resolveRows();
    const joinChain = buildJoinChain(rows);
    const innerJoin = vi.fn(() => joinChain);
    const where = vi.fn(() => ({
      orderBy: vi.fn(() => ({
        limit: vi.fn().mockResolvedValue(rows),
      })),
      then(
        onFulfilled: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) {
        return Promise.resolve(rows).then(onFulfilled, onRejected);
      },
    }));
    const from = vi.fn(() => ({ where, innerJoin }));
    return { from };
  });

  const insertReturning = vi
    .fn()
    .mockResolvedValue(options.insertReturning ?? [{ id: NOTIF_ID }]);
  const onConflictDoNothing = vi.fn(() => ({ returning: insertReturning }));
  const insertValues = vi.fn(() => ({ onConflictDoNothing }));
  const insert = vi.fn(() => ({ values: insertValues }));

  const updateReturning = vi
    .fn()
    .mockResolvedValue(options.updateReturning ?? [{ id: NOTIF_ID }]);
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set: updateSet }));

  const db = { select, insert, update } as unknown as DB;

  return {
    db,
    select,
    insert,
    insertValues,
    update,
    updateSet,
    updateWhere,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('crearNotificacionNuevaInfraccion (HU020)', () => {
  it('1. al crear infracción manual, se crea notificación ciudadana', async () => {
    const { db, insertValues } = createNotificacionesDbMock({
      insertReturning: [{ id: NOTIF_ID }],
    });

    const result = await crearNotificacionNuevaInfraccion(db, {
      id: INFRACCION_ID,
      placa_vehiculo: 'abc-123',
    });

    expect(result.creada).toBe(true);
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        placa_vehiculo: PLACA,
        infraccion_id: INFRACCION_ID,
        tipo: 'nueva_infraccion',
        mensaje: construirMensajeNuevaInfraccion(PLACA),
      }),
    );
  });

  it('2. al crear infracción SEMOVI, se crea notificación ciudadana', async () => {
    const { db, insertValues } = createNotificacionesDbMock({
      insertReturning: [{ id: NOTIF_ID }],
    });

    const result = await crearNotificacionNuevaInfraccion(db, {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
    });

    expect(result.creada).toBe(true);
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        placa_vehiculo: PLACA,
        tipo: 'nueva_infraccion',
      }),
    );
  });

  it('3. no duplica notificación para misma infracción', async () => {
    const { db, insertValues } = createNotificacionesDbMock({
      insertReturning: [],
    });

    const result = await crearNotificacionNuevaInfraccion(db, {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
    });

    expect(result.creada).toBe(false);
    expect(insertValues).toHaveBeenCalledOnce();
  });
});

describe('NotificacionesCiudadanasService.listarNotificacionesPorPlaca (HU020)', () => {
  it('4. listar notificaciones por placa', async () => {
    const fila = buildNotificacionRow();
    const { db } = createNotificacionesDbMock({
      selectSteps: [[fila]],
      countNoVistas: 1,
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.listarNotificacionesPorPlaca(PLACA, {});

    expect(result.placa_vehiculo).toBe(PLACA);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.mensaje).toContain(PLACA);
  });

  it('5. total_no_vistas correcto', async () => {
    const { db } = createNotificacionesDbMock({
      selectSteps: [[]],
      countNoVistas: 2,
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.listarNotificacionesPorPlaca(PLACA, {});

    expect(result.total_no_vistas).toBe(2);
  });

  it('6. no expone UUID completo de infracción', async () => {
    const fila = buildNotificacionRow();
    const { db } = createNotificacionesDbMock({
      selectSteps: [[fila]],
      countNoVistas: 1,
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.listarNotificacionesPorPlaca(PLACA, {});
    const serializado = JSON.stringify(result);

    expect(serializado).not.toContain(INFRACCION_ID);
    expect(result.items[0]?.infraccion.folio_ciudadano).toBe(
      construirFolioCiudadano(INFRACCION_ID),
    );
  });

  it('12. validación de placa inválida', async () => {
    const { db } = createNotificacionesDbMock();
    const service = new NotificacionesCiudadanasService({ db });

    const error = await service
      .listarNotificacionesPorPlaca('   ', {})
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotificacionesCiudadanasError);
    expect((error as NotificacionesCiudadanasError).code).toBe(
      'VALIDATION_ERROR',
    );
  });
});

describe('NotificacionesCiudadanasService.marcarNotificacionesVistas (HU020)', () => {
  it('7. marcar todas como vistas', async () => {
    const { db, updateSet, updateWhere } = createNotificacionesDbMock({
      updateReturning: [{ id: NOTIF_ID }, { id: randomUUID() }],
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.marcarNotificacionesVistas(PLACA, {});

    expect(result.marcadas).toBe(2);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ vista: true, vista_at: expect.any(Date) }),
    );
    expect(updateWhere).toHaveBeenCalled();
  });

  it('8. marcar por ids', async () => {
    const idObjetivo = randomUUID();
    const { db, updateWhere } = createNotificacionesDbMock({
      updateReturning: [{ id: idObjetivo }],
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.marcarNotificacionesVistas(PLACA, {
      ids: [idObjetivo],
    });

    expect(result.marcadas).toBe(1);
    expect(updateWhere).toHaveBeenCalled();
  });

  it('9. no marca notificaciones de otra placa', async () => {
    const { db, update } = createNotificacionesDbMock({
      updateReturning: [],
    });
    const service = new NotificacionesCiudadanasService({ db });

    const result = await service.marcarNotificacionesVistas(PLACA, {
      ids: [randomUUID()],
    });

    expect(result.marcadas).toBe(0);
    expect(update).toHaveBeenCalled();
  });
});

describe('NotificacionesCiudadanasService contadores (HU020)', () => {
  it('contarNoVistasPorPlaca devuelve total', async () => {
    const { db } = createNotificacionesDbMock({ countNoVistas: 3 });
    const service = new NotificacionesCiudadanasService({ db });

    const total = await service.contarNoVistasPorPlaca(PLACA);

    expect(total).toBe(3);
  });

  it('obtenerInfraccionIdsConNotificacionNoVista devuelve ids', async () => {
    const { db } = createNotificacionesDbMock({
      selectSteps: [[{ infraccion_id: INFRACCION_ID }]],
    });
    const service = new NotificacionesCiudadanasService({ db });

    const ids = await service.obtenerInfraccionIdsConNotificacionNoVista(
      PLACA,
      [INFRACCION_ID],
    );

    expect(ids.has(INFRACCION_ID)).toBe(true);
  });
});
