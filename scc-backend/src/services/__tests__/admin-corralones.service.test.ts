import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { Corralon } from '../../db/schema.js';
import {
  AdminCorralonesError,
  AdminCorralonesService,
} from '../admin-corralones.service.js';

function buildCorralon(overrides: Partial<Corralon> = {}): Corralon {
  return {
    id: randomUUID(),
    nombre: 'Corralón Norte SCC',
    latitud: '19.5007',
    longitud: '-99.1469',
    direccion: 'Zacatenco, Gustavo A. Madero, CDMX',
    zona: 'Norte',
    activo: true,
    capacidad_maxima: 35,
    ocupacion_actual: 0,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

interface CorralonesDbMockOptions {
  selectAll?: Corralon[];
  selectByNombre?: Corralon | null;
  selectById?: Corralon | null;
  insertRow?: Corralon | null;
  updateRow?: Corralon | null;
}

function createCorralonesDbMock(options: CorralonesDbMockOptions = {}) {
  let selectCall = 0;

  const select = vi.fn(() => {
    selectCall += 1;

    if (options.selectAll !== undefined && selectCall === 1) {
      const from = vi.fn().mockResolvedValue(options.selectAll);
      return { from };
    }

    const limit = vi
      .fn()
      .mockResolvedValue(
        options.selectByNombre !== undefined
          ? options.selectByNombre
            ? [options.selectByNombre]
            : []
          : options.selectById !== undefined
            ? options.selectById
              ? [options.selectById]
              : []
            : [],
      );
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    return { from };
  });

  const returningInsert = vi
    .fn()
    .mockResolvedValue(options.insertRow ? [options.insertRow] : []);
  const values = vi.fn(() => ({ returning: returningInsert }));
  const insert = vi.fn(() => ({ values }));

  const returningUpdate = vi
    .fn()
    .mockResolvedValue(options.updateRow ? [options.updateRow] : []);
  const whereUpdate = vi.fn(() => ({ returning: returningUpdate }));
  const set = vi.fn(() => ({ where: whereUpdate }));
  const update = vi.fn(() => ({ set }));

  const db = { select, insert, update } as unknown as DB;
  return { db, values };
}

describe('AdminCorralonesService', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('crea corralón con coordenadas', async () => {
    const insertado = buildCorralon({
      nombre: 'Corralón Zacatenco SCC',
      capacidad_maxima: 3,
    });
    const { db } = createCorralonesDbMock({
      selectByNombre: null,
      insertRow: insertado,
    });
    const service = new AdminCorralonesService({ db });

    const result = await service.crearCorralon({
      nombre: 'Corralón Zacatenco SCC',
      capacidad_maxima: 3,
      latitud: 19.5007,
      longitud: -99.1469,
      direccion: 'Zacatenco, Gustavo A. Madero, CDMX',
      zona: 'Norte',
      activo: true,
    });

    expect(result.nombre).toBe('Corralón Zacatenco SCC');
    expect(result.latitud).toBe('19.5007');
    expect(result.longitud).toBe('-99.1469');
    expect(result.capacidad_disponible).toBe(3);
  });

  it('crea corralón sin latitud/longitud', async () => {
    const insertado = buildCorralon({
      nombre: 'Corralón Manual',
      latitud: null,
      longitud: null,
    });
    const { db, values } = createCorralonesDbMock({
      selectByNombre: null,
      insertRow: insertado,
    });
    const service = new AdminCorralonesService({ db });

    const result = await service.crearCorralon({
      nombre: 'Corralón Manual',
      capacidad_maxima: 25,
    });

    expect(result.latitud).toBeNull();
    expect(result.longitud).toBeNull();
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        latitud: null,
        longitud: null,
      }),
    );
  });

  it('crea corralón con latitud/longitud vacías y guarda null', async () => {
    const insertado = buildCorralon({
      nombre: 'Corralón Vacío',
      latitud: null,
      longitud: null,
    });
    const { db, values } = createCorralonesDbMock({
      selectByNombre: null,
      insertRow: insertado,
    });
    const service = new AdminCorralonesService({ db });

    await service.crearCorralon({
      nombre: 'Corralón Vacío',
      capacidad_maxima: 10,
      latitud: '',
      longitud: '',
    });

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        latitud: null,
        longitud: null,
      }),
    );
  });

  it('crea corralón con capacidad 10000', async () => {
    const insertado = buildCorralon({
      nombre: 'Corralón Max',
      capacidad_maxima: 10000,
    });
    const { db } = createCorralonesDbMock({
      selectByNombre: null,
      insertRow: insertado,
    });
    const service = new AdminCorralonesService({ db });

    const result = await service.crearCorralon({
      nombre: 'Corralón Max',
      capacidad_maxima: 10000,
    });

    expect(result.capacidad_maxima).toBe(10000);
  });

  it('rechaza capacidad 10001 con details.capacidad_maxima', async () => {
    const { db } = createCorralonesDbMock();
    const service = new AdminCorralonesService({ db });

    const error = await service
      .crearCorralon({
        nombre: 'Corralón Excesivo',
        capacidad_maxima: 10001,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminCorralonesError);
    expect((error as AdminCorralonesError).code).toBe('VALIDATION_ERROR');
    expect((error as AdminCorralonesError).details?.capacidad_maxima).toContain(
      'La capacidad máxima debe estar entre 1 y 10000.',
    );
  });

  it('rechaza latitud 99 con details.latitud', async () => {
    const { db } = createCorralonesDbMock();
    const service = new AdminCorralonesService({ db });

    const error = await service
      .crearCorralon({
        nombre: 'Corralón Inválido',
        capacidad_maxima: 10,
        latitud: 99,
        longitud: -99.1469,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminCorralonesError);
    expect((error as AdminCorralonesError).code).toBe('VALIDATION_ERROR');
    expect((error as AdminCorralonesError).details?.latitud).toContain(
      'La latitud debe estar entre -90 y 90.',
    );
  });

  it('rechaza longitud -200 con details.longitud', async () => {
    const { db } = createCorralonesDbMock();
    const service = new AdminCorralonesService({ db });

    const error = await service
      .crearCorralon({
        nombre: 'Corralón Inválido',
        capacidad_maxima: 10,
        latitud: 19.5,
        longitud: -200,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminCorralonesError);
    expect((error as AdminCorralonesError).details?.longitud).toContain(
      'La longitud debe estar entre -180 y 180.',
    );
  });

  it('PATCH capacidad menor que ocupación devuelve CORRALON_CAPACIDAD_INVALIDA con details', async () => {
    const actual = buildCorralon({
      capacidad_maxima: 35,
      ocupacion_actual: 4,
    });
    const { db } = createCorralonesDbMock({ selectById: actual });
    const service = new AdminCorralonesService({ db });

    const error = await service
      .actualizarCorralon(actual.id, { capacidad_maxima: 3 })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminCorralonesError);
    expect((error as AdminCorralonesError).code).toBe(
      'CORRALON_CAPACIDAD_INVALIDA',
    );
    expect((error as AdminCorralonesError).details).toEqual({
      ocupacion_actual: 4,
      capacidad_maxima: 3,
    });
  });

  it('lista corralones con capacidad_disponible', async () => {
    const corralon = buildCorralon({
      capacidad_maxima: 35,
      ocupacion_actual: 10,
    });
    const { db } = createCorralonesDbMock({ selectAll: [corralon] });
    const service = new AdminCorralonesService({ db });

    const result = await service.listarCorralones();

    expect(result[0]).toMatchObject({
      capacidad_disponible: 25,
      porcentaje_ocupacion: 28.57,
      activo: true,
    });
  });
});
