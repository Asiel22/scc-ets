import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Igual que en grúas: el servicio importa `../db/index.js`, que lanza al cargar
// si falta DATABASE_URL e instancia un Pool. Lo stubbeamos; en cada test
// inyectamos un `db` falso por constructor.
vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import {
  type AuditoriaInfraccion,
  type Corralon,
  type Infraccion,
  type IngresoDeposito,
} from '../../db/schema.js';
import { AdminError, AdminService } from '../admin.service.js';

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

function buildIngresoDeposito(
  overrides: Partial<IngresoDeposito> = {},
): IngresoDeposito {
  const now = new Date('2026-01-02T00:00:00.000Z');
  return {
    id: randomUUID(),
    folio_ingreso: 'ING-001',
    infraccion_id: randomUUID(),
    corralon_id: randomUUID(),
    encargado_id: randomUUID(),
    estado_vehiculo_json: { cristales: true },
    fecha_salida: null,
    created_at: now,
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
    ocupacion_actual: 10,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

interface BuscarDbMockOptions {
  selectRows: Array<{
    infraccion: Infraccion;
    ingreso: IngresoDeposito | null;
    corralon: Corralon | null;
  }>;
  totalCount?: number;
}

/**
 * Doble de Drizzle para `buscarInfracciones`: primer select con joins +
 * paginación; segundo select para `count()`.
 */
function createBuscarDbMock({
  selectRows,
  totalCount = selectRows.length,
}: BuscarDbMockOptions) {
  const offset = vi.fn().mockResolvedValue(selectRows);
  const limit = vi.fn(() => ({ offset }));
  const orderBy = vi.fn(() => ({ limit }));
  const whereListado = vi.fn(() => ({ orderBy }));
  const leftJoinCorralon = vi.fn(() => ({ where: whereListado }));
  const leftJoinIngreso = vi.fn(() => ({ leftJoin: leftJoinCorralon }));
  const fromListado = vi.fn(() => ({ leftJoin: leftJoinIngreso }));

  const whereCount = vi.fn().mockResolvedValue([{ total: totalCount }]);
  const fromCount = vi.fn(() => ({ where: whereCount }));

  let selectCall = 0;
  const select = vi.fn(() => {
    if (selectCall === 0) {
      selectCall += 1;
      return { from: fromListado };
    }
    return { from: fromCount };
  });

  const db = { select } as unknown as DB;

  return {
    db,
    select,
    fromListado,
    leftJoinIngreso,
    whereListado,
    limit,
    offset,
    fromCount,
    whereCount,
  };
}

interface TxDbMockOptions {
  selectRows: Infraccion[];
  updateRows?: Infraccion[];
  insertAuditRows?: AuditoriaInfraccion[];
}

function buildAuditoria(
  overrides: Partial<AuditoriaInfraccion> = {},
): AuditoriaInfraccion {
  const now = new Date('2026-01-02T00:00:00.000Z');
  return {
    id: randomUUID(),
    infraccion_id: randomUUID(),
    administrador_id: randomUUID(),
    cambios_json: {
      antes: { placa_vehiculo: 'ABC123' },
      despues: { placa_vehiculo: 'ABC124' },
      campos_modificados: ['placa_vehiculo'],
    },
    created_at: now,
    ...overrides,
  };
}

/**
 * Construye un doble de Drizzle cuyo `transaction(cb)` ejecuta el callback con
 * un `tx` simulado. El `tx` imita las cadenas usadas dentro de la transacción:
 *  - select().from().where().limit()
 *  - update().set().where().returning()
 *  - insert().values().returning()
 */
function createTxDbMock({
  selectRows,
  updateRows = [],
  insertAuditRows = [],
}: TxDbMockOptions) {
  const limit = vi.fn().mockResolvedValue(selectRows);
  const selectWhere = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ where: selectWhere }));
  const select = vi.fn(() => ({ from }));

  const returning = vi.fn().mockResolvedValue(updateRows);
  const updateWhere = vi.fn(() => ({ returning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const values = vi.fn(() => ({
    returning: vi.fn().mockResolvedValue(insertAuditRows),
  }));
  const insert = vi.fn(() => ({ values }));

  const tx = { select, update, insert };
  const transaction = vi.fn(
    async (cb: (txArg: typeof tx) => Promise<unknown>) => cb(tx),
  );

  const db = { transaction } as unknown as DB;

  return { db, transaction, select, update, set, insert, values };
}

interface AuditoriaDbMockOptions {
  infraccionExists: boolean;
  auditoriaRows?: Array<{
    id: string;
    infraccion_id: string;
    administrador_id: string;
    administrador_placa: string;
    cambios_json: Record<string, unknown>;
    created_at: Date;
  }>;
}

function createAuditoriaDbMock({
  infraccionExists,
  auditoriaRows = [],
}: AuditoriaDbMockOptions) {
  const orderBy = vi.fn().mockResolvedValue(auditoriaRows);
  const whereAuditoria = vi.fn(() => ({ orderBy }));
  const innerJoin = vi.fn(() => ({ where: whereAuditoria }));
  const fromAuditoria = vi.fn(() => ({ innerJoin }));

  const limit = vi.fn().mockResolvedValue(
    infraccionExists ? [{ id: randomUUID() }] : [],
  );
  const whereInfraccion = vi.fn(() => ({ limit }));
  const fromInfraccion = vi.fn(() => ({ where: whereInfraccion }));

  let selectCall = 0;
  const select = vi.fn(() => {
    if (selectCall === 0) {
      selectCall += 1;
      return { from: fromInfraccion };
    }
    return { from: fromAuditoria };
  });

  const db = { select } as unknown as DB;
  return { db, select, orderBy };
}

interface EstadisticasDbMockOptions {
  rows: Array<{
    estatus: Infraccion['estatus'];
    motivo: string;
    direccion_formateada: string | null;
    edad_conductor: number | null;
    created_at: Date;
  }>;
}

function createEstadisticasDbMock({ rows }: EstadisticasDbMockOptions) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  const db = { select } as unknown as DB;
  return { db, select, where };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AdminService.buscarInfracciones (HU006)', () => {
  it('sin filtros devuelve paginado con defaults page=1 y limit=10', async () => {
    const infraccion = buildInfraccion();
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({});

    expect(result.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      total_pages: 1,
      has_next_page: false,
      has_previous_page: false,
    });
    expect(result.items).toHaveLength(1);
    expect(result.filters).toEqual({});
  });

  it('filtro placa_vehiculo usa búsqueda parcial case-insensitive', async () => {
    const infraccion = buildInfraccion({ placa_vehiculo: 'ABC123' });
    const { db, whereListado, whereCount } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({
      placa_vehiculo: 'abc',
    });

    expect(result.filters.placa_vehiculo).toBe('abc');
    expect(whereListado).toHaveBeenCalled();
    expect(whereCount).toHaveBeenCalled();
    expect(result.items[0]?.placa_vehiculo).toBe('ABC123');
  });

  it('ignora placa_vehiculo vacía después de trim', async () => {
    const infraccion = buildInfraccion();
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({ placa_vehiculo: '   ' });

    expect(result.filters).toEqual({});
  });

  it('filtro estatus exacto', async () => {
    const infraccion = buildInfraccion({ estatus: 'en_deposito' });
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({ estatus: 'en_deposito' });

    expect(result.filters.estatus).toBe('en_deposito');
    expect(result.items[0]?.estatus).toBe('en_deposito');
    expect(result.items[0]?.estado).toBe('en_deposito');
  });

  it('filtro rango de fechas con fecha_fin inclusive hasta fin de día', async () => {
    const infraccion = buildInfraccion({
      created_at: new Date('2026-07-05T12:00:00.000Z'),
    });
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });

    expect(result.filters).toEqual({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });
    expect(result.items).toHaveLength(1);
  });

  it('combina filtros AND: placa + estatus + fechas', async () => {
    const infraccion = buildInfraccion({
      placa_vehiculo: 'XYZ789',
      estatus: 'registrada',
      created_at: new Date('2026-07-03T10:00:00.000Z'),
    });
    const { db, whereListado } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({
      placa_vehiculo: 'XYZ',
      estatus: 'registrada',
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });

    expect(result.filters).toEqual({
      placa_vehiculo: 'XYZ',
      estatus: 'registrada',
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });
    expect(whereListado).toHaveBeenCalled();
    expect(result.items).toHaveLength(1);
  });

  it('paginación calcula total_pages y flags de navegación', async () => {
    const infraccion = buildInfraccion();
    const { db, limit, offset } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 25,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({ page: 2, limit: 10 });

    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      total_pages: 3,
      has_next_page: true,
      has_previous_page: true,
    });
    expect(limit).toHaveBeenCalledWith(10);
    expect(offset).toHaveBeenCalledWith(10);
  });

  it('fecha_inicio > fecha_fin lanza VALIDATION_ERROR', async () => {
    const { db, select } = createBuscarDbMock({ selectRows: [] });
    const service = new AdminService({ db });

    const error = await service
      .buscarInfracciones({
        fecha_inicio: '2026-07-10',
        fecha_fin: '2026-07-01',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('VALIDATION_ERROR');
    expect(select).not.toHaveBeenCalled();
  });

  it('estatus inválido lanza VALIDATION_ERROR', async () => {
    const { db, select } = createBuscarDbMock({ selectRows: [] });
    const service = new AdminService({ db });

    const error = await service
      .buscarInfracciones({ estatus: 'no_existe' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('VALIDATION_ERROR');
    expect(select).not.toHaveBeenCalled();
  });

  it('incluye aliases estado/fecha_hora y depósito cuando existe ingreso', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const infraccion = buildInfraccion({ created_at: createdAt });
    const corralon = buildCorralon({ nombre: 'Corralón Centro' });
    const ingreso = buildIngresoDeposito({
      infraccion_id: infraccion.id,
      corralon_id: corralon.id,
      folio_ingreso: 'FOL-999',
    });
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso, corralon }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({});

    const item = result.items[0];
    expect(item?.estatus).toBe(item?.estado);
    expect(item?.created_at).toEqual(item?.fecha_hora);
    expect(item?.fecha_hora).toEqual(createdAt);
    expect(item?.en_deposito).toBe(true);
    expect(item?.deposito).toEqual({
      folio_ingreso: 'FOL-999',
      corralon_id: corralon.id,
      corralon_nombre: 'Corralón Centro',
      fecha_ingreso: ingreso.created_at,
      fecha_salida: null,
      deposito_estado: 'activo',
      activo: true,
    });
  });

  it('marca depósito egresado cuando fecha_salida existe', async () => {
    const fechaSalida = new Date('2026-01-03T00:00:00.000Z');
    const infraccion = buildInfraccion({ estatus: 'pagada' });
    const corralon = buildCorralon({ nombre: 'Corralón Sur' });
    const ingreso = buildIngresoDeposito({
      infraccion_id: infraccion.id,
      corralon_id: corralon.id,
      fecha_salida: fechaSalida,
    });
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso, corralon }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({});

    const item = result.items[0];
    expect(item?.en_deposito).toBe(false);
    expect(item?.deposito).toEqual({
      folio_ingreso: ingreso.folio_ingreso,
      corralon_id: corralon.id,
      corralon_nombre: 'Corralón Sur',
      fecha_ingreso: ingreso.created_at,
      fecha_salida: fechaSalida,
      deposito_estado: 'egresado',
      activo: false,
    });
  });

  it('sin ingreso de depósito devuelve en_deposito=false y deposito=null', async () => {
    const infraccion = buildInfraccion();
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({});

    expect(result.items[0]?.en_deposito).toBe(false);
    expect(result.items[0]?.deposito).toBeNull();
  });

  it('incluye edad_conductor en cada item', async () => {
    const infraccion = buildInfraccion({ edad_conductor: 28 });
    const { db } = createBuscarDbMock({
      selectRows: [{ infraccion, ingreso: null, corralon: null }],
      totalCount: 1,
    });
    const service = new AdminService({ db });

    const result = await service.buscarInfracciones({});

    expect(result.items[0]?.edad_conductor).toBe(28);
  });
});

