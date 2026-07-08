import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

vi.mock('../../utils/geocoding.js', () => ({
  obtenerDireccion: vi.fn().mockResolvedValue('Calle Test, Alcaldía Iztapalapa, CDMX'),
}));

const crearNotificacionMock = vi.fn().mockResolvedValue({ creada: true });

vi.mock('../notificaciones-ciudadanas.service.js', () => ({
  crearNotificacionNuevaInfraccion: (...args: unknown[]) =>
    crearNotificacionMock(...args),
}));

import type { DB } from '../../db/index.js';
import {
  InfraccionesError,
  InfraccionesService,
} from '../infracciones.service.js';

function createSyncDbMock(
  insertedRows: Array<{ id: string; offline_sync_id: string }>,
) {
  const returning = vi.fn().mockResolvedValue(insertedRows);
  const onConflictDoNothing = vi.fn(() => ({ returning }));
  const values = vi.fn(() => ({ onConflictDoNothing }));
  const insert = vi.fn(() => ({ values }));

  const countWhere = vi.fn().mockResolvedValue([{ total: 0 }]);
  const countFrom = vi.fn(() => ({ where: countWhere }));
  const select = vi.fn(() => ({ from: countFrom }));

  const db = { insert, select } as unknown as DB;

  return { db, values, insert, returning };
}

function createListarDbMock(
  rows: Array<{
    id: string;
    placa_vehiculo: string;
    motivo: string;
    fecha_hora: Date;
    oficial_id: string;
    estado: string;
    latitud: string;
    longitud: string;
    direccion_formateada: string | null;
    edad_conductor: number | null;
  }>,
) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const from = vi.fn(() => ({ orderBy }));
  const select = vi.fn(() => ({ from }));
  const db = { select } as unknown as DB;
  return { db, select };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('InfraccionesService.syncOffline (HU001)', () => {
  const payloadBase = {
    placa_vehiculo: 'ABC123',
    motivo: 'Parquímetro vencido',
    latitud: '19.4326',
    longitud: '-99.1332',
    offline_sync_id: 'sync-001',
  };

  it('acepta edad_conductor válida e inserta el valor', async () => {
    const oficialId = randomUUID();
    const infraccionId = randomUUID();
    const { db, values } = createSyncDbMock([
      { id: infraccionId, offline_sync_id: 'sync-001' },
    ]);
    const service = new InfraccionesService({ db });

    await service.syncOffline([{ ...payloadBase, edad_conductor: 28 }], oficialId);

    expect(values).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          edad_conductor: 28,
          offline_sync_id: 'sync-001',
        }),
      ]),
    );
  });

  it('no rompe si edad_conductor no viene y guarda null', async () => {
    const oficialId = randomUUID();
    const { db, values } = createSyncDbMock([
      { id: randomUUID(), offline_sync_id: 'sync-001' },
    ]);
    const service = new InfraccionesService({ db });

    await service.syncOffline([payloadBase], oficialId);

    expect(values).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          edad_conductor: null,
        }),
      ]),
    );
  });

  it('rechaza edad_conductor fuera de rango', async () => {
    const { db, insert } = createSyncDbMock([]);
    const service = new InfraccionesService({ db });

    const error = await service
      .syncOffline([{ ...payloadBase, edad_conductor: 12 }], randomUUID())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InfraccionesError);
    expect((error as InfraccionesError).code).toBe('VALIDATION_ERROR');
    expect(insert).not.toHaveBeenCalled();
  });

  it('HU020: crea notificación ciudadana al insertar infracción nueva', async () => {
    const oficialId = randomUUID();
    const infraccionId = randomUUID();
    const { db } = createSyncDbMock([
      { id: infraccionId, offline_sync_id: 'sync-001' },
    ]);
    const service = new InfraccionesService({ db });
    crearNotificacionMock.mockClear();

    await service.syncOffline([payloadBase], oficialId);

    expect(crearNotificacionMock).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        id: infraccionId,
        placa_vehiculo: 'ABC123',
      }),
    );
  });

  it('HU020: no crea notificación si la infracción ya existía (idempotente)', async () => {
    const oficialId = randomUUID();
    const { db } = createSyncDbMock([]);
    const service = new InfraccionesService({ db });
    crearNotificacionMock.mockClear();

    await service.syncOffline([payloadBase], oficialId);

    expect(crearNotificacionMock).not.toHaveBeenCalled();
  });
});

describe('InfraccionesService.listarInfracciones', () => {
  it('incluye edad_conductor en la proyección', async () => {
    const createdAt = new Date('2026-07-01T00:00:00.000Z');
    const { db } = createListarDbMock([
      {
        id: randomUUID(),
        placa_vehiculo: 'XYZ789',
        motivo: 'Doble fila',
        fecha_hora: createdAt,
        oficial_id: randomUUID(),
        estado: 'registrada',
        latitud: '19.4',
        longitud: '-99.1',
        direccion_formateada: 'Calle 1',
        edad_conductor: 42,
      },
    ]);
    const service = new InfraccionesService({ db });

    const result = await service.listarInfracciones();

    expect(result[0]?.edad_conductor).toBe(42);
  });
});