describe('AdminService.modificarInfraccion (HU007)', () => {
  it('rechaza placa con distancia Levenshtein > 3', async () => {
    const actual = buildInfraccion({ placa_vehiculo: 'ABC123' });
    const { db, update, insert } = createTxDbMock({ selectRows: [actual] });
    const service = new AdminService({ db });

    const error = await service
      .modificarInfraccion(actual.id, randomUUID(), {
        placa_vehiculo: 'XYZ999',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('PLACA_CORRECCION_EXCESIVA');
    expect((error as AdminError).details).toMatchObject({ diferencia: 6 });
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('modifica placa con distancia <= 3 y registra auditoría', async () => {
    const actual = buildInfraccion({ placa_vehiculo: 'ABC123' });
    const actualizada = buildInfraccion({
      ...actual,
      placa_vehiculo: 'ABC124',
    });
    const auditoria = buildAuditoria({
      infraccion_id: actual.id,
      cambios_json: {
        antes: { placa_vehiculo: 'ABC123' },
        despues: { placa_vehiculo: 'ABC124' },
        campos_modificados: ['placa_vehiculo'],
      },
    });
    const administradorId = randomUUID();
    const { db, values } = createTxDbMock({
      selectRows: [actual],
      updateRows: [actualizada],
      insertAuditRows: [auditoria],
    });
    const service = new AdminService({ db });

    const result = await service.modificarInfraccion(actual.id, administradorId, {
      placa_vehiculo: 'ABC124',
    });

    expect(result.infraccion.placa_vehiculo).toBe('ABC124');
    expect(result.auditoria).toBe(auditoria);
    expect(values).toHaveBeenCalledWith({
      infraccion_id: actual.id,
      administrador_id: administradorId,
      cambios_json: {
        antes: { placa_vehiculo: 'ABC123' },
        despues: { placa_vehiculo: 'ABC124' },
        campos_modificados: ['placa_vehiculo'],
      },
    });
  });

  it('modifica motivo y registra auditoría', async () => {
    const actual = buildInfraccion({ motivo: 'Motivo original' });
    const actualizada = buildInfraccion({
      ...actual,
      motivo: 'Motivo corregido',
    });
    const auditoria = buildAuditoria({
      infraccion_id: actual.id,
      cambios_json: {
        antes: { motivo: 'Motivo original' },
        despues: { motivo: 'Motivo corregido' },
        campos_modificados: ['motivo'],
      },
    });
    const { db, values } = createTxDbMock({
      selectRows: [actual],
      updateRows: [actualizada],
      insertAuditRows: [auditoria],
    });
    const service = new AdminService({ db });

    const result = await service.modificarInfraccion(actual.id, randomUUID(), {
      motivo: 'Motivo corregido',
    });

    expect(result.infraccion.motivo).toBe('Motivo corregido');
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        cambios_json: expect.objectContaining({
          campos_modificados: ['motivo'],
        }),
      }),
    );
  });

  it('anula infracción con autorización y motivo válido', async () => {
    const actual = buildInfraccion({ estatus: 'registrada' });
    const actualizada = buildInfraccion({
      ...actual,
      estatus: 'anulada',
    });
    const auditoria = buildAuditoria({ infraccion_id: actual.id });
    const { db, values } = createTxDbMock({
      selectRows: [actual],
      updateRows: [actualizada],
      insertAuditRows: [auditoria],
    });
    const service = new AdminService({ db });

    const result = await service.modificarInfraccion(actual.id, randomUUID(), {
      estatus: 'anulada',
      autorizacion_anulacion: true,
      motivo_anulacion: 'Error en la captura de la evidencia',
    });

    expect(result.infraccion.estatus).toBe('anulada');
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        cambios_json: expect.objectContaining({
          campos_modificados: ['estatus'],
          motivo_anulacion: 'Error en la captura de la evidencia',
          autorizacion_anulacion: true,
        }),
      }),
    );
  });

  it('rechaza anulación sin autorización', async () => {
    const actual = buildInfraccion({ estatus: 'registrada' });
    const { db, update } = createTxDbMock({ selectRows: [actual] });
    const service = new AdminService({ db });

    const error = await service
      .modificarInfraccion(actual.id, randomUUID(), {
        estatus: 'anulada',
        motivo_anulacion: 'Motivo suficientemente largo',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('ANULACION_REQUIERE_AUTORIZACION');
    expect(update).not.toHaveBeenCalled();
  });

  it('rechaza body sin cambios reales con SIN_CAMBIOS', async () => {
    const actual = buildInfraccion({
      placa_vehiculo: 'ABC123',
      motivo: 'Mal estacionado',
    });
    const { db, update, insert } = createTxDbMock({ selectRows: [actual] });
    const service = new AdminService({ db });

    const error = await service
      .modificarInfraccion(actual.id, randomUUID(), {
        placa_vehiculo: 'ABC123',
        motivo: 'Mal estacionado',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('SIN_CAMBIOS');
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('devuelve INFRACCION_NOT_FOUND si no existe', async () => {
    const { db, transaction } = createTxDbMock({ selectRows: [] });
    const service = new AdminService({ db });

    const error = await service
      .modificarInfraccion(randomUUID(), randomUUID(), {
        motivo: 'Nuevo motivo',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('INFRACCION_NOT_FOUND');
    expect(transaction).toHaveBeenCalled();
  });

  it('modifica edad_conductor y registra auditoría', async () => {
    const actual = buildInfraccion({ edad_conductor: null });
    const actualizada = buildInfraccion({
      ...actual,
      edad_conductor: 35,
    });
    const auditoria = buildAuditoria({ infraccion_id: actual.id });
    const { db, values } = createTxDbMock({
      selectRows: [actual],
      updateRows: [actualizada],
      insertAuditRows: [auditoria],
    });
    const service = new AdminService({ db });

    const result = await service.modificarInfraccion(actual.id, randomUUID(), {
      edad_conductor: 35,
    });

    expect(result.infraccion.edad_conductor).toBe(35);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        cambios_json: expect.objectContaining({
          antes: { edad_conductor: null },
          despues: { edad_conductor: 35 },
          campos_modificados: ['edad_conductor'],
        }),
      }),
    );
  });

  it('rechaza edad_conductor fuera de rango', async () => {
    const actual = buildInfraccion({ edad_conductor: 30 });
    const { db, update, insert } = createTxDbMock({ selectRows: [actual] });
    const service = new AdminService({ db });

    const error = await service
      .modificarInfraccion(actual.id, randomUUID(), { edad_conductor: 10 })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('VALIDATION_ERROR');
    expect(update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('AdminService.obtenerAuditoriaInfraccion (HU008)', () => {
  it('devuelve items ordenados DESC con administrador_placa', async () => {
    const infraccionId = randomUUID();
    const reciente = new Date('2026-02-02T00:00:00.000Z');
    const antigua = new Date('2026-01-01T00:00:00.000Z');
    const { db, orderBy } = createAuditoriaDbMock({
      infraccionExists: true,
      auditoriaRows: [
        {
          id: randomUUID(),
          infraccion_id: infraccionId,
          administrador_id: randomUUID(),
          administrador_placa: 'ADMIN-001',
          cambios_json: {
            antes: { estatus: 'registrada' },
            despues: { estatus: 'anulada' },
            campos_modificados: ['estatus'],
          },
          created_at: reciente,
        },
        {
          id: randomUUID(),
          infraccion_id: infraccionId,
          administrador_id: randomUUID(),
          administrador_placa: 'ADMIN-001',
          cambios_json: {
            antes: { placa_vehiculo: 'ABC123' },
            despues: { placa_vehiculo: 'ABC124' },
            campos_modificados: ['placa_vehiculo'],
          },
          created_at: antigua,
        },
      ],
    });
    const service = new AdminService({ db });

    const result = await service.obtenerAuditoriaInfraccion(infraccionId);

    expect(result.infraccion_id).toBe(infraccionId);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.administrador_placa).toBe('ADMIN-001');
    expect(orderBy).toHaveBeenCalled();
  });

  it('devuelve items vacíos si no hay registros', async () => {
    const infraccionId = randomUUID();
    const { db } = createAuditoriaDbMock({
      infraccionExists: true,
      auditoriaRows: [],
    });
    const service = new AdminService({ db });

    const result = await service.obtenerAuditoriaInfraccion(infraccionId);

    expect(result.items).toEqual([]);
  });

  it('lanza INFRACCION_NOT_FOUND si la infracción no existe', async () => {
    const { db } = createAuditoriaDbMock({ infraccionExists: false });
    const service = new AdminService({ db });

    const error = await service
      .obtenerAuditoriaInfraccion(randomUUID())
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('INFRACCION_NOT_FOUND');
  });
});

describe('AdminService.obtenerEstadisticas (HU010)', () => {
  const filasBase = [
    {
      estatus: 'registrada' as const,
      motivo: 'Parquímetro vencido',
      direccion_formateada: 'Calle 1, Alcaldía Iztapalapa, CDMX',
      edad_conductor: 22,
      created_at: new Date('2026-07-01T10:00:00.000Z'),
    },
    {
      estatus: 'registrada' as const,
      motivo: 'Parquímetro vencido',
      direccion_formateada: 'Calle 2, Alcaldía Coyoacán, CDMX',
      edad_conductor: 40,
      created_at: new Date('2026-07-02T12:00:00.000Z'),
    },
    {
      estatus: 'anulada' as const,
      motivo: 'Doble fila',
      direccion_formateada: null,
      edad_conductor: null,
      created_at: new Date('2026-07-03T08:00:00.000Z'),
    },
    {
      estatus: 'en_deposito' as const,
      motivo: 'Estacionado en cruce',
      direccion_formateada: 'Av. Principal, Iztapalapa, CDMX',
      edad_conductor: 70,
      created_at: new Date('2026-07-01T18:00:00.000Z'),
    },
  ];

  it('sin fechas devuelve resumen correcto', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.resumen.total_infracciones).toBe(4);
    expect(result.resumen.registradas).toBe(2);
    expect(result.resumen.anuladas).toBe(1);
    expect(result.resumen.en_deposito).toBe(1);
    expect(result.filters).toEqual({});
  });

  it('filtro fecha aplica where y refleja filters', async () => {
    const { db, where } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });

    expect(where).toHaveBeenCalled();
    expect(result.filters).toEqual({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-07',
    });
  });

  it('fecha_inicio > fecha_fin lanza VALIDATION_ERROR', async () => {
    const { db, select } = createEstadisticasDbMock({ rows: [] });
    const service = new AdminService({ db });

    const error = await service
      .obtenerEstadisticas({
        fecha_inicio: '2026-07-10',
        fecha_fin: '2026-07-01',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminError);
    expect((error as AdminError).code).toBe('VALIDATION_ERROR');
    expect(select).not.toHaveBeenCalled();
  });

  it('agrupa por estatus con total > 0', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_estatus).toEqual(
      expect.arrayContaining([
        { estatus: 'registrada', total: 2 },
        { estatus: 'anulada', total: 1 },
        { estatus: 'en_deposito', total: 1 },
      ]),
    );
    expect(result.por_estatus.find((e) => e.estatus === 'pagada')).toBeUndefined();
  });

  it('agrupa por tipo ordenado DESC y top 10', async () => {
    const filas = [
      ...filasBase,
      {
        estatus: 'registrada' as const,
        motivo: 'Parquímetro vencido',
        direccion_formateada: 'Calle 3',
        edad_conductor: 30,
        created_at: new Date('2026-07-04T00:00:00.000Z'),
      },
    ];
    const { db } = createEstadisticasDbMock({ rows: filas });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_tipo[0]).toEqual({
      motivo: 'Parquímetro vencido',
      total: 3,
    });
    expect(result.por_tipo.length).toBeLessThanOrEqual(10);
  });

  it('agrupa por zona inferida desde dirección', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    const iztapalapa = result.por_zona.find((z) => z.zona === 'Iztapalapa');
    expect(iztapalapa?.total).toBe(2);
  });

  it('usa Zona no disponible cuando no se puede inferir', async () => {
    const filas = [
      {
        estatus: 'registrada' as const,
        motivo: 'Test',
        direccion_formateada: null,
        edad_conductor: 25,
        created_at: new Date('2026-07-01T00:00:00.000Z'),
      },
    ];
    const { db } = createEstadisticasDbMock({ rows: filas });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_zona).toEqual([
      { zona: 'Zona no disponible', total: 1 },
    ]);
  });

  it('agrupa por edad en rangos incluyendo No registrada', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    const noRegistrada = result.por_edad.find(
      (e) => e.rango === 'No registrada',
    );
    expect(noRegistrada?.total).toBe(1);
    expect(result.por_edad.find((e) => e.rango === '16-25')?.total).toBe(1);
    expect(result.por_edad.find((e) => e.rango === '36-45')?.total).toBe(1);
    expect(result.por_edad.find((e) => e.rango === '61+')?.total).toBe(1);
  });

  it('incluye rangos de edad con total 0', async () => {
    const filas = [
      {
        estatus: 'registrada' as const,
        motivo: 'Test',
        direccion_formateada: 'Calle',
        edad_conductor: 20,
        created_at: new Date('2026-07-01T00:00:00.000Z'),
      },
    ];
    const { db } = createEstadisticasDbMock({ rows: filas });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_edad).toHaveLength(6);
    expect(result.por_edad.find((e) => e.rango === '26-35')?.total).toBe(0);
  });

  it('tendencia diaria ordenada ASC', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.tendencia_diaria.map((t) => t.fecha)).toEqual([
      '2026-07-01',
      '2026-07-02',
      '2026-07-03',
    ]);
  });

  it('porcentajes con total > 0 redondeados a 2 decimales', async () => {
    const { db } = createEstadisticasDbMock({ rows: filasBase });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.resumen.porcentaje_anuladas).toBe(25);
    expect(result.resumen.porcentaje_en_deposito).toBe(25);
  });

  it('porcentajes con total 0 son 0', async () => {
    const { db } = createEstadisticasDbMock({ rows: [] });
    const service = new AdminService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.resumen.total_infracciones).toBe(0);
    expect(result.resumen.porcentaje_anuladas).toBe(0);
    expect(result.resumen.porcentaje_en_deposito).toBe(0);
  });
});
